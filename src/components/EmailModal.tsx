import { Copy, Send, Sparkles, Wand2 } from 'lucide-react'
import { useState } from 'react'
import type { EmailDraft } from '../../shared/schemas'
import { dealContext, demoEmail } from '../lib/ai-local'
import { runAi, type AiSource } from '../lib/ai'
import { REPS, repById, useStore } from '../lib/store'
import type { Deal } from '../lib/types'
import { daysAgo } from '../lib/utils'
import { Modal, SourcePill, Spinner } from './ui'

const PRESETS = ['Friendly follow-up after our last meeting', 'Short nudge, 3 sentences max', 'Re-engage — they have gone quiet', 'Address their main objection']

export default function EmailModal({ deal, onClose }: { deal: Deal; onClose: () => void }) {
  const s = useStore()
  const contacts = s.contacts.filter((c) => c.companyId === deal.companyId)
  const [to, setTo] = useState((contacts.find((c) => c.role === 'Champion') ?? contacts[0]).id)
  const [instr, setInstr] = useState(daysAgo(deal.lastActivityAt) > 10 ? PRESETS[2] : PRESETS[0])
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<EmailDraft | null>(null)
  const [source, setSource] = useState<AiSource>('demo')
  const rep = repById(deal.ownerId)
  const contact = contacts.find((c) => c.id === to)!

  const generate = async () => {
    setBusy(true)
    const ctx = { companies: s.companies, contacts: s.contacts, activities: s.activities, deals: s.deals }
    const out = await runAi<EmailDraft>(
      { action: 'email', context: `${dealContext(deal, ctx, REPS)}\nEmail goes to: ${contact.name}, ${contact.title}`, input: instr },
      () => demoEmail(deal, { ...ctx, contacts: [contact, ...ctx.contacts.filter((c) => c.id !== contact.id)] }, rep, instr),
    )
    setDraft(out.result)
    setSource(out.source)
    if (out.warning) s.showToast(out.warning)
    setBusy(false)
  }

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={
        <span className="flex items-center gap-2">
          <Sparkles size={18} className="text-fuchsia-600" /> Draft a follow-up
        </span>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
          <div>
            <label className="label" htmlFor="email-to">
              To
            </label>
            <select id="email-to" className="input" value={to} onChange={(e) => setTo(e.target.value)}>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="email-instr">
              What should it say?
            </label>
            <input id="email-instr" className="input" value={instr} onChange={(e) => setInstr(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button key={p} onClick={() => setInstr(p)} className={`rounded-full border px-2.5 py-1 text-xs ${instr === p ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
              {p}
            </button>
          ))}
        </div>
        <button className="btn-ai" onClick={generate} disabled={busy}>
          {busy ? <Spinner /> : <Wand2 size={15} />} {busy ? 'Writing…' : draft ? 'Regenerate' : 'Write draft'}
        </button>

        {draft && (
          <div className="space-y-2 rounded-lg border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Review and edit before sending</span>
              <SourcePill source={source} />
            </div>
            <input className="input font-medium" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} aria-label="Subject" />
            <textarea className="input min-h-56 leading-relaxed" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} aria-label="Body" />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                className="btn-secondary"
                onClick={() => {
                  navigator.clipboard?.writeText(`Subject: ${draft.subject}\n\n${draft.body}`)
                  s.showToast('Copied to clipboard')
                }}
              >
                <Copy size={15} /> Copy
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  s.logEmail(deal.id, contact.name, draft)
                  s.showToast(`Logged to the timeline (demo — no email was sent)`)
                  onClose()
                }}
              >
                <Send size={15} /> Log as sent
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
