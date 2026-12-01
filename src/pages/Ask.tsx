import { ArrowUp, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AskAnswer } from '../../shared/schemas'
import { demoAsk, pipelineContext } from '../lib/ai-local'
import { runAi, useAiLive, type AiSource } from '../lib/ai'
import { REPS, useStore } from '../lib/store'
import { STAGE_LABEL } from '../lib/types'
import { daysAgo, money } from '../lib/utils'
import { PageHeader, ScoreBadge, SourcePill, Spinner } from '../components/ui'

const SUGGESTIONS = [
  'Which deals over $20k haven’t been touched in 2 weeks?',
  'What is closing this quarter, and how much is weighted?',
  'Which deals are at risk right now?',
  'Why have we been losing deals lately?',
  'What are Priya’s biggest open deals?',
  'Where are we competing with Metricstack?',
]

interface Turn {
  q: string
  a?: AskAnswer
  source?: AiSource
  warning?: string
}

export default function Ask() {
  const s = useStore()
  const live = useAiLive()
  const [q, setQ] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [turns])

  const ask = async (question: string) => {
    if (!question.trim() || busy) return
    setQ('')
    setBusy(true)
    setTurns((t) => [...t, { q: question }])
    const ctx = { companies: s.companies, contacts: s.contacts, activities: s.activities, deals: s.deals }
    const out = await runAi<AskAnswer>({ action: 'ask', context: pipelineContext(ctx, REPS), input: question }, () => demoAsk(question, ctx, REPS))
    setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a: out.result, source: out.source, warning: out.warning } : x)))
    setBusy(false)
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      <PageHeader title="Ask your CRM" subtitle={live ? 'Ask anything about your pipeline in plain English. Answers come from Gemini, using your live CRM data.' : 'Ask about your pipeline in plain English. Running in demo mode: add a free Gemini API key to ask anything.'} />

      {turns.length === 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {SUGGESTIONS.map((x) => (
            <button key={x} onClick={() => ask(x)} className="card p-3 text-left text-sm text-slate-700 transition hover:border-brand-500 hover:bg-brand-50/40">
              <Sparkles size={14} className="mb-1 text-fuchsia-500" />
              {x}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-5">
        {turns.map((t, i) => (
          <div key={i} className="space-y-3">
            <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-brand-600 px-4 py-2 text-sm text-white">{t.q}</div>
            <div className="card p-4">
              {!t.a ? (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <span className="text-brand-600">
                    <Spinner />
                  </span>
                  Looking through {s.deals.length} deals…
                </div>
              ) : (
                <>
                  {t.warning && <p className="mb-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800">{t.warning}</p>}
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm leading-relaxed text-slate-800">{t.a.answer}</p>
                    {t.source && <SourcePill source={t.source} />}
                  </div>
                  {t.a.deal_ids.length > 0 && (
                    <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {t.a.deal_ids
                        .map((id) => s.deals.find((d) => d.id === id))
                        .filter((d) => !!d)
                        .map((d) => (
                          <li key={d.id}>
                            <Link to={`/deals/${d.id}`} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50">
                              <span className="min-w-0 flex-1 truncate font-medium">{s.companies.find((c) => c.id === d.companyId)?.name}</span>
                              <span className="hidden text-xs text-slate-500 sm:inline">{STAGE_LABEL[d.stage]}</span>
                              <span className="hidden text-xs text-slate-400 sm:inline">{daysAgo(d.lastActivityAt)}d quiet</span>
                              <ScoreBadge score={d.score} compact />
                              <span className="w-20 text-right font-medium tabular-nums">{money(d.value)}</span>
                            </Link>
                          </li>
                        ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          ask(q)
        }}
        className="sticky bottom-4 mt-6 flex items-center gap-2 rounded-2xl border border-slate-300 bg-white p-2 shadow-lg"
      >
        <input className="flex-1 bg-transparent px-2 text-sm outline-none" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Which negotiation-stage deals have no economic buyer engaged?" aria-label="Question" />
        <button className="btn-primary rounded-xl p-2" disabled={busy || !q.trim()} aria-label="Ask">
          <ArrowUp size={18} />
        </button>
      </form>
    </div>
  )
}
