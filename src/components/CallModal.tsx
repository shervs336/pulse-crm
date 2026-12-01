import clsx from 'clsx'
import { ArrowRight, FileText, Sparkles, Wand2 } from 'lucide-react'
import { useState } from 'react'
import type { CallInsights } from '../../shared/schemas'
import { dealContext, demoCallInsights, sampleTranscript } from '../lib/ai-local'
import { runAi, type AiSource } from '../lib/ai'
import { REPS, repById, useStore } from '../lib/store'
import { STAGE_LABEL, type Deal } from '../lib/types'
import { Badge, Modal, SourcePill, Spinner } from './ui'

export default function CallModal({ deal, onClose, onApplied }: { deal: Deal; onClose: () => void; onApplied: () => void }) {
  const s = useStore()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<{ ins: CallInsights; source: AiSource; warning?: string } | null>(null)
  const [opts, setOpts] = useState({ stage: true, tasks: true, objections: true })
  const ctx = { companies: s.companies, contacts: s.contacts, activities: s.activities, deals: s.deals }
  const rep = repById(deal.ownerId)

  const analyze = async () => {
    setBusy(true)
    const out = await runAi<CallInsights>({ action: 'call', context: dealContext(deal, ctx, REPS), input: text }, () => demoCallInsights(text, deal, ctx, rep))
    setRes({ ins: out.result, source: out.source, warning: out.warning })
    setOpts((o) => ({ ...o, stage: out.result.suggested_stage !== deal.stage }))
    setBusy(false)
  }

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={
        <span className="flex items-center gap-2">
          <Sparkles size={18} className="text-fuchsia-600" /> Log a call
        </span>
      }
    >
      {!res ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Paste a call transcript or your rough notes. The assistant pulls out next steps, objections, people and the right stage, and you choose what to apply.</p>
          <textarea className="input min-h-64 font-mono text-xs leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the transcript or notes here…" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button className="btn-ghost text-brand-700" onClick={() => setText(sampleTranscript(deal, ctx, rep))}>
              <FileText size={15} /> Use a sample call
            </button>
            <button className="btn-ai" onClick={analyze} disabled={busy || text.trim().length < 20}>
              {busy ? <Spinner /> : <Wand2 size={15} />} {busy ? 'Reading the call…' : 'Extract CRM updates'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {res.warning && <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-800">{res.warning}</p>}
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-slate-700">{res.ins.summary}</p>
            <div className="flex shrink-0 gap-1.5">
              <Badge color={res.ins.sentiment === 'positive' ? 'green' : res.ins.sentiment === 'negative' ? 'red' : 'slate'}>{res.ins.sentiment}</Badge>
              <SourcePill source={res.source} />
            </div>
          </div>

          <Apply
            on={opts.stage}
            disabled={res.ins.suggested_stage === deal.stage}
            toggle={() => setOpts({ ...opts, stage: !opts.stage })}
            title={
              res.ins.suggested_stage === deal.stage ? (
                <>Stage stays at {STAGE_LABEL[deal.stage]}</>
              ) : (
                <span className="flex items-center gap-1.5">
                  Move stage: {STAGE_LABEL[deal.stage]} <ArrowRight size={13} /> <b>{STAGE_LABEL[res.ins.suggested_stage]}</b>
                </span>
              )
            }
          >
            <p className="text-xs text-slate-500">{res.ins.stage_reason}</p>
          </Apply>

          <Apply on={opts.tasks} disabled={!res.ins.next_steps.some((n) => n.owner === 'us')} toggle={() => setOpts({ ...opts, tasks: !opts.tasks })} title={`Create ${res.ins.next_steps.filter((n) => n.owner === 'us').length} tasks for ${rep.name.split(' ')[0]}`}>
            <ul className="space-y-1 text-sm">
              {res.ins.next_steps.map((n, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Badge color={n.owner === 'us' ? 'blue' : 'slate'} className="mt-0.5">
                    {n.owner === 'us' ? 'Us' : 'Customer'}
                  </Badge>
                  <span className="flex-1">{n.task}</span>
                  <span className="text-xs whitespace-nowrap text-slate-400">in {n.due_in_days}d</span>
                </li>
              ))}
            </ul>
          </Apply>

          <Apply on={opts.objections} disabled={!res.ins.objections.length} toggle={() => setOpts({ ...opts, objections: !opts.objections })} title={`Log ${res.ins.objections.length} objection${res.ins.objections.length === 1 ? '' : 's'}`}>
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700">
              {res.ins.objections.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          </Apply>

          <div className="grid gap-3 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-2">
            <Info label="Budget">{res.ins.budget}</Info>
            <Info label="Timing">{res.ins.close_date_hint}</Info>
            <Info label="Decision makers">{res.ins.decision_makers.join(', ') || 'Not mentioned'}</Info>
            <Info label="Competitors">{res.ins.competitors.join(', ') || 'None mentioned'}</Info>
          </div>

          <div className="flex justify-between gap-2 pt-1">
            <button className="btn-ghost" onClick={() => setRes(null)}>
              Back
            </button>
            <button
              className="btn-primary"
              onClick={() => {
                s.applyCallInsights(deal.id, res.ins, text, opts)
                onApplied()
              }}
            >
              Apply to CRM
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

function Apply({ on, disabled, toggle, title, children }: { on: boolean; disabled?: boolean; toggle: () => void; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className={clsx('rounded-lg border p-3', on && !disabled ? 'border-brand-500/50 bg-brand-50/40' : 'border-slate-200')}>
      <label className={clsx('flex items-center gap-2 text-sm font-medium', disabled ? 'text-slate-400' : 'cursor-pointer')}>
        <input type="checkbox" checked={on && !disabled} disabled={disabled} onChange={toggle} />
        {title}
      </label>
      {children && <div className="mt-2 pl-6">{children}</div>}
    </div>
  )
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-slate-700">{children}</div>
    </div>
  )
}
