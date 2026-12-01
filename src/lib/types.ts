import type { LeadScore } from '../../shared/schemas'

export type Stage = 'lead' | 'qualified' | 'discovery' | 'proposal' | 'negotiation' | 'won' | 'lost'

export const OPEN_STAGES: { id: Stage; label: string; prob: number; color: string }[] = [
  { id: 'lead', label: 'Lead', prob: 10, color: 'bg-slate-400' },
  { id: 'qualified', label: 'Qualified', prob: 20, color: 'bg-sky-500' },
  { id: 'discovery', label: 'Discovery', prob: 35, color: 'bg-brand-500' },
  { id: 'proposal', label: 'Proposal', prob: 55, color: 'bg-amber-500' },
  { id: 'negotiation', label: 'Negotiation', prob: 75, color: 'bg-orange-500' },
]
export const STAGE_LABEL: Record<Stage, string> = {
  lead: 'Lead',
  qualified: 'Qualified',
  discovery: 'Discovery',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  won: 'Closed won',
  lost: 'Closed lost',
}
export const stageProb = (s: Stage) => (s === 'won' ? 100 : s === 'lost' ? 0 : OPEN_STAGES.find((x) => x.id === s)!.prob)
export const isOpen = (s: Stage) => s !== 'won' && s !== 'lost'

export type Plan = 'Starter' | 'Growth' | 'Enterprise'
export const PLAN_PRICE: Record<Plan, number> = { Starter: 240, Growth: 480, Enterprise: 900 } // per seat / year

export interface Rep {
  id: string
  name: string
  initials: string
  color: string
  quota: number // quarterly
  title: string
}

export interface Company {
  id: string
  name: string
  industry: string
  employees: number
  domain: string
  city: string
}

export type ContactRole = 'Champion' | 'Economic buyer' | 'Decision maker' | 'Influencer' | 'User'

export interface Contact {
  id: string
  companyId: string
  name: string
  title: string
  email: string
  role: ContactRole
}

export interface AiScore extends LeadScore {
  scoredAt: string
  source: 'live' | 'demo'
}

export interface Deal {
  id: string
  name: string
  companyId: string
  ownerId: string
  stage: Stage
  plan: Plan
  seats: number
  value: number
  source: string
  closeDate: string
  createdAt: string
  stageChangedAt: string
  lastActivityAt: string
  nextStep: string
  competitors: string[]
  objections: string[]
  budgetConfirmed: boolean
  lossReason?: string
  closedAt?: string
  score?: AiScore
}

export type ActivityType = 'email' | 'email_open' | 'call' | 'meeting' | 'note' | 'stage' | 'ai' | 'task'

export interface Activity {
  id: string
  dealId: string
  type: ActivityType
  text: string
  detail?: string
  at: string
  by: string // rep id, contact name or 'ai'
}

export interface Task {
  id: string
  dealId: string
  ownerId: string
  title: string
  due: string
  done: boolean
  source: 'ai' | 'manual'
}
