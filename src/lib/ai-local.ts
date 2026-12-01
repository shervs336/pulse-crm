// Prompt context builders, plus the built-in "demo mode" used when no API key is configured.
// Demo mode is deliberately simple rule-based logic so the app is always demoable offline.
import { endOfMonth, endOfQuarter, format } from 'date-fns'
import type { AskAnswer, CallInsights, EmailDraft, LeadScore } from '../../shared/schemas'
import type { Activity, Company, Contact, Deal, Rep, Stage } from './types'
import { isOpen, OPEN_STAGES, STAGE_LABEL, stageProb } from './types'
import { daysAgo, money } from './utils'

export interface Ctx {
  companies: Company[]
  contacts: Contact[]
  activities: Activity[]
  deals: Deal[]
  reps?: Rep[]
}

const STAGE_ORDER: Stage[] = ['lead', 'qualified', 'discovery', 'proposal', 'negotiation', 'won']
const stageIdx = (s: Stage) => STAGE_ORDER.indexOf(s)
const lc = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))
const rel = (iso: string) => {
  const d = -daysAgo(iso)
  return d === 0 ? 'today' : d > 0 ? `in ${d} days` : `${-d} days ago`
}

// ---------- Context sent to the AI model ----------

export function dealContext(d: Deal, ctx: Ctx, reps: Rep[]) {
  const co = ctx.companies.find((c) => c.id === d.companyId)!
  const cs = ctx.contacts.filter((c) => c.companyId === d.companyId)
  const acts = ctx.activities.filter((a) => a.dealId === d.id).slice(0, 15)
  const owner = reps.find((r) => r.id === d.ownerId)
  return [
    `Today: ${format(new Date(), 'EEEE, MMMM d, yyyy')}`,
    `Deal: ${d.name}`,
    `Stage: ${STAGE_LABEL[d.stage]} (stage changed ${rel(d.stageChangedAt)})`,
    `Value: ${money(d.value)} per year — ${d.plan} plan, ${d.seats} seats`,
    `Owner: ${owner?.name ?? 'unknown'}`,
    `Expected close: ${format(new Date(d.closeDate), 'MMM d, yyyy')} (${rel(d.closeDate)})`,
    `Source: ${d.source}. Created ${rel(d.createdAt)}.`,
    `Budget confirmed: ${d.budgetConfirmed ? 'yes' : 'no'}`,
    `Competitors: ${d.competitors.join(', ') || 'none known'}`,
    `Open objections: ${d.objections.join('; ') || 'none logged'}`,
    `Next step: ${d.nextStep || 'none set'}`,
    `Company: ${co.name} — ${co.industry}, ~${co.employees} employees, ${co.city}`,
    `Contacts:\n${cs.map((c) => `- ${c.name}, ${c.title} (${c.role})`).join('\n')}`,
    `Recent activity (newest first):\n${acts.map((a) => `- ${rel(a.at)}: ${a.text}${a.detail ? ` — ${a.detail.slice(0, 400)}` : ''}`).join('\n') || '- none'}`,
  ].join('\n')
}

export function pipelineContext(ctx: Ctx, reps: Rep[]) {
  const name = (id: string) => reps.find((r) => r.id === id)?.name ?? id
  const co = (id: string) => ctx.companies.find((c) => c.id === id)?.name ?? ''
  const people = (companyId: string) =>
    ctx.contacts
      .filter((c) => c.companyId === companyId)
      .map((c) => `${c.name} (${c.title}, ${c.role})`)
      .join('; ')
  const lines = ctx.deals
    .filter((d) => isOpen(d.stage) || (d.closedAt && daysAgo(d.closedAt) <= 120))
    .map((d) =>
      [
        d.id,
        d.name,
        `company ${co(d.companyId)}`,
        `owner ${name(d.ownerId)}`,
        `stage ${STAGE_LABEL[d.stage]}`,
        money(d.value),
        isOpen(d.stage) ? `close ${rel(d.closeDate)}` : `closed ${rel(d.closedAt!)}`,
        `last activity ${rel(d.lastActivityAt)}`,
        d.score ? `score ${d.score.score} (${d.score.verdict})` : '',
        d.lossReason ? `loss reason ${d.lossReason}` : '',
        d.competitors.length ? `competitors ${d.competitors.join('/')}` : '',
        d.nextStep ? `next step ${d.nextStep}` : '',
        isOpen(d.stage) ? `budget ${d.budgetConfirmed ? 'confirmed' : 'not confirmed'}` : '',
        isOpen(d.stage) && d.objections.length ? `objections ${d.objections.join('/')}` : '',
        isOpen(d.stage) ? `contacts ${people(d.companyId) || 'none'}` : '',
      ]
        .filter(Boolean)
        .join(' | '),
    )
  return `Today: ${format(new Date(), 'EEEE, MMMM d, yyyy')}\nReps: ${reps.map((r) => `${r.name} (quarterly quota ${money(r.quota)})`).join(', ')}\nDeals (open, plus closed in the last 120 days):\n${lines.join('\n')}`
}

