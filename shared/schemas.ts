// Shapes of the AI results. Shared by the server (as JSON output schemas for the model)
// and the browser (as TypeScript types).
import { z } from 'zod'

export const STAGE_IDS = ['lead', 'qualified', 'discovery', 'proposal', 'negotiation', 'won', 'lost'] as const

export const LeadScoreSchema = z.object({
  score: z.number().describe('0-100 likelihood this deal closes this quarter'),
  verdict: z.enum(['hot', 'warm', 'cold', 'at_risk']),
  reasons: z.array(z.string()).describe('2-4 short, specific reasons supporting the score, citing facts from the deal'),
  risks: z.array(z.string()).describe('0-3 short, specific risks'),
  next_best_action: z.string().describe('One concrete action the rep should take next'),
})
export type LeadScore = z.infer<typeof LeadScoreSchema>

export const CallInsightsSchema = z.object({
  summary: z.string().describe('2-3 sentence summary of the call'),
  sentiment: z.enum(['positive', 'neutral', 'negative']),
  suggested_stage: z.enum(STAGE_IDS).describe('Pipeline stage the deal should be in after this call'),
  stage_reason: z.string(),
  next_steps: z
    .array(z.object({ task: z.string(), due_in_days: z.number(), owner: z.enum(['us', 'customer']) }))
    .describe('Concrete follow-ups agreed or implied on the call'),
  objections: z.array(z.string()).describe('Concerns or objections the customer raised'),
  budget: z.string().describe('What was said about budget, or "Not discussed"'),
  decision_makers: z.array(z.string()).describe('People involved in the decision, with role if known'),
  competitors: z.array(z.string()),
  close_date_hint: z.string().describe('What was said about timing, or "Not discussed"'),
})
export type CallInsights = z.infer<typeof CallInsightsSchema>

export const EmailDraftSchema = z.object({
  subject: z.string(),
  body: z.string().describe('Plain-text email body, signed by the rep'),
})
export type EmailDraft = z.infer<typeof EmailDraftSchema>

export const AskAnswerSchema = z.object({
  answer: z.string().describe('Direct answer in 1-4 short sentences. Mention totals when relevant.'),
  deal_ids: z.array(z.string()).describe('IDs of the deals the answer refers to, most relevant first, max 10'),
})
export type AskAnswer = z.infer<typeof AskAnswerSchema>

export type AiAction = 'score' | 'call' | 'email' | 'ask'

export interface AiRequest {
  action: AiAction
  /** Plain-text context about the deal or the pipeline, built by the browser. */
  context: string
  /** Transcript (call), tone/goal (email) or question (ask). */
  input?: string
}

export type AiResponse<T> = { ok: true; result: T; model: string } | { ok: false; error: string; reason: 'not_configured' | 'refused' | 'failed' }
