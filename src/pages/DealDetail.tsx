import clsx from 'clsx'
import { format } from 'date-fns'
import { ArrowLeft, Building2, CheckCircle2, Circle, FileAudio, Mail, RefreshCw, Sparkles, StickyNote } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CallModal from '../components/CallModal'
import EmailModal from '../components/EmailModal'
import { ActivityItem, Avatar, Badge, ScoreBadge, SourcePill, Spinner } from '../components/ui'
import { dealContext, heuristicScore } from '../lib/ai-local'
import { runAi } from '../lib/ai'
import { REPS, useStore } from '../lib/store'
import { isOpen, OPEN_STAGES, STAGE_LABEL, type Stage } from '../lib/types'
import { daysAgo, money } from '../lib/utils'
import type { LeadScore } from '../../shared/schemas'
import { LostModal } from './Pipeline'

/** Re-scores one deal with Gemini (or the demo model) and saves it. Returns a warning if live AI failed. */
export async function rescoreDeal(dealId: string) {
  const s = useStore.getState()
  const d = s.deals.find((x) => x.id === dealId)!
  const ctx = { companies: s.companies, contacts: s.contacts, activities: s.activities, deals: s.deals }
  const out = await runAi<LeadScore>({ action: 'score', context: dealContext(d, ctx, REPS) }, () => heuristicScore(d, ctx))
  useStore.getState().setScore(dealId, { ...out.result, score: Math.round(out.result.score), scoredAt: new Date().toISOString(), source: out.source })
  return out.warning
}

