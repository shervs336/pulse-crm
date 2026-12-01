import { addDays, addHours, startOfDay } from 'date-fns'
import type { Activity, Company, Contact, ContactRole, Deal, Plan, Rep, Stage, Task } from './types'
import { PLAN_PRICE } from './types'
import { heuristicScore } from './ai-local'

export const REPS: Rep[] = [
  { id: 'r1', name: 'Alex Rivera', initials: 'AR', color: 'bg-brand-600', quota: 100000, title: 'Account Executive' },
  { id: 'r2', name: 'Priya Nair', initials: 'PN', color: 'bg-emerald-600', quota: 100000, title: 'Senior AE' },
  { id: 'r3', name: 'Jordan Kim', initials: 'JK', color: 'bg-amber-600', quota: 80000, title: 'Account Executive' },
  { id: 'r4', name: 'Sam Okoro', initials: 'SO', color: 'bg-rose-600', quota: 80000, title: 'Account Executive' },
]
export const ME = 'r1'

export const COMPETITORS = ['Metricstack', 'Trackwise', 'In-house dashboards', 'Insightly BI']
export const LOSS_REASONS = ['Price', 'Lost to competitor', 'No decision', 'Timing / budget freeze', 'Missing feature']
const SOURCES = ['Inbound demo request', 'Outbound', 'Partner referral', 'Webinar', 'Customer referral', 'Free trial']

const COMPANIES: [string, string, string][] = [
  ['Brightpath Learning', 'EdTech', 'Austin'],
  ['Ferncliff Bank', 'Financial services', 'Charlotte'],
  ['Tidewater Freight', 'Logistics', 'Savannah'],
  ['Quillon Software', 'SaaS', 'Seattle'],
  ['Juniper Ridge Health', 'Healthcare', 'Denver'],
  ['Arcwell Energy', 'Energy', 'Houston'],
  ['Basalt Games', 'Gaming', 'Los Angeles'],
  ['Copperleaf Retail', 'Retail', 'Chicago'],
  ['Driftwood Media', 'Media', 'New York'],
  ['Everfield Insurance', 'Insurance', 'Hartford'],
  ['Foxglove Pharma', 'Life sciences', 'Boston'],
  ['Granite Peak Outdoor', 'E-commerce', 'Salt Lake City'],
  ['Harborline Travel', 'Travel', 'Miami'],
  ['Ironbark Security', 'Cybersecurity', 'Arlington'],
  ['Kestrel Fintech', 'Fintech', 'San Francisco'],
  ['Lanternfish Labs', 'SaaS', 'Portland'],
  ['Moonridge Apparel', 'E-commerce', 'Brooklyn'],
  ['Nimbus Ledger', 'Fintech', 'New York'],
  ['Orchard & Vine', 'Food & beverage', 'Sonoma'],
  ['Pinecrest Realty', 'Real estate', 'Phoenix'],
  ['Quartzline Telecom', 'Telecom', 'Dallas'],
  ['Riverstone Foods', 'CPG', 'Minneapolis'],
  ['Saltmarsh Studios', 'Media', 'Atlanta'],
  ['Thistle Pay', 'Fintech', 'Boston'],
  ['Umberline Auto', 'Automotive', 'Detroit'],
  ['Vantor Cloud', 'SaaS', 'San Jose'],
  ['Willowmere Hotels', 'Hospitality', 'Nashville'],
  ['Yarrow Health', 'Healthcare', 'Raleigh'],
  ['Zephyr Mobility', 'Transportation', 'Oakland'],
  ['Alderbrook Credit Union', 'Financial services', 'Spokane'],
  ['Bluefin Marketplace', 'E-commerce', 'San Diego'],
  ['Cinder & Oak', 'Retail', 'Columbus'],
  ['Dovetail HR', 'SaaS', 'Boulder'],
  ['Emberline Fitness', 'Consumer apps', 'Miami'],
  ['Fieldstone Analytics', 'Consulting', 'Philadelphia'],
  ['Glasswing Health', 'Healthcare', 'Nashville'],
  ['Hollowpine Games', 'Gaming', 'Austin'],
  ['Inkwell Publishing', 'Media', 'New York'],
]

const FIRST = ['Maya', 'Daniel', 'Grace', 'Marcus', 'Elena', 'Victor', 'Hannah', 'Omar', 'Lucia', 'Ben', 'Aisha', 'Tom', 'Rachel', 'Kenji', 'Sofia', 'Nate', 'Chloe', 'Ivan', 'Leah', 'Ravi', 'Nora', 'Felix', 'Tara', 'Devin']
const LAST = ['Chen', 'Brooks', 'Patel', 'Novak', 'Reyes', 'Hughes', 'Lindgren', 'Okafor', 'Silva', 'Murphy', 'Haddad', 'Fischer', 'Kowalski', 'Tanaka', 'Moreau', 'Grant', 'Alvarez', 'Byrne']
const TITLES: [string, ContactRole][] = [
  ['Head of Product', 'Champion'],
  ['VP Engineering', 'Decision maker'],
  ['CFO', 'Economic buyer'],
  ['Director of Growth', 'Champion'],
  ['Product Manager', 'Influencer'],
  ['Data Analyst', 'User'],
  ['COO', 'Economic buyer'],
  ['VP Product', 'Decision maker'],
  ['Head of Data', 'Influencer'],
]

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface SeedData {
  companies: Company[]
  contacts: Contact[]
  deals: Deal[]
  activities: Activity[]
  tasks: Task[]
}

