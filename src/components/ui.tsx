import clsx from 'clsx'
import { formatDistanceToNow } from 'date-fns'
import { ArrowRightLeft, Bot, Eye, FileText, Mail, Phone, Sparkles, SquareCheck, Users, X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import type { AiSource } from '../lib/ai'
import { useStore } from '../lib/store'
import type { ActivityType, AiScore } from '../lib/types'

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

const BADGE = {
  slate: 'bg-slate-100 text-slate-700',
  blue: 'bg-brand-50 text-brand-700',
  amber: 'bg-amber-50 text-amber-700',
  green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-red-50 text-red-700',
  violet: 'bg-fuchsia-50 text-fuchsia-700',
}
export function Badge({ color = 'slate', children, className }: { color?: keyof typeof BADGE; children: ReactNode; className?: string }) {
  return <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', BADGE[color], className)}>{children}</span>
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-[6vh]" onMouseDown={onClose}>
      <div className={clsx('card w-full p-6', wide ? 'max-w-3xl' : 'max-w-md')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="btn-ghost p-1" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Toast() {
  const toast = useStore((s) => s.toast)
  if (!toast) return null
  return <div className="fixed bottom-5 left-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg">{toast}</div>
}

export function Avatar({ initials, className, size = 7 }: { initials: string; className?: string; size?: 6 | 7 | 9 }) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        size === 6 ? 'size-6 text-[10px]' : size === 9 ? 'size-9 text-xs' : 'size-7 text-[11px]',
        className ?? 'bg-slate-400',
      )}
    >
      {initials}
    </span>
  )
}

const VERDICT: Record<AiScore['verdict'], { label: string; cls: string }> = {
  hot: { label: 'Hot', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  warm: { label: 'Warm', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  cold: { label: 'Cold', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
  at_risk: { label: 'At risk', cls: 'bg-red-50 text-red-700 ring-red-200' },
}
export function ScoreBadge({ score, compact }: { score?: AiScore; compact?: boolean }) {
  if (!score) return null
  const v = VERDICT[score.verdict]
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1', v.cls)} title={`${v.label} · AI score ${score.score}/100`}>
      <Sparkles size={11} />
      {score.score}
      {!compact && <span className="font-medium">· {v.label}</span>}
    </span>
  )
}

export function SourcePill({ source }: { source: AiSource }) {
  return source === 'live' ? (
    <Badge color="violet">
      <Sparkles size={11} /> Gemini
    </Badge>
  ) : (
    <Badge color="slate" className="ring-1 ring-slate-200">
      Demo mode
    </Badge>
  )
}

const ACT: Record<ActivityType, { icon: typeof Mail; cls: string }> = {
  email: { icon: Mail, cls: 'bg-sky-100 text-sky-700' },
  email_open: { icon: Eye, cls: 'bg-sky-50 text-sky-500' },
  call: { icon: Phone, cls: 'bg-emerald-100 text-emerald-700' },
  meeting: { icon: Users, cls: 'bg-brand-100 text-brand-700' },
  note: { icon: FileText, cls: 'bg-slate-100 text-slate-600' },
  stage: { icon: ArrowRightLeft, cls: 'bg-amber-100 text-amber-700' },
  ai: { icon: Bot, cls: 'bg-fuchsia-100 text-fuchsia-700' },
  task: { icon: SquareCheck, cls: 'bg-slate-100 text-slate-600' },
}
export function ActivityItem({ type, text, at, detail, sub }: { type: ActivityType; text: string; at: string; detail?: string; sub?: ReactNode }) {
  const { icon: Icon, cls } = ACT[type]
  return (
    <li className="flex gap-3">
      <span className={clsx('mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full', cls)}>
        <Icon size={14} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-slate-700">{text}</p>
        {detail && (
          <details className="mt-1">
            <summary className="cursor-pointer text-xs text-brand-600">Show {type === 'email' ? 'email' : 'transcript'}</summary>
            <p className="mt-1 rounded-md bg-slate-50 p-2 text-xs whitespace-pre-wrap text-slate-600">{detail}</p>
          </details>
        )}
        <p className="text-xs text-slate-400">
          {sub}
          {sub && ' · '}
          {formatDistanceToNow(new Date(at), { addSuffix: true })}
        </p>
      </div>
    </li>
  )
}

export function Spinner() {
  return <span className="inline-block size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
}