// ---------- Demo-mode lead scoring ----------

export function heuristicScore(d: Deal, ctx: Ctx): LeadScore {
  const cs = ctx.contacts.filter((c) => c.companyId === d.companyId)
  const acts = ctx.activities.filter((a) => a.dealId === d.id)
  const idx = stageIdx(d.stage)
  const reasons: string[] = []
  const risks: string[] = []
  let s = [15, 25, 40, 55, 70][idx] ?? 50

  const quiet = daysAgo(d.lastActivityAt)
  if (quiet <= 3) {
    s += 10
    reasons.push(`Active deal — last touch ${quiet === 0 ? 'today' : `${quiet}d ago`}`)
  } else if (quiet <= 7) s += 4
  else if (quiet <= 14) {
    s -= 6
    risks.push(`No activity for ${quiet} days`)
  } else {
    s -= 18
    risks.push(`Gone quiet — no activity for ${quiet} days`)
  }

  const mentioned = (c: Contact) => acts.some((a) => a.text.includes(c.name))
  const champ = cs.find((c) => c.role === 'Champion' && mentioned(c))
  const eb = cs.find((c) => c.role === 'Economic buyer' && mentioned(c))
  if (champ) {
    s += 6
    reasons.push(`Engaged champion: ${champ.name} (${champ.title})`)
  } else if (idx >= 2) risks.push('No engaged champion identified')
  if (eb) {
    s += 6
    reasons.push(`Economic buyer involved: ${eb.name}`)
  } else if (idx >= 3) {
    s -= 6
    risks.push('Economic buyer not yet engaged')
  }
  if (d.budgetConfirmed) {
    s += 8
    reasons.push('Budget confirmed')
  } else if (idx >= 3) {
    s -= 8
    risks.push('Budget not confirmed at a late stage')
  }
  const opens = acts.filter((a) => a.type === 'email_open' && daysAgo(a.at) <= 7).length
  if (opens) {
    s += 4
    reasons.push(`${opens} email open${opens > 1 ? 's' : ''} in the last week`)
  }
  for (const o of d.objections) {
    s -= 5
    risks.push(`Objection: ${o}`)
  }
  if (d.competitors.length) {
    s -= 4
    risks.push(`Competing with ${d.competitors.join(', ')}`)
  }
  const overdue = daysAgo(d.closeDate)
  if (new Date(d.closeDate) < new Date()) {
    s -= 12
    risks.push(`Close date slipped ${overdue}d ago`)
  }
  s = Math.max(3, Math.min(97, Math.round(s)))
  const verdict: LeadScore['verdict'] =
    (quiet > 14 || new Date(d.closeDate) < new Date()) && idx >= 2 ? 'at_risk' : s >= 68 ? 'hot' : s >= 42 ? 'warm' : 'cold'
  if (!reasons.length) reasons.push(`${STAGE_LABEL[d.stage]} stage, ${d.plan} plan fit for a ${ctx.companies.find((c) => c.id === d.companyId)?.employees}-person company`)

  const contact = (champ ?? cs[0])?.name.split(' ')[0] ?? 'the main contact'
  const step = d.nextStep.replace(/\s*\(.*\)$/, '')
  const next =
    quiet > 14
      ? d.objections[0]
        ? `Re-engage ${contact} with an answer to their concern (${lc(d.objections[0])}) and propose a 20-minute call`
        : step
          ? `Re-engage ${contact} — it's been ${quiet} days. Propose a short call to ${step.charAt(0).toLowerCase() + step.slice(1)}`
          : `Re-engage ${contact} — it's been ${quiet} days. Share a relevant customer story and ask for a check-in`
      : new Date(d.closeDate) < new Date()
        ? `Close date has passed — confirm a realistic date with ${contact} and update the forecast`
        : !eb && idx >= 3
          ? `Ask ${champ?.name ?? 'your champion'} to set up a call with the economic buyer`
          : !d.budgetConfirmed && idx >= 2
            ? 'Confirm budget and the approval process'
            : d.objections[0]
              ? `Address the open objection: ${lc(d.objections[0])}`
              : d.nextStep || 'Agree the next meeting date'
  return { score: s, verdict, reasons: reasons.slice(0, 4), risks: risks.slice(0, 3), next_best_action: next }
}

