import { differenceInDays, endOfQuarter, format, startOfQuarter, subDays } from 'date-fns'
import { AlertTriangle, Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Avatar, PageHeader, ScoreBadge } from '../components/ui'
import { LOSS_REASONS } from '../lib/seed'
import { REPS, useStore } from '../lib/store'
import { isOpen, OPEN_STAGES, stageProb } from '../lib/types'
import { money } from '../lib/utils'

export default function Forecast() {
  const { deals, companies } = useStore()
  const now = new Date()
  const qStart = startOfQuarter(now)
  const qEnd = endOfQuarter(now)
  const co = (id: string) => companies.find((c) => c.id === id)?.name ?? ''

  const m = useMemo(() => {
    const open = deals.filter((d) => isOpen(d.stage))
    const wonQ = deals.filter((d) => d.stage === 'won' && d.closedAt && new Date(d.closedAt) >= qStart)
    const inQ = open.filter((d) => new Date(d.closeDate) <= qEnd)
    const commit = inQ.filter((d) => d.stage === 'negotiation')
    const best = inQ.filter((d) => d.stage === 'proposal')
    const quota = REPS.reduce((s, r) => s + r.quota, 0)
    const since = subDays(now, 90)
    const closed90 = deals.filter((d) => !isOpen(d.stage) && d.closedAt && new Date(d.closedAt) >= since)
    const won90 = closed90.filter((d) => d.stage === 'won')
    const cycle = won90.length ? won90.reduce((s, d) => s + differenceInDays(new Date(d.closedAt!), new Date(d.createdAt)), 0) / won90.length : 0
    const atRisk = open.filter((d) => d.score?.verdict === 'at_risk')
    const sum = (ds: typeof deals) => ds.reduce((s, d) => s + d.value, 0)
    return {
      open,
      won: sum(wonQ),
      commit: sum(commit),
      best: sum(best),
      quota,
      weighted: inQ.reduce((s, d) => s + (d.value * stageProb(d.stage)) / 100, 0),
      inQCount: inQ.length,
      winRate: closed90.length ? (won90.length / closed90.length) * 100 : 0,
      closed90: closed90.length,
      cycle,
      atRisk,
      atRiskValue: sum(atRisk),
      byStage: OPEN_STAGES.map((s) => ({ ...s, value: sum(open.filter((d) => d.stage === s.id)), count: open.filter((d) => d.stage === s.id).length })),
      losses: LOSS_REASONS.map((r) => ({ reason: r, count: closed90.filter((d) => d.lossReason === r).length })).sort((a, b) => b.count - a.count),
      reps: REPS.map((r) => {
        const mine = deals.filter((d) => d.ownerId === r.id)
        const wonR = sum(mine.filter((d) => d.stage === 'won' && d.closedAt && new Date(d.closedAt) >= qStart))
        const c90 = mine.filter((d) => !isOpen(d.stage) && d.closedAt && new Date(d.closedAt) >= since)
        return {
          ...r,
          won: wonR,
          attainment: (wonR / r.quota) * 100,
          pipeline: sum(mine.filter((d) => isOpen(d.stage))),
          winRate: c90.length ? (c90.filter((d) => d.stage === 'won').length / c90.length) * 100 : 0,
        }
      }).sort((a, b) => b.won - a.won),
    }
  }, [deals, qStart, qEnd])

  const pct = (v: number) => `${Math.min(100, (v / Math.max(m.quota, m.won + m.commit + m.best)) * 100)}%`
  const maxStage = Math.max(...m.byStage.map((s) => s.value), 1)
  const qLabel = `Q${Math.floor(now.getMonth() / 3) + 1} ${now.getFullYear()}`

  return (
    <>
      <PageHeader title="Sales forecast" subtitle={`${qLabel} · ${differenceInDays(qEnd, now)} days left in the quarter`} />

      <section className="card p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500">Closed won this quarter</div>
            <div className="text-3xl font-semibold tabular-nums">
              {money(m.won)} <span className="text-base font-normal text-slate-400">of {money(m.quota)} team quota</span>
            </div>
          </div>
          <div className="flex gap-6 text-sm">
            <Legend cls="bg-emerald-500" label="Won" value={m.won} />
            <Legend cls="bg-brand-500" label="Commit (negotiation)" value={m.commit} />
            <Legend cls="bg-brand-100 ring-1 ring-brand-500/30" label="Best case (proposal)" value={m.best} />
          </div>
        </div>
        <div className="relative mt-5 flex h-4 overflow-hidden rounded-full bg-slate-100">
          <div className="bg-emerald-500" style={{ width: pct(m.won) }} />
          <div className="bg-brand-500" style={{ width: pct(m.commit) }} />
          <div className="bg-brand-100" style={{ width: pct(m.best) }} />
        </div>
        <div className="mt-2 flex justify-between text-xs text-slate-500">
          <span>{((m.won / m.quota) * 100).toFixed(0)}% attained</span>
          <span>
            Won + commit = {((100 * (m.won + m.commit)) / m.quota).toFixed(0)}% of quota · with best case {((100 * (m.won + m.commit + m.best)) / m.quota).toFixed(0)}%
          </span>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Weighted pipeline this quarter" value={money(m.weighted)} hint={`${m.inQCount} deals expected to close by ${format(qEnd, 'MMM d')}`} />
        <Kpi label="Win rate" value={`${m.winRate.toFixed(0)}%`} hint={`${m.closed90} deals closed, last 90 days`} />
        <Kpi label="Average sales cycle" value={`${Math.round(m.cycle)} days`} hint="created → closed won" />
        <Kpi label="At-risk pipeline" value={money(m.atRiskValue)} hint={`${m.atRisk.length} deals flagged by AI scoring`} warn />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <section className="card p-5 xl:col-span-2">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-fuchsia-600" />
            <h2 className="font-semibold">Deals that need you this week</h2>
          </div>
          <p className="text-xs text-slate-500">Biggest at-risk deals, with the AI’s suggested next move</p>
          <ul className="mt-3 divide-y divide-slate-100">
            {[...m.atRisk]
              .sort((a, b) => b.value - a.value)
              .slice(0, 5)
              .map((d) => {
                const owner = REPS.find((r) => r.id === d.ownerId)!
                return (
                  <li key={d.id}>
                    <Link to={`/deals/${d.id}`} className="flex items-start gap-3 py-3 hover:bg-slate-50">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-500" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{co(d.companyId)}</span>
                          <span className="text-sm text-slate-500 tabular-nums">{money(d.value)}</span>
                          <ScoreBadge score={d.score} compact />
                        </div>
                        <p className="mt-0.5 text-sm text-slate-600">{d.score?.next_best_action}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{d.score?.risks[0]}</p>
                      </div>
                      <Avatar initials={owner.initials} className={owner.color} />
                    </Link>
                  </li>
                )
              })}
          </ul>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Open pipeline by stage</h2>
          <ul className="mt-4 space-y-3.5">
            {m.byStage.map((s) => (
              <li key={s.id}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-medium text-slate-700">{s.label}</span>
                  <span className="text-slate-500 tabular-nums">
                    {money(s.value)} · {s.count}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div className={`h-2 rounded-full ${s.color}`} style={{ width: `${(s.value / maxStage) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <section className="card overflow-hidden xl:col-span-2">
          <h2 className="px-5 pt-5 font-semibold">Rep leaderboard</h2>
          <div className="overflow-x-auto">
            <table className="mt-3 w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-2 font-medium">Rep</th>
                  <th className="px-5 py-2 text-right font-medium">Won this quarter</th>
                  <th className="px-5 py-2 font-medium">Quota attainment</th>
                  <th className="px-5 py-2 text-right font-medium">Open pipeline</th>
                  <th className="px-5 py-2 text-right font-medium">Win rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {m.reps.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar initials={r.initials} className={r.color} />
                        <span className="font-medium">{r.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{money(r.won)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-28 rounded-full bg-slate-100">
                          <div className={`h-2 rounded-full ${r.attainment >= 100 ? 'bg-emerald-500' : 'bg-brand-500'}`} style={{ width: `${Math.min(100, r.attainment)}%` }} />
                        </div>
                        <span className="text-xs text-slate-600 tabular-nums">{r.attainment.toFixed(0)}%</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{money(r.pipeline)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{r.winRate.toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Why we lose</h2>
          <p className="text-xs text-slate-500">Closed-lost reasons, last 90 days</p>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={m.losses} layout="vertical" margin={{ left: 0, right: 12 }}>
                <XAxis type="number" hide allowDecimals={false} />
                <YAxis type="category" dataKey="reason" width={130} tickLine={false} axisLine={false} fontSize={12} stroke="#475569" />
                <Tooltip cursor={{ fill: '#f1f5f9' }} formatter={(v) => [v, 'Deals']} contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 13 }} />
                <Bar dataKey="count" fill="#444ce7" radius={[0, 6, 6, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </>
  )
}

function Legend({ cls, label, value }: { cls: string; label: string; value: number }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-xs text-slate-500">
        <span className={`size-2.5 rounded-sm ${cls}`} />
        {label}
      </div>
      <div className="font-semibold tabular-nums">{money(value)}</div>
    </div>
  )
}

function Kpi({ label, value, hint, warn }: { label: string; value: string; hint: string; warn?: boolean }) {
  return (
    <div className={`card p-4 ${warn ? 'border-red-200' : ''}`}>
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1.5 text-2xl font-semibold tracking-tight tabular-nums ${warn ? 'text-red-700' : 'text-slate-900'}`}>{value}</div>
      <div className="mt-1 text-xs text-slate-500">{hint}</div>
    </div>
  )
}