export default function DealDetail() {
  const { id } = useParams()
  const s = useStore()
  const d = s.deals.find((x) => x.id === id)
  const [scoring, setScoring] = useState(false)
  const [callOpen, setCallOpen] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)
  const [losing, setLosing] = useState(false)
  const [note, setNote] = useState('')
  if (!d) return <p className="text-slate-500">Deal not found.</p>

  const company = s.companies.find((c) => c.id === d.companyId)!
  const contacts = s.contacts.filter((c) => c.companyId === d.companyId)
  const activities = s.activities.filter((a) => a.dealId === d.id)
  const tasks = s.tasks.filter((t) => t.dealId === d.id).sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due))
  const owner = REPS.find((r) => r.id === d.ownerId)!
  const slipped = isOpen(d.stage) && new Date(d.closeDate) < new Date()

  const rescore = async () => {
    setScoring(true)
    const warn = await rescoreDeal(d.id)
    setScoring(false)
    s.showToast(warn ?? 'Deal re-scored')
  }

  const setStage = (stage: Stage) => (stage === 'lost' ? setLosing(true) : s.moveDeal(d.id, stage))

  return (
    <>
      <Link to="/pipeline" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft size={15} /> Pipeline
      </Link>

      <div className="card mb-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
              <Building2 size={20} />
            </span>
            <div>
              <h1 className="text-xl font-semibold">{d.name}</h1>
              <p className="text-sm text-slate-500">
                {company.industry} · {company.employees.toLocaleString()} employees · {company.city}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-semibold tabular-nums">{money(d.value)}</div>
            <div className="text-xs text-slate-500">
              {d.plan} · {d.seats} seats · per year
            </div>
          </div>
        </div>
        {/* Stage path */}
        <div className="mt-5 flex flex-wrap gap-1">
          {OPEN_STAGES.map((st, i) => {
            const cur = OPEN_STAGES.findIndex((x) => x.id === d.stage)
            const done = d.stage === 'won' || i <= cur
            return (
              <button
                key={st.id}
                onClick={() => setStage(st.id)}
                className={clsx(
                  'flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition',
                  d.stage === st.id ? 'bg-brand-600 text-white' : done ? 'bg-brand-100 text-brand-700 hover:bg-brand-200' : 'bg-slate-100 text-slate-500 hover:bg-slate-200',
                )}
              >
                {st.label}
              </button>
            )
          })}
          <button onClick={() => setStage('won')} className={clsx('rounded-md px-3 py-1.5 text-xs font-medium', d.stage === 'won' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-emerald-700 hover:bg-emerald-50')}>
            Won
          </button>
          <button onClick={() => setStage('lost')} className={clsx('rounded-md px-3 py-1.5 text-xs font-medium', d.stage === 'lost' ? 'bg-red-600 text-white' : 'bg-slate-100 text-red-600 hover:bg-red-50')}>
            Lost
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <Fact label="Owner">
            <span className="flex items-center gap-1.5">
              <Avatar initials={owner.initials} className={owner.color} size={6} /> {owner.name}
            </span>
          </Fact>
          <Fact label="Expected close">
            <span className={slipped ? 'font-medium text-red-600' : ''}>
              {format(new Date(d.closeDate), 'MMM d, yyyy')}
              {slipped && ' (passed)'}
            </span>
          </Fact>
          <Fact label="Last activity">{daysAgo(d.lastActivityAt) === 0 ? 'Today' : `${daysAgo(d.lastActivityAt)} days ago`}</Fact>
          <Fact label="Source">{d.source}</Fact>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* AI assistant */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-brand-50 to-fuchsia-50 px-5 py-3">
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles size={16} className="text-fuchsia-600" /> AI deal assistant
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-ai" onClick={() => setCallOpen(true)}>
                  <FileAudio size={15} /> Log a call
                </button>
                <button className="btn-secondary" onClick={() => setEmailOpen(true)}>
                  <Mail size={15} /> Draft follow-up
                </button>
                <button className="btn-secondary" onClick={rescore} disabled={scoring}>
                  {scoring ? <span className="inline-block size-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" /> : <RefreshCw size={15} />} Re-score
                </button>
              </div>
            </div>
            {d.score ? (
              <div className="grid gap-5 p-5 md:grid-cols-[150px_1fr]">
                <div className="text-center">
                  <ScoreRing value={d.score.score} />
                  <div className="mt-2">
                    <ScoreBadge score={d.score} />
                  </div>
                  <div className="mt-2 flex flex-col items-center gap-1 text-[11px] text-slate-400">
                    <SourcePill source={d.score.source} />
                    scored {format(new Date(d.score.scoredAt), 'MMM d, h:mm a')}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="mb-1.5 text-xs font-medium tracking-wider text-emerald-700 uppercase">Working for us</h3>
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {d.score.reasons.map((r) => (
                        <li key={r} className="flex gap-2">
                          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-emerald-500" />
                          {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="mb-1.5 text-xs font-medium tracking-wider text-red-700 uppercase">Risks</h3>
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {d.score.risks.length === 0 && <li className="text-slate-400">None flagged</li>}
                      {d.score.risks.map((r) => (
                        <li key={r} className="flex gap-2">
                          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-red-500" />
                          {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-lg border border-fuchsia-200 bg-fuchsia-50/60 p-3 sm:col-span-2">
                    <div className="text-xs font-medium text-fuchsia-700">Next best action</div>
                    <p className="mt-0.5 text-sm text-slate-800">{d.score.next_best_action}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 text-sm text-slate-500">
                {isOpen(d.stage) ? 'Not scored yet — click Re-score.' : `This deal is ${STAGE_LABEL[d.stage].toLowerCase()}${d.lossReason ? ` (${d.lossReason})` : ''}.`}
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Activity</h2>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!note.trim()) return
                s.addActivity(d.id, 'note', note.trim())
                setNote('')
              }}
            >
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note…" />
              <button className="btn-secondary">
                <StickyNote size={15} /> Add
              </button>
            </form>
            <ul className="mt-5 space-y-4">
              {activities.map((a) => (
                <ActivityItem key={a.id} {...a} sub={a.by === 'ai' ? 'AI assistant' : REPS.find((r) => r.id === a.by)?.name ?? a.by} />
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Deal facts</h2>
            <dl className="space-y-3 text-sm">
              <Row label="Budget">{d.budgetConfirmed ? <Badge color="green">Confirmed</Badge> : <Badge color="amber">Not confirmed</Badge>}</Row>
              <Row label="Next step">{d.nextStep || <span className="text-slate-400">None set</span>}</Row>
              <Row label="Competitors">{d.competitors.length ? d.competitors.map((c) => <Badge key={c}>{c}</Badge>) : <span className="text-slate-400">None known</span>}</Row>
              <Row label="Objections">
                {d.objections.length ? (
                  <ul className="space-y-1">
                    {d.objections.map((o) => (
                      <li key={o} className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-800">
                        {o}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-slate-400">None logged</span>
                )}
              </Row>
            </dl>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Buying committee</h2>
            <ul className="space-y-3">
              {contacts.map((c) => (
                <li key={c.id} className="flex items-center gap-3">
                  <Avatar initials={c.name.split(' ').map((p) => p[0]).join('')} className="bg-slate-500" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{c.name}</div>
                    <div className="truncate text-xs text-slate-500">{c.title}</div>
                  </div>
                  <Badge color={c.role === 'Champion' ? 'green' : c.role === 'Economic buyer' ? 'violet' : c.role === 'Decision maker' ? 'blue' : 'slate'}>{c.role}</Badge>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Tasks</h2>
            <ul className="space-y-2">
              {tasks.length === 0 && <li className="text-sm text-slate-400">No tasks.</li>}
              {tasks.map((t) => (
                <li key={t.id} className="flex items-start gap-2 text-sm">
                  <button onClick={() => s.toggleTask(t.id)} className="mt-0.5 text-slate-400 hover:text-brand-600" aria-label={t.done ? 'Mark not done' : 'Mark done'}>
                    {t.done ? <CheckCircle2 size={17} className="text-emerald-500" /> : <Circle size={17} />}
                  </button>
                  <div className="flex-1">
                    <span className={t.done ? 'text-slate-400 line-through' : ''}>{t.title}</span>
                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <span className={!t.done && new Date(t.due) < new Date() ? 'font-medium text-red-600' : ''}>Due {format(new Date(t.due), 'MMM d')}</span>
                      {t.source === 'ai' && (
                        <Badge color="violet" className="px-1.5 py-0 text-[10px]">
                          <Sparkles size={9} /> AI
                        </Badge>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {callOpen && (
        <CallModal
          deal={d}
          onClose={() => setCallOpen(false)}
          onApplied={async () => {
            setCallOpen(false)
            s.showToast('Call logged and CRM updated')
            setScoring(true)
            await rescoreDeal(d.id)
            setScoring(false)
          }}
        />
      )}
      {emailOpen && <EmailModal deal={d} onClose={() => setEmailOpen(false)} />}
      <LostModal
        dealId={losing ? d.id : null}
        onClose={() => setLosing(false)}
        onConfirm={(r) => {
          s.moveDeal(d.id, 'lost', r)
          setLosing(false)
        }}
      />
      {scoring && (
        <div className="fixed right-5 bottom-5 z-40 flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm text-white shadow-lg">
          <Spinner /> Re-scoring deal…
        </div>
      )}
    </>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-0.5">{children}</div>
    </div>
  )
}
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 flex flex-wrap gap-1">{children}</dd>
    </div>
  )
}

function ScoreRing({ value }: { value: number }) {
  const r = 46
  const c = 2 * Math.PI * r
  const color = value >= 68 ? '#059669' : value >= 42 ? '#d97706' : '#dc2626'
  return (
    <svg viewBox="0 0 110 110" className="mx-auto size-28" role="img" aria-label={`AI score ${value} out of 100`}>
      <circle cx="55" cy="55" r={r} fill="none" stroke="#f1f5f9" strokeWidth="10" />
      <circle cx="55" cy="55" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} transform="rotate(-90 55 55)" />
      <text x="55" y="60" textAnchor="middle" className="fill-slate-900 text-[26px] font-semibold">
        {value}
      </text>
    </svg>
  )
}
