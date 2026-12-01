import clsx from 'clsx'
import { format } from 'date-fns'
import { Clock, ThumbsDown, Trophy } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar, Modal, PageHeader, ScoreBadge } from '../components/ui'
import { LOSS_REASONS } from '../lib/seed'
import { ME, REPS, useStore } from '../lib/store'
import { OPEN_STAGES, stageProb, type Stage } from '../lib/types'
import { daysAgo, money } from '../lib/utils'

export default function Pipeline() {
  const { deals, companies, moveDeal, showToast } = useStore()
  const [owner, setOwner] = useState<string>('all')
  const [drag, setDrag] = useState<string | null>(null)
  const [over, setOver] = useState<Stage | null>(null)
  const [losing, setLosing] = useState<string | null>(null)
  const nav = useNavigate()
  const co = (id: string) => companies.find((c) => c.id === id)?.name ?? ''
  const visible = deals.filter((d) => owner === 'all' || d.ownerId === owner)

  const drop = (stage: Stage) => {
    if (drag) {
      if (stage === 'lost') setLosing(drag)
      else {
        moveDeal(drag, stage)
        if (stage === 'won') showToast('Closed won 🎉 Nice work!')
      }
    }
    setDrag(null)
    setOver(null)
  }
  const zone = (stage: Stage) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault()
      setOver(stage)
    },
    onDragLeave: () => setOver(null),
    onDrop: () => drop(stage),
  })

  return (
    <>
      <PageHeader
        title="Pipeline"
        subtitle="Drag deals between stages. Cards are sorted by AI score."
        actions={
          <div className="inline-flex rounded-lg bg-slate-200/60 p-1 text-sm">
            {[{ id: 'all', name: 'Everyone' }, { id: ME, name: 'My deals' }, ...REPS.filter((r) => r.id !== ME).map((r) => ({ id: r.id, name: r.name.split(' ')[0] }))].map((o) => (
              <button key={o.id} onClick={() => setOwner(o.id)} className={clsx('rounded-md px-3 py-1', owner === o.id ? 'bg-white font-medium shadow-sm' : 'text-slate-500')}>
                {o.name}
              </button>
            ))}
          </div>
        }
      />
      <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
        <div className="flex min-w-max gap-3">
          {OPEN_STAGES.map((s) => {
            const items = visible.filter((d) => d.stage === s.id).sort((a, b) => (b.score?.score ?? 0) - (a.score?.score ?? 0))
            const total = items.reduce((t, d) => t + d.value, 0)
            return (
              <div key={s.id} {...zone(s.id)} className={clsx('flex w-[270px] flex-col rounded-xl bg-slate-100/80 p-2 transition', over === s.id && 'ring-2 ring-brand-500')}>
                <div className="px-2 py-2">
                  <div className="flex items-center gap-2">
                    <span className={clsx('size-2 rounded-full', s.color)} />
                    <span className="text-sm font-semibold">{s.label}</span>
                    <span className="rounded-full bg-white px-1.5 text-xs text-slate-500">{items.length}</span>
                    <span className="ml-auto text-xs text-slate-400">{s.prob}%</span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {money(total)} · <span className="text-slate-400">{money((total * stageProb(s.id)) / 100)} weighted</span>
                  </div>
                </div>
                <div className="flex max-h-[calc(100vh-250px)] flex-col gap-2 overflow-y-auto p-0.5">
                  {items.map((d) => {
                    const owner = REPS.find((r) => r.id === d.ownerId)!
                    const quiet = daysAgo(d.lastActivityAt)
                    const slipped = new Date(d.closeDate) < new Date()
                    return (
                      <div
                        key={d.id}
                        draggable
                        onDragStart={() => setDrag(d.id)}
                        onDragEnd={() => setDrag(null)}
                        onClick={() => nav(`/deals/${d.id}`)}
                        className={clsx('cursor-grab rounded-lg border border-slate-200 bg-white p-3 shadow-xs transition hover:border-brand-500 active:cursor-grabbing', drag === d.id && 'opacity-40')}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm leading-snug font-medium">{co(d.companyId)}</p>
                          <ScoreBadge score={d.score} compact />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {d.plan} · {d.seats} seats
                        </p>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-sm font-semibold tabular-nums">{money(d.value)}</span>
                          <Avatar initials={owner.initials} className={owner.color} size={6} />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px]">
                          <span className={slipped ? 'font-medium text-red-600' : 'text-slate-400'}>
                            {slipped ? 'Close date passed' : `Close ${format(new Date(d.closeDate), 'MMM d')}`}
                          </span>
                          <span className={clsx('inline-flex items-center gap-1', quiet > 14 ? 'font-medium text-red-600' : quiet > 6 ? 'text-amber-600' : 'text-slate-400')}>
                            <Clock size={11} />
                            {quiet === 0 ? 'today' : `${quiet}d`}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
          <div className="flex w-32 flex-col gap-3">
            <div {...zone('won')} className={clsx('flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-xs transition', over === 'won' ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-300 text-slate-400')}>
              <Trophy size={18} /> Closed won
            </div>
            <div {...zone('lost')} className={clsx('flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-xs transition', over === 'lost' ? 'border-red-400 bg-red-50 text-red-600' : 'border-slate-300 text-slate-400')}>
              <ThumbsDown size={18} /> Closed lost
            </div>
          </div>
        </div>
      </div>
      <LostModal
        dealId={losing}
        onClose={() => setLosing(null)}
        onConfirm={(reason) => {
          moveDeal(losing!, 'lost', reason)
          showToast('Deal marked lost')
          setLosing(null)
        }}
      />
    </>
  )
}

export function LostModal({ dealId, onClose, onConfirm }: { dealId: string | null; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState(LOSS_REASONS[0])
  return (
    <Modal open={!!dealId} onClose={onClose} title="Why was this deal lost?">
      <div className="space-y-2">
        {LOSS_REASONS.map((r) => (
          <label key={r} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />
            {r}
          </label>
        ))}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary" onClick={() => onConfirm(reason)}>
          Mark lost
        </button>
      </div>
    </Modal>
  )
}