// ---------- Demo-mode call extraction ----------

export function sampleTranscript(d: Deal, ctx: Ctx, rep: Rep) {
  const cs = ctx.contacts.filter((c) => c.companyId === d.companyId)
  const champ = cs.find((c) => c.role === 'Champion') ?? cs[0]
  const eb = cs.find((c) => c.role === 'Economic buyer') ?? cs[1] ?? cs[0]
  const me = rep.name.split(' ')[0]
  const them = champ.name.split(' ')[0]
  const comp = d.competitors[0] ?? 'Metricstack'
  return `${me}: Thanks for making time, ${them}. Last time you mentioned the team was struggling to see where users drop off in onboarding. How did the pilot go?
${them}: Honestly, really well. The product team loves the funnel views, we found two drop-off points in the first week.
${me}: That's great to hear. What would you need to roll it out to the whole team?
${them}: A couple of things. Our security team needs your SOC 2 report before legal will look at the contract. And I'm a little worried the price is above what we planned for this year.
${me}: Understood. What budget did you have in mind?
${them}: We have budget approved of around ${money(Math.round((d.value * 0.85) / 1000) * 1000)} for this year. ${eb.name.split(' ')[0]}, our ${eb.title}, signs off on anything above that.
${me}: Makes sense. Are you looking at anyone else?
${them}: We did a quick trial of ${comp}, but the team preferred your dashboards.
${me}: Good to know. So next steps: I'll send the SOC 2 report and a revised proposal with a two-year option by Friday. Could we set up a call with ${eb.name.split(' ')[0]} next week to walk through pricing?
${them}: Yes, I'll book time with ${eb.name.split(' ')[0]} for next week. Ideally we'd sign before the end of the quarter.
${me}: Perfect, I'll follow up tomorrow with the documents.`
}

const COMPETITOR_WORDS = ['Metricstack', 'Trackwise', 'Insightly BI', 'in-house', 'spreadsheets']

