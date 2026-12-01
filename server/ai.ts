// Server-side AI handler. Runs in the Vite dev server (see vite.config.ts) and as a
// Vercel function (api/ai.ts). The API key never reaches the browser.
import { ApiError, GoogleGenAI } from '@google/genai'
import { z } from 'zod'
import { AskAnswerSchema, CallInsightsSchema, EmailDraftSchema, LeadScoreSchema, type AiRequest, type AiResponse } from '../shared/schemas.js'

// Google Gemini has a free tier (get a key at https://aistudio.google.com/apikey).
// Tries each model in order: free-tier models are sometimes overloaded (503) or out of quota (429),
// so the next one is tried. Set GEMINI_MODEL to put your own choice first.
const FALLBACK_MODELS = ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']
const models = () => [...new Set([process.env.GEMINI_MODEL, ...FALLBACK_MODELS].filter((m): m is string => !!m))]
const RETRY_NEXT_MODEL = new Set([404, 429, 500, 503, 504])
// A busy model can stall instead of failing, so give each one a time limit.
const MODEL_TIMEOUT_MS = 20_000

const SYSTEM = `You are the AI sales assistant inside Pulse CRM, used by the sales team at Lumen Analytics, a B2B SaaS company selling product-analytics software (plans: Starter, Growth, Enterprise; priced per seat per year).
Work only from the CRM data and text you are given. Never invent facts, names, numbers or dates that are not in the data; say "unknown" when something is missing.
Be concise and concrete, the way a sharp sales manager would be.`

const TASKS: Record<AiRequest['action'], { schema: z.ZodType; prompt: (r: AiRequest) => string }> = {
  score: {
    schema: LeadScoreSchema,
    prompt: (r) =>
      `Score this deal: how likely is it to close by its expected close date? Weigh stage, engagement recency, stakeholder coverage (champion, economic buyer), budget, objections, competition and fit.\n\n<deal>\n${r.context}\n</deal>`,
  },
  call: {
    schema: CallInsightsSchema,
    prompt: (r) =>
      `Extract CRM updates from this sales call. Only include next steps, objections and people that actually appear in the transcript.\n\n<deal>\n${r.context}\n</deal>\n\n<transcript>\n${r.input ?? ''}\n</transcript>`,
  },
  email: {
    schema: EmailDraftSchema,
    prompt: (r) =>
      `Write a short follow-up email from the deal owner to the main contact, based on the deal history. Reference something specific from the latest activity, propose one clear next step, and keep it under 140 words. No placeholders in square brackets.\nRep's instructions: ${r.input || 'Friendly, professional follow-up.'}\n\n<deal>\n${r.context}\n</deal>`,
  },
  ask: {
    schema: AskAnswerSchema,
    prompt: (r) =>
      `Answer the sales rep's question using only the pipeline data below. Each deal line starts with its ID; put matching IDs in deal_ids, but refer to deals by company name in the answer text, never by ID. Contacts are listed with their buying role (Champion, Economic buyer, Decision maker, Influencer, User). Dates are relative to today, which is given at the top.\n\n<pipeline>\n${r.context}\n</pipeline>\n\nQuestion: ${r.input ?? ''}`,
  },
}

let client: GoogleGenAI | null = null

/** Zod schema -> plain JSON Schema for Gemini (without the "$schema" meta key). */
function jsonSchema(schema: z.ZodType) {
  const { $schema: _, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>
  return rest
}

const apiKey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY

export function aiConfigured() {
  return Boolean(apiKey())
}

export async function handleAi(req: AiRequest): Promise<{ status: number; body: AiResponse<unknown> }> {
  const task = TASKS[req?.action]
  if (!task || typeof req.context !== 'string') return { status: 400, body: { ok: false, reason: 'failed', error: 'Invalid request' } }
  if (!aiConfigured()) return { status: 503, body: { ok: false, reason: 'not_configured', error: 'GEMINI_API_KEY is not set' } }
  if (req.context.length > 200_000 || (req.input?.length ?? 0) > 100_000)
    return { status: 413, body: { ok: false, reason: 'failed', error: 'Input too long' } }

  client ??= new GoogleGenAI({ apiKey: apiKey() })
  try {
    const response = await generate(client, task, req)
    if (response.promptFeedback?.blockReason)
      return { status: 422, body: { ok: false, reason: 'refused', error: 'The model declined this request.' } }
    const finish = response.candidates?.[0]?.finishReason
    if (finish && finish !== 'STOP') {
      const refused = finish === 'SAFETY' || finish === 'PROHIBITED_CONTENT' || finish === 'BLOCKLIST'
      return {
        status: refused ? 422 : 502,
        body: { ok: false, reason: refused ? 'refused' : 'failed', error: refused ? 'The model declined this request.' : `The model stopped early (${finish}).` },
      }
    }
    const parsed = task.schema.safeParse(JSON.parse(response.text ?? ''))
    if (!parsed.success) return { status: 502, body: { ok: false, reason: 'failed', error: 'The model returned an answer in the wrong shape.' } }
    return { status: 200, body: { ok: true, result: parsed.data, model: response.modelVersion ?? 'gemini' } }
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 400 && /api key/i.test(err.message)) return { status: 503, body: { ok: false, reason: 'not_configured', error: 'Invalid API key' } }
      if (err.status === 401 || err.status === 403) return { status: 503, body: { ok: false, reason: 'not_configured', error: 'Invalid API key' } }
      if (err.status === 429) return { status: 429, body: { ok: false, reason: 'failed', error: 'Free-tier rate limit reached, try again in a minute' } }
      if (err.status === 503) return { status: 503, body: { ok: false, reason: 'failed', error: 'Gemini is busy right now, try again shortly' } }
      return { status: 502, body: { ok: false, reason: 'failed', error: `API error ${err.status}: ${err.message}` } }
    }
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError'))
      return { status: 504, body: { ok: false, reason: 'failed', error: 'Gemini took too long to answer, try again shortly' } }
    if (err instanceof SyntaxError) return { status: 502, body: { ok: false, reason: 'failed', error: 'The model returned invalid JSON.' } }
    return { status: 500, body: { ok: false, reason: 'failed', error: err instanceof Error ? err.message : 'Unknown error' } }
  }
}

/** Calls Gemini, moving on to the next model when one is overloaded, out of quota or unavailable. */
async function generate(client: GoogleGenAI, task: (typeof TASKS)[AiRequest['action']], req: AiRequest) {
  const list = models()
  for (let i = 0; ; i++) {
    try {
      return await callModel(client, list[i], task, req)
    } catch (err) {
      const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
      const retryable = timedOut || (err instanceof ApiError && RETRY_NEXT_MODEL.has(err.status))
      if (i === list.length - 1 || !retryable) throw err
    }
  }
}

function callModel(client: GoogleGenAI, model: string, task: (typeof TASKS)[AiRequest['action']], req: AiRequest) {
  return client.models.generateContent({
      model,
      contents: task.prompt(req),
      config: {
        systemInstruction: SYSTEM,
        temperature: 0.4,
        maxOutputTokens: 8192,
        // Structured output: the model must return JSON matching the schema.
        responseMimeType: 'application/json',
        responseJsonSchema: jsonSchema(task.schema),
        abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      },
  })
}
