# Pulse CRM — AI Sales Assistant (demo)

**Live demo: https://pulse-crm-beta-six.vercel.app** (live AI on Gemini's free tier)

A portfolio demo of a B2B sales CRM with built-in AI, powered by Google Gemini's free tier. Lumen Analytics and every company, contact and deal in it are fictional sample data.

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS v4 · Zustand · Recharts · Google Gen AI SDK (Gemini Flash, free tier).

## AI features

| Feature | Where | What the AI does |
| --- | --- | --- |
| Lead scoring | AI lead ranking, deal page | Scores each deal 0–100 with hot / warm / cold / at-risk, the reasons behind the score, the risks, and one next best action |
| Call → CRM | Deal page → **Log a call** | Reads a pasted transcript or rough notes and pulls out the summary, sentiment, next steps, objections, budget, decision makers, competitors, timing and the right stage. You choose what to apply; tasks are created for you |
| Follow-up emails | Deal page → **Draft follow-up** | Writes a short email from the deal history, in the tone you pick. You edit it and log it to the timeline |
| Ask your CRM | Ask your CRM | Answers plain-English questions about the pipeline and links the matching deals |

Every AI answer comes back as JSON checked against a fixed schema (`shared/schemas.ts`, using Gemini's structured output), and the server validates it again with Zod, so the UI never has to guess at free text.

### Getting a free API key

1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and sign in with a Google account.
2. Click **Create API key**. No credit card is needed for the free tier.
3. Put it in `.env.local` as `GEMINI_API_KEY=...` and restart `npm run dev`.

The free tier has per-minute and per-day request limits, which is plenty for demos; free models are sometimes overloaded, so the server tries `gemini-3.6-flash`, then `gemini-3.8-flash`, then `gemini-3.5-flash-lite`, giving each 20 seconds (set `GEMINI_MODEL` to put your own choice first). If every model is busy or out of quota, the app shows the demo result with a short notice instead of failing. On the free tier Google may use prompts to improve its products, which is fine here because all the data is fictional, but use a paid key for real customer data.

### Live AI vs. demo mode

- **With an API key**, requests go to `/api/ai` (`server/ai.ts`), which calls Gemini. The key stays on the server and is never sent to the browser.
- **Without a key**, every feature falls back to built-in rules (`src/lib/ai-local.ts`) and is labelled **Demo mode**, so the app always demos well, even offline. "Ask your CRM" then only understands a fixed set of question types.

## Run locally

```bash
npm install
cp .env.example .env.local   # then add your free GEMINI_API_KEY to turn on live AI
npm run dev                  # http://localhost:5173
```

The dev server serves `/api/ai` itself (see `vite.config.ts`), so local behaviour matches production.

## Deploy (Vercel)

Import the repository on Vercel and add `GEMINI_API_KEY` as an environment variable. `api/ai.ts` becomes a serverless function, and `vercel.json` handles client-side routes. CRM data lives in each visitor's browser (localStorage), so every prospect gets their own sandbox; **Reset demo data** in the sidebar starts over.

> On a public link every visitor's clicks count against your key's free-tier limits. Keep the key on the free tier (no billing enabled) so it can never cost money, or add rate limiting.

## 3-minute demo script

1. **Forecast:** quota progress, commit vs. best case, and "Deals that need you this week" with the AI's next move.
2. **Pipeline:** cards are sorted by AI score; red clocks show deals that have gone quiet.
3. Open a deal, click **Log a call**, then **Use a sample call** and **Extract CRM updates**. Show the stage change, tasks and objections, then **Apply to CRM**. The deal re-scores itself.
4. **Draft follow-up**, pick a tone, edit and log it.
5. **Ask your CRM:** "Which deals over $20k haven't been touched in 2 weeks?"

## Making it production-ready

Replace the localStorage store (`src/lib/store.ts`) with a database and auth (e.g. Postgres/Supabase), connect email and calendar (Gmail/Outlook) so activity is captured automatically, add call-recording transcription, and cache the pipeline context for "Ask your CRM" once it gets large. The AI provider is isolated in `server/ai.ts`, so swapping to another model (OpenAI, Claude, a local Ollama model) only touches that file.
