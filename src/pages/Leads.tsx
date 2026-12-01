import clsx from 'clsx'
import { Download, RefreshCw, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar, PageHeader, ScoreBadge } from '../components/ui'
import { useAiLive } from '../lib/ai'
import { REPS, useStore } from '../lib/store'
import { isOpen, STAGE_LABEL, type AiScore } from '../lib/types'
import { downloadCsv, money } from '../lib/utils'
import { rescoreDeal } from './DealDetail'

const FILTERS: { id: 'all' | AiScore['verdict']; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'hot', label: 'Hot' },
  { id: 'warm', label: 'Warm' },
  { id: 'at_risk', label: 'At risk' },
  { id: 'cold', label: 'Cold' },
]

export default function Leads() {
  const { deals, companies, showToast } = useStore()
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all')
  const [progress, setProgress] = useState<[number, number] | null>(null)
  const live = useAiLive()
  const nav = useNavigate()
  const co = (id: string) => companies.find((c) => c.id === id)?.name ?? ''

  const rows = deals
    .filter((d) => isOpen(d.stage))
    .filter((d) => filter === 'all' || d.score?.verdict === filter)
    .sort((a, b) => (b.score?.score ?? 0) - (a.score?.score ?? 0))

  const rescoreAll = async () => {
    const ids = rows.map((d) => d.id)
    let done = 0
    let warning: string | undefined
    setProgress([0, ids.length])
    // A few at a time keeps it quick without hammering the API.
    const queue = [...ids]
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        while (queue.length) {
          const id = queue.shift()!
          warning ??= await rescoreDeal(id)
          setProgress([++done, ids.length])
        }
      }),
    )
    setProgress(null)
    showToast(warning ?? `${ids.length} deals re-scored`)
  }

  return (
    <>
      <PageHeader
        title="AI lead ranking"
        subtitle="Every open deal scored on stage, engagement, stakeholders, budget, objections and competition, with the reason behind each score."
        actions={
          <>
            <button
              className="btn-secondary"
              onClick={() =>
                downloadCsv(
                  'deal-scores.csv',
                  rows.map((d) => ({ Deal: d.name, Stage: STAGE_LABEL[d.stage], Value: d.value, Score: d.score?.score ?? '', Verdict: d.score?.verdict ?? '', 'Next best action': d.score?.next_best_action ?? '' })),
                )
              }
            >
              <Download size={15} /> Export
            </button>
            <button className="btn-ai" onClick={rescoreAll} disabled={!!progress}>
              {progress ? <RefreshCw size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {progress ? `Scoring ${progress[0]}/${progress[1]}…` : `Re-score ${rows.length} with ${live ? 'Gemini' : 'AI (demo)'}`}
            </button>
          </>
        }
      />
      <div className="card overflow-hidden">
        <div className="flex gap-1 border-b border-slate-200 p-2">
          {FILTERS.map((f) => {
            const n = deals.filter((d) => isOpen(d.stage) && (f.id === 'all' || d.score?.verdict === f.id)).length
            return (
              <button key={f.id} onClick={() => setFilter(f.id)} className={clsx('rounded-md px-3 py-1.5 text-sm', filter === f.id ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100')}>
                {f.label} <span className="opacity-60">{n}</span>
              </button>
            )
          })}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Score</th>
                <th className="px-4 py-2.5 font-medium">Deal</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">Why</th>
                <th className="hidden px-4 py-2.5 font-medium lg:table-cell">Next best action</th>
                <th className="px-4 py-2.5 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((d) => {
                const owner = REPS.find((r) => r.id === d.ownerId)!
                return (
                  <tr key={d.id} onClick={() => nav(`/deals/${d.id}`)} className="cursor-pointer align-top hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <ScoreBadge score={d.score} />
                      {d.score?.source === 'live' && <div className="mt-1 text-[10px] text-fuchsia-600">by Gemini</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Avatar initials={owner.initials} className={owner.color} size={6} />
                        <div>
                          <div className="font-medium">{co(d.companyId)}</div>
                          <div className="text-xs text-slate-500">
                            {STAGE_LABEL[d.stage]} · {d.plan}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden max-w-xs px-4 py-3 md:table-cell">
                      {d.score?.reasons[0] && <div className="text-emerald-700">+ {d.score.reasons[0]}</div>}
                      {d.score?.risks[0] && <div className="text-red-700">− {d.score.risks[0]}</div>}
                    </td>
                    <td className="hidden max-w-sm px-4 py-3 text-slate-600 lg:table-cell">{d.score?.next_best_action}</td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">{money(d.value)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
