import clsx from 'clsx'
import { format, isToday, startOfDay } from 'date-fns'
import { CheckCircle2, Circle, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, PageHeader } from '../components/ui'
import { ME, useStore } from '../lib/store'

export default function Tasks() {
  const { tasks, deals, companies, toggleTask } = useStore()
  const [showDone, setShowDone] = useState(false)
  const today = startOfDay(new Date())
  const mine = tasks.filter((t) => t.ownerId === ME && (showDone || !t.done)).sort((a, b) => a.due.localeCompare(b.due))
  const groups = [
    { label: 'Overdue', items: mine.filter((t) => !t.done && new Date(t.due) < today) },
    { label: 'Today', items: mine.filter((t) => !t.done && isToday(new Date(t.due))) },
    { label: 'Upcoming', items: mine.filter((t) => !t.done && new Date(t.due) > today && !isToday(new Date(t.due))) },
    { label: 'Done', items: mine.filter((t) => t.done) },
  ].filter((g) => g.items.length)

  const dealName = (id: string) => {
    const d = deals.find((x) => x.id === id)
    return companies.find((c) => c.id === d?.companyId)?.name ?? ''
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="My tasks"
        subtitle="Including tasks the AI created from your calls"
        actions={
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show completed
          </label>
        }
      />
      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.label}>
            <h2 className={clsx('mb-2 text-xs font-semibold tracking-wider uppercase', g.label === 'Overdue' ? 'text-red-600' : 'text-slate-500')}>
              {g.label} · {g.items.length}
            </h2>
            <ul className="card divide-y divide-slate-100">
              {g.items.map((t) => (
                <li key={t.id} className="flex items-start gap-3 px-4 py-3">
                  <button onClick={() => toggleTask(t.id)} className="mt-0.5 text-slate-400 hover:text-brand-600" aria-label={t.done ? 'Mark not done' : 'Mark done'}>
                    {t.done ? <CheckCircle2 size={18} className="text-emerald-500" /> : <Circle size={18} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className={clsx('text-sm', t.done && 'text-slate-400 line-through')}>{t.title}</div>
                    <Link to={`/deals/${t.dealId}`} className="text-xs text-brand-600 hover:underline">
                      {dealName(t.dealId)}
                    </Link>
                  </div>
                  {t.source === 'ai' && (
                    <Badge color="violet">
                      <Sparkles size={10} /> AI
                    </Badge>
                  )}
                  <span className="w-14 text-right text-xs text-slate-500">{format(new Date(t.due), 'MMM d')}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {groups.length === 0 && <p className="text-center text-sm text-slate-400">No tasks. 🎉</p>}
      </div>
    </div>
  )
}