export function demoCallInsights(transcript: string, d: Deal, ctx: Ctx, rep: Rep): CallInsights {
  const lines = transcript.split(/\n+/).map((l) => l.trim()).filter(Boolean)
  const sentences = lines.flatMap((l) => {
    const m = l.match(/^([A-Z][\w .'-]{0,30}):\s*(.*)$/)
    const speaker = m?.[1] ?? ''
    return (m?.[2] ?? l).split(/(?<=[.!?])\s+/).map((text) => ({ speaker, text: text.trim() }))
  })
  const repFirst = rep.name.split(' ')[0]
  const has = (re: RegExp) => sentences.filter((s) => re.test(s.text))

  // Customer lines only (or every line when the notes have no speaker labels).
  const fromCustomer = (s: { speaker: string }) => !s.speaker || s.speaker !== repFirst
  const budgetS =
    has(/\$\s?\d|budget (is |was )?approved|approved budget/i).filter((s) => !/\?$/.test(s.text))[0] ??
    has(/budget/i).filter((s) => !/\?$/.test(s.text))[0]
  const objections = has(/(security team|SOC ?2|worried|concern|too expensive|price is|above what|not sure|data residency|SSO|legal)/i)
    .filter(fromCustomer)
    .map((s) => s.text.replace(/^(and|but|honestly,?)\s+/i, '').replace(/^./, (c) => c.toUpperCase()))
    .slice(0, 4)
  const competitors = COMPETITOR_WORDS.filter((w) => new RegExp(w, 'i').test(transcript)).map((w) => (w === 'in-house' ? 'In-house dashboards' : w))
  const stepS = has(/\b(I'll|I will|we'll|we will|let's|could we|can you|send|book|schedule|set up|follow up)\b/i).filter(
    (s) => !/\?$/.test(s.text) || /could we|can you/i.test(s.text),
  )
  const due = (t: string) => (/tomorrow/i.test(t) ? 1 : /friday|end of (the )?week|this week/i.test(t) ? 4 : /next week/i.test(t) ? 7 : 5)
  const next_steps = stepS
    .map((s) => ({
      task: s.text
        .replace(/^(so next steps:|perfect,|yes,|great,)\s*/i, '')
        .replace(/^I'll /i, '')
        .replace(/^could we /i, '')
        .replace(/\?$/, '')
        .replace(/^./, (c) => c.toUpperCase()),
      due_in_days: due(s.text),
      owner: (s.speaker && s.speaker !== repFirst ? 'customer' : 'us') as 'us' | 'customer',
    }))
    .slice(0, 5)
  const cs = ctx.contacts.filter((c) => c.companyId === d.companyId)
  const firstSeen = (c: Contact) => transcript.indexOf(c.name.split(' ')[0])
  const decision_makers = cs
    .filter((c) => firstSeen(c) >= 0)
    .sort((a, b) => firstSeen(a) - firstSeen(b))
    .map((c) => `${c.name} — ${c.title}${c.role === 'Economic buyer' ? ' (signs off)' : c.role === 'Champion' ? ' (champion)' : ''}`)
  const pos = (transcript.match(/\b(great|love|loves|really well|preferred|perfect|excited|makes sense)\b/gi) ?? []).length
  const neg = (transcript.match(/\b(worried|concern|expensive|not sure|problem|disappointed|cancel)\b/gi) ?? []).length
  const signals: [RegExp, Stage, string][] = [
    [/redline|order form|signature|countersign|contract (is )?with (our )?legal/i, 'negotiation', 'Contract terms are being negotiated'],
    [/proposal|pricing|quote/i, 'proposal', 'A proposal and pricing are being prepared for the buyer'],
    [/pilot|demo|deep.?dive|trial/i, 'discovery', 'Evaluating the product through a demo or pilot'],
  ]
  const hit = signals.find(([re, st]) => re.test(transcript) && stageIdx(st) >= stageIdx(d.stage))
  const timing = has(/end of (the )?(quarter|month|year)|by (january|february|march|april|may|june|july|august|september|october|november|december)|Q[1-4]\b|next quarter/i)[0]
  const topics = [budgetS && 'budget', objections.length && 'concerns', competitors.length && 'competition', next_steps.length && 'next steps'].filter(Boolean)
  return {
    summary: `Call with ${decision_makers[0]?.split(' — ')[0] ?? 'the customer'} covering ${topics.join(', ') || 'general progress'}. ${pos > neg ? 'The customer sounded positive about the product.' : neg > pos ? 'The customer raised several concerns.' : ''} ${next_steps.length} follow-up${next_steps.length === 1 ? '' : 's'} identified.`.replace(/\s+/g, ' ').trim(),
    sentiment: pos > neg ? 'positive' : neg > pos ? 'negative' : 'neutral',
    suggested_stage: hit ? hit[1] : d.stage,
    stage_reason: hit ? hit[2] : 'No clear signal to change stage',
    next_steps,
    objections,
    budget: budgetS?.text ?? 'Not discussed',
    decision_makers,
    competitors,
    close_date_hint: timing?.text ?? 'Not discussed',
  }
}

// ---------- Demo-mode email ----------

export function demoEmail(d: Deal, ctx: Ctx, rep: Rep, instructions: string): EmailDraft {
  const cs = ctx.contacts.filter((c) => c.companyId === d.companyId)
  const to = cs.find((c) => c.role === 'Champion') ?? cs[0]
  const last = ctx.activities.find((a) => a.dealId === d.id && ['meeting', 'call'].includes(a.type))
  const quiet = daysAgo(d.lastActivityAt) > 10
  const first = to.name.split(' ')[0]
  const recap = last
    ? `Thanks again for ${last.type === 'meeting' ? 'the ' + last.text.split(' with ')[0].toLowerCase() : 'the call'} ${daysAgo(last.at) === 0 ? 'today' : daysAgo(last.at) === 1 ? 'yesterday' : daysAgo(last.at) < 7 ? 'earlier this week' : 'the other week'}.`
    : 'Thanks again for your time recently.'
  // Answer the most recent objection in our own words instead of quoting it back.
  const o = d.objections.at(-1) ?? ''
  const objection = !o
    ? ''
    : '\n\n' +
      (/soc ?2|security/i.test(o)
        ? "I've attached our SOC 2 report so your security team can start their review."
        : /price|budget|expensive/i.test(o)
          ? "On budget, I've put together a couple of options, including a two-year plan, that should fit what you planned for this year."
          : /implementation|rollout|time/i.test(o)
            ? "On implementation: most teams your size are live within two weeks, and I'm happy to share a rollout plan."
            : /in-house|dashboard/i.test(o)
              ? "I can also share how other teams moved off in-house dashboards without losing their history."
              : /sso/i.test(o)
                ? "On SSO, we can include it in your plan, and I'll confirm the details on our call."
                : /residency|eu/i.test(o)
                  ? 'On data residency, we can host your data in the EU. I’ll send over the details.'
                  : `I've also noted your point on ${lc(o).replace(/\.$/, '')} and will come prepared with options.`)
  const step = d.nextStep.replace(/\s*\(.*\)$/, '').replace(/\.$/, '')
  const ours = /^(send|share|prepare|follow up|answer)/i.test(step)
  const ask = quiet
    ? `I know things get busy, so I wanted to check whether ${d.plan} is still a priority for this quarter. Would a 20-minute call on Tuesday or Wednesday work to see if it still makes sense?`
    : ours
      ? `As promised, I'll ${lc(step)}. Could we also find 30 minutes next week to walk through it together? Tuesday or Thursday both work on my side.`
      : `As a next step, could we ${step ? lc(step) : 'set up a short call'} this week? Tuesday or Thursday both work on my side.`
  const tone = /short|brief/i.test(instructions)
  return {
    subject: quiet ? `Still on your radar, ${first}?` : `Next steps on ${d.plan} for ${ctx.companies.find((c) => c.id === d.companyId)?.name}`,
    body: `Hi ${first},\n\n${tone ? '' : recap + ' '}${ask}${tone ? '' : objection}\n\nBest,\n${rep.name}\n${rep.title}, Lumen Analytics`,
  }
}

// ---------- Demo-mode "ask your CRM" ----------

export function demoAsk(question: string, ctx: Ctx, reps: Rep[]): AskAnswer {
  const q = question.toLowerCase()
  const open = ctx.deals.filter((d) => isOpen(d.stage))
  const co = (d: Deal) => ctx.companies.find((c) => c.id === d.companyId)?.name ?? ''
  const rep = reps.find((r) => q.includes(r.name.split(' ')[0].toLowerCase()))
  let pool = rep ? open.filter((d) => d.ownerId === rep.id) : open
  const amount = q.match(/\$?\s?(\d+(?:\.\d+)?)\s?(k|K|thousand)?/)
  const minValue = /over|above|more than|bigger than|>\s?\$?/.test(q) && amount ? Number(amount[1]) * (amount[2] ? 1000 : Number(amount[1]) < 1000 ? 1000 : 1) : 0
  if (minValue) pool = pool.filter((d) => d.value >= minValue)
  const total = (ds: Deal[]) => money(ds.reduce((s, d) => s + d.value, 0))
  const who = rep ? `${rep.name.split(' ')[0]}'s` : 'your team’s'
  const list = (ds: Deal[]) => ds.slice(0, 10).map((d) => d.id)

  if (/stale|touched|quiet|no activity|haven.?t (heard|talked)|inactive|neglect/.test(q)) {
    const weeks = q.match(/(\d+)\s*week/)
    const days = q.match(/(\d+)\s*day/)
    const limit = weeks ? Number(weeks[1]) * 7 : days ? Number(days[1]) : 14
    const ds = pool.filter((d) => daysAgo(d.lastActivityAt) >= limit).sort((a, b) => b.value - a.value)
    return {
      answer: ds.length
        ? `${ds.length} of ${who} open deals${minValue ? ` over ${money(minValue)}` : ''} haven't had activity in ${limit}+ days, worth ${total(ds)} in total. The biggest is ${co(ds[0])} (${money(ds[0].value)}, quiet for ${daysAgo(ds[0].lastActivityAt)} days).`
        : `Nothing has gone quiet for ${limit}+ days${minValue ? ` among deals over ${money(minValue)}` : ''}. Nice work.`,
      deal_ids: list(ds),
    }
  }
  if (/this month|this quarter|end of (the )?quarter|closing|close soon/.test(q)) {
    const end = /quarter/.test(q) ? endOfQuarter(new Date()) : endOfMonth(new Date())
    const ds = pool.filter((d) => new Date(d.closeDate) <= end).sort((a, b) => b.value - a.value)
    const weighted = ds.reduce((s, d) => s + (d.value * stageProb(d.stage)) / 100, 0)
    return {
      answer: `${ds.length} open deals are expected to close by ${format(end, 'MMM d')}, worth ${total(ds)} (${money(weighted)} weighted by stage).${ds.some((d) => new Date(d.closeDate) < new Date()) ? ` ${ds.filter((d) => new Date(d.closeDate) < new Date()).length} of them already have a close date in the past.` : ''}`,
      deal_ids: list(ds),
    }
  }
  if (/risk|slip|worr|danger/.test(q)) {
    const ds = pool.filter((d) => d.score?.verdict === 'at_risk' || (d.score && d.score.score < 35 && stageIdx(d.stage) >= 2)).sort((a, b) => b.value - a.value)
    return { answer: `${ds.length} deals look at risk, worth ${total(ds)}. The common issues are going quiet and close dates that have already passed.`, deal_ids: list(ds) }
  }
  if (/lost|loss|losing|why.*(lose|lost)/.test(q)) {
    const lost = ctx.deals.filter((d) => d.stage === 'lost' && d.closedAt && daysAgo(d.closedAt) <= 120)
    const counts = new Map<string, number>()
    for (const d of lost) counts.set(d.lossReason ?? 'Unknown', (counts.get(d.lossReason ?? 'Unknown') ?? 0) + 1)
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])
    return { answer: `In the last 120 days you lost ${lost.length} deals. Top reasons: ${top.slice(0, 3).map(([r, n]) => `${r} (${n})`).join(', ')}.`, deal_ids: list(lost) }
  }
  if (/forecast|commit|quota|weighted|pipeline/.test(q)) {
    const weighted = pool.reduce((s, d) => s + (d.value * stageProb(d.stage)) / 100, 0)
    const late = pool.filter((d) => ['proposal', 'negotiation'].includes(d.stage))
    return {
      answer: `${who.replace(/^your/, 'Your')} open pipeline is ${total(pool)} across ${pool.length} deals, ${money(weighted)} weighted by stage. ${late.length} deals (${total(late)}) are in Proposal or Negotiation.`,
      deal_ids: list(late.sort((a, b) => b.value - a.value)),
    }
  }
  if (/biggest|largest|top|most valuable/.test(q)) {
    const ds = [...pool].sort((a, b) => b.value - a.value)
    return { answer: `${who.replace(/^your/, 'Your')} biggest open deals are ${ds.slice(0, 3).map((d) => `${co(d)} (${money(d.value)})`).join(', ')}.`, deal_ids: list(ds) }
  }
  const comp = ['metricstack', 'trackwise', 'in-house', 'insightly'].find((c) => q.includes(c))
  if (comp || /competitor|competing|against/.test(q)) {
    const ds = pool.filter((d) => d.competitors.some((c) => !comp || c.toLowerCase().includes(comp)))
    const label = comp ? ds[0]?.competitors.find((c) => c.toLowerCase().includes(comp)) ?? comp : ''
    return {
      answer: comp ? `You're up against ${label} in ${ds.length} open deals, worth ${total(ds)}.` : `${ds.length} open deals have a known competitor, worth ${total(ds)}.`,
      deal_ids: list(ds.sort((a, b) => b.value - a.value)),
    }
  }
  return {
    answer:
      'Demo mode understands questions about stale deals, deals closing this month or quarter, at-risk deals, biggest deals, forecast, competitors and loss reasons. Add a free Gemini API key to ask anything.',
    deal_ids: [],
  }
}

export const STAGES_FOR_SELECT = [...OPEN_STAGES.map((s) => s.id), 'won', 'lost'] as Stage[]
