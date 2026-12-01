import clsx from 'clsx'
import { Activity, Kanban, LayoutDashboard, ListChecks, Menu, MessageSquareText, RotateCcw, Sparkles, Target } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAiLive } from '../lib/ai'
import { ME, repById, useStore } from '../lib/store'
import { Avatar, Toast } from './ui'

const NAV = [
  { to: '/', label: 'Forecast', icon: LayoutDashboard, end: true },
  { to: '/pipeline', label: 'Pipeline', icon: Kanban },
  { to: '/leads', label: 'AI lead ranking', icon: Target },
  { to: '/ask', label: 'Ask your CRM', icon: MessageSquareText },
  { to: '/tasks', label: 'My tasks', icon: ListChecks },
]

export default function Layout() {
  const [open, setOpen] = useState(false)
  const { resetDemo, showToast, tasks } = useStore()
  const live = useAiLive()
  const nav = useNavigate()
  const me = repById(ME)
  const due = tasks.filter((t) => !t.done && t.ownerId === ME && new Date(t.due) <= new Date()).length

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="flex size-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-fuchsia-500 text-white">
          <Activity size={18} />
        </span>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-white">Pulse CRM</div>
          <div className="text-[11px] text-slate-400">Lumen Analytics · Sales</div>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 px-3">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              clsx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition', isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200')
            }
          >
            <Icon size={17} />
            <span className="flex-1">{label}</span>
            {to === '/tasks' && due > 0 && <span className="rounded-full bg-red-500 px-1.5 text-[11px] text-white">{due}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-2 border-t border-white/10 p-3">
        <div className={clsx('flex items-start gap-2.5 rounded-lg px-3 py-2 text-xs', live ? 'bg-fuchsia-500/15 text-fuchsia-200' : 'bg-white/5 text-slate-400')}>
          <Sparkles size={15} className="mt-0.5 shrink-0" />
          <div>
            <div className="font-medium">{live === null ? 'Checking AI…' : live ? 'Gemini connected' : 'AI demo mode'}</div>
            <div className="text-[11px] opacity-80">{live ? 'Free tier · live answers' : 'Add a free Gemini key for live AI'}</div>
          </div>
        </div>
        <button
          onClick={() => {
            if (confirm('Reset all demo data to its original state?')) {
              resetDemo()
              showToast('Demo data reset')
              nav('/')
            }
          }}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-white/5 hover:text-slate-200"
        >
          <RotateCcw size={16} />
          Reset demo data
        </button>
        <div className="flex items-center gap-2.5 px-3 pt-2">
          <Avatar initials={me.initials} className={me.color} size={9} />
          <div className="leading-tight">
            <div className="text-xs font-medium text-slate-200">{me.name}</div>
            <div className="text-[11px] text-slate-500">{me.title}</div>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex h-full">
      <aside className="hidden w-60 shrink-0 bg-slate-950 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-slate-900/50" />
          <aside className="relative h-full w-64 bg-slate-950" onClick={(e) => e.stopPropagation()}>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button className="btn-ghost p-1.5" onClick={() => setOpen(true)} aria-label="Menu">
            <Menu size={20} />
          </button>
          <span className="font-semibold">Pulse CRM</span>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>
      <Toast />
    </div>
  )
}