export function buildSeed(): SeedData {
  const r = rng(7)
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  const int = (a: number, b: number) => Math.floor(r() * (b - a + 1)) + a
  let n = 0
  const id = (p: string) => `${p}${(++n).toString(36)}`
  const now = new Date()
  const today = startOfDay(now)
  const iso = (d: Date) => (d > now ? now : d).toISOString()
  const isoFuture = (d: Date) => d.toISOString()

  const companies: Company[] = COMPANIES.map(([name, industry, city]) => ({
    id: id('co'),
    name,
    industry,
    city,
    employees: pick([60, 120, 250, 400, 800, 1500, 3000]),
    domain: name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z]+/g, '') + '.example',
  }))

  const contacts: Contact[] = []
  for (const c of companies) {
    const titles = [...TITLES].sort(() => r() - 0.5).slice(0, int(2, 4))
    for (const [title, role] of titles) {
      const first = pick(FIRST)
      const last = pick(LAST)
      contacts.push({ id: id('ct'), companyId: c.id, name: `${first} ${last}`, title, role, email: `${first}.${last}@${c.domain}`.toLowerCase() })
    }
  }

  const deals: Deal[] = []
  const activities: Activity[] = []
  const tasks: Task[] = []
  const act = (dealId: string, type: Activity['type'], text: string, at: Date, by: string, detail?: string) =>
    activities.push({ id: id('a'), dealId, type, text, at: iso(at), by, detail })

  const planFor = (emp: number): Plan => (emp >= 1500 ? 'Enterprise' : emp >= 250 ? (r() < 0.6 ? 'Growth' : 'Enterprise') : r() < 0.6 ? 'Starter' : 'Growth')
  const seatsFor = (emp: number) => Math.min(120, Math.max(10, Math.round((emp * (0.012 + r() * 0.03)) / 5) * 5))

  const makeDeal = (stage: Stage, created: Date, companyIdx?: number): Deal => {
    const company = companyIdx !== undefined ? companies[companyIdx] : pick(companies)
    const plan = planFor(company.employees)
    const seats = seatsFor(company.employees)
    const owner = pick(REPS)
    const kind = pick(['New business', 'Expansion', 'New business', 'Team rollout'])
    const d: Deal = {
      id: id('d'),
      name: `${company.name} — ${plan} ${kind === 'Expansion' ? 'expansion' : kind === 'Team rollout' ? 'rollout' : ''}`.replace(/ $/, '').trim(),
      companyId: company.id,
      ownerId: owner.id,
      stage,
      plan,
      seats,
      value: seats * PLAN_PRICE[plan],
      source: pick(SOURCES),
      closeDate: '',
      createdAt: iso(created),
      stageChangedAt: iso(created),
      lastActivityAt: iso(created),
      nextStep: '',
      competitors: r() < 0.45 ? [pick(COMPETITORS)] : [],
      objections: [],
      budgetConfirmed: false,
    }
    deals.push(d)
    return d
  }

  const contactsOf = (d: Deal) => contacts.filter((c) => c.companyId === d.companyId)

  // ---- Closed history (last ~9 months)
  for (let i = 0; i < 130; i++) {
    const created = addDays(today, -int(40, 280))
    const won = r() < 0.36
    const d = makeDeal(won ? 'won' : 'lost', created)
    const closed = addDays(created, int(18, 75))
    const closedAt = closed > addDays(today, -1) ? addDays(today, -int(1, 20)) : closed
    d.closedAt = iso(closedAt)
    d.closeDate = iso(closedAt)
    d.stageChangedAt = iso(closedAt)
    d.lastActivityAt = iso(closedAt)
    d.budgetConfirmed = won
    if (!won) d.lossReason = pick(LOSS_REASONS)
    const main = contactsOf(d)[0]
    act(d.id, 'note', `Deal created from ${d.source.toLowerCase()}`, created, d.ownerId)
    act(d.id, 'meeting', `Discovery call with ${main?.name ?? 'customer'}`, addDays(created, int(2, 8)), d.ownerId)
    act(d.id, 'stage', won ? 'Closed won 🎉' : `Closed lost — ${d.lossReason}`, closedAt, d.ownerId)
  }

  // ---- Open pipeline
  const STAGE_COUNTS: [Stage, number][] = [
    ['lead', 9],
    ['qualified', 9],
    ['discovery', 10],
    ['proposal', 9],
    ['negotiation', 7],
  ]
  const EMAIL_SUBJECTS = ['Following up on our demo', 'Pricing for the Growth plan', 'Security questionnaire', 'Recap + next steps', 'Quick question about SSO', 'Pilot success criteria']
  const MEETINGS = ['Discovery call', 'Product demo', 'Technical deep-dive with engineering', 'Pricing review', 'Security review', 'Pilot kickoff', 'Exec alignment call']
  const OBJECTIONS = ['Price is above budget for this year', 'Concerned about implementation time', 'Needs SOC 2 report before legal review', 'Already paying for an in-house dashboard tool', 'Wants SSO on the Growth plan', 'Worried about data residency (EU)']
  const NEXT = {
    lead: ['Book discovery call', 'Qualify budget and timeline', 'Send intro deck'],
    qualified: ['Run discovery with product team', 'Map stakeholders', 'Confirm use cases'],
    discovery: ['Schedule tailored demo', 'Agree pilot success criteria', 'Loop in VP Engineering'],
    proposal: ['Walk CFO through proposal', 'Send revised pricing', 'Answer security questionnaire'],
    negotiation: ['Redlines back from legal', 'Get signature from CFO', 'Finalize multi-year discount'],
  } as Record<Stage, string[]>

  let companyCursor = 0
  for (const [stage, count] of STAGE_COUNTS) {
    for (let i = 0; i < count; i++) {
      const stageIdx = STAGE_COUNTS.findIndex(([s]) => s === stage)
      const created = addDays(today, -int(5 + stageIdx * 8, 20 + stageIdx * 14))
      const d = makeDeal(stage, created, companyCursor++ % companies.length)
      // Recency: most are active, some are going stale
      const staleRoll = r()
      const lastTouchDaysAgo = staleRoll < 0.22 ? int(15, 34) : staleRoll < 0.45 ? int(6, 13) : int(0, 5)
      const lastTouch = addHours(addDays(now, -lastTouchDaysAgo), -int(1, 8))
      d.stageChangedAt = iso(addDays(created, Math.max(1, Math.floor((now.getTime() - created.getTime()) / 864e5 / 2))))
      d.closeDate = isoFuture(
        staleRoll < 0.12 ? addDays(today, -int(2, 12)) : addDays(today, stageIdx >= 3 ? int(3, 35) : int(20, 80)),
      )
      d.budgetConfirmed = stageIdx >= 3 ? r() < 0.75 : stageIdx === 2 ? r() < 0.35 : false
      d.nextStep = pick(NEXT[stage])
      if (stageIdx >= 2 && r() < 0.55) d.objections = [pick(OBJECTIONS)]
      if (stageIdx >= 3 && r() < 0.3) d.objections.push(pick(OBJECTIONS))
      d.objections = [...new Set(d.objections)]

      const cs = contactsOf(d)
      const main = cs.find((c) => c.role === 'Champion') ?? cs[0]
      act(d.id, 'note', `Deal created from ${d.source.toLowerCase()}`, created, d.ownerId)
      const steps = 2 + stageIdx * 2 + int(0, 2)
      const span = Math.max(1, (lastTouch.getTime() - created.getTime()) / 864e5)
      for (let k = 1; k <= steps; k++) {
        const at = k === steps ? lastTouch : addHours(addDays(created, (span * k) / steps), int(9, 17) - 12)
        const roll = r()
        const who = pick(cs)
        if (roll < 0.35) {
          act(d.id, 'email', `Email to ${who.name}: “${pick(EMAIL_SUBJECTS)}”`, at, d.ownerId)
          if (r() < 0.6) act(d.id, 'email_open', `${who.name} opened your email${r() < 0.4 ? ' (3 times)' : ''}`, addHours(at, int(1, 20)), who.name)
        } else if (roll < 0.7) {
          const m = MEETINGS[Math.min(MEETINGS.length - 1, Math.floor((k / steps) * (stageIdx + 2)))]
          act(d.id, 'meeting', `${m} with ${who.name} (${who.title})`, at, d.ownerId)
        } else {
          act(d.id, 'call', `Call with ${who.name}: ${pick(['discussed rollout timeline', 'walked through pricing', 'answered questions on integrations', 'reviewed pilot results', 'checked in on legal review'])}`, at, d.ownerId)
        }
      }
      if (d.objections.length) act(d.id, 'note', `Objection raised: ${d.objections[0]}`, addHours(lastTouch, -30), d.ownerId)
      d.lastActivityAt = iso(lastTouch)
      if (main && stageIdx >= 1) d.nextStep = `${d.nextStep} (${main.name.split(' ')[0]})`

      // Tasks
      if (r() < 0.7) {
        tasks.push({
          id: id('t'),
          dealId: d.id,
          ownerId: d.ownerId,
          title: d.nextStep,
          due: isoFuture(addDays(today, int(-4, 7))),
          done: false,
          source: 'manual',
        })
      }
    }
  }

  // Score open deals with the built-in model so the board is ranked from the start.
  const ctx = { companies, contacts, activities, deals }
  for (const d of deals) if (d.stage !== 'won' && d.stage !== 'lost') d.score = { ...heuristicScore(d, ctx), scoredAt: now.toISOString(), source: 'demo' }

  activities.sort((a, b) => b.at.localeCompare(a.at))
  return { companies, contacts, deals, activities, tasks }
}
