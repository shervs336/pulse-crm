import { addDays } from 'date-fns'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CallInsights, EmailDraft } from '../../shared/schemas'
import { buildSeed, ME, REPS, type SeedData } from './seed'
import type { Activity, ActivityType, AiScore, Deal, Stage, Task } from './types'
import { STAGE_LABEL } from './types'
import { uid } from './utils'

interface State extends SeedData {
  toast: string | null
  showToast: (m: string) => void
  resetDemo: () => void

  addActivity: (dealId: string, type: ActivityType, text: string, detail?: string, by?: string) => void
  moveDeal: (dealId: string, stage: Stage, lossReason?: string) => void
  updateDeal: (dealId: string, patch: Partial<Deal>) => void
  setScore: (dealId: string, score: AiScore) => void
  addTask: (t: Omit<Task, 'id' | 'done'>) => void
  toggleTask: (id: string) => void
  applyCallInsights: (dealId: string, ins: CallInsights, transcript: string, opts: { stage: boolean; tasks: boolean; objections: boolean }) => void
  logEmail: (dealId: string, to: string, draft: EmailDraft) => void
}

const now = () => new Date().toISOString()

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const act = (dealId: string, type: ActivityType, text: string, detail?: string, by = ME): Activity => ({ id: uid(), dealId, type, text, detail, at: now(), by })
      const touch = (deals: Deal[], id: string, patch: Partial<Deal> = {}) =>
        deals.map((d) => (d.id === id ? { ...d, lastActivityAt: now(), ...patch } : d))

      return {
        ...buildSeed(),
        toast: null,
        showToast: (m) => {
          set({ toast: m })
          window.setTimeout(() => get().toast === m && set({ toast: null }), 3500)
        },
        resetDemo: () => set({ ...buildSeed() }),

        addActivity: (dealId, type, text, detail, by) =>
          set((s) => ({ activities: [act(dealId, type, text, detail, by), ...s.activities], deals: touch(s.deals, dealId) })),

        moveDeal: (dealId, stage, lossReason) => {
          const d = get().deals.find((x) => x.id === dealId)
          if (!d || d.stage === stage) return
          const closed = stage === 'won' || stage === 'lost'
          set((s) => ({
            deals: s.deals.map((x) =>
              x.id === dealId
                ? { ...x, stage, stageChangedAt: now(), lastActivityAt: now(), ...(closed ? { closedAt: now(), lossReason: stage === 'lost' ? lossReason : undefined } : { closedAt: undefined, lossReason: undefined }) }
                : x,
            ),
            activities: [act(dealId, 'stage', `Stage: ${STAGE_LABEL[d.stage]} → ${STAGE_LABEL[stage]}${lossReason ? ` (${lossReason})` : ''}`), ...s.activities],
          }))
        },

        updateDeal: (dealId, patch) => set((s) => ({ deals: s.deals.map((d) => (d.id === dealId ? { ...d, ...patch } : d)) })),

        setScore: (dealId, score) =>
          set((s) => ({
            deals: s.deals.map((d) => (d.id === dealId ? { ...d, score } : d)),
            activities: score.source === 'live' ? [act(dealId, 'ai', `AI score updated: ${score.score}/100 (${score.verdict.replace('_', ' ')})`, undefined, 'ai'), ...s.activities] : s.activities,
          })),

        addTask: (t) => set((s) => ({ tasks: [{ ...t, id: uid(), done: false }, ...s.tasks] })),
        toggleTask: (id) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) })),

        applyCallInsights: (dealId, ins, transcript, opts) => {
          const d = get().deals.find((x) => x.id === dealId)!
          const acts: Activity[] = [act(dealId, 'call', `Call logged: ${ins.summary}`, transcript)]
          const newTasks: Task[] = opts.tasks
            ? ins.next_steps
                .filter((n) => n.owner === 'us')
                .map((n) => ({ id: uid(), dealId, ownerId: d.ownerId, title: n.task, due: addDays(new Date(), n.due_in_days).toISOString(), done: false, source: 'ai' as const }))
            : []
          if (newTasks.length) acts.unshift(act(dealId, 'ai', `AI created ${newTasks.length} task${newTasks.length > 1 ? 's' : ''} from the call`, undefined, 'ai'))
          const patch: Partial<Deal> = { lastActivityAt: now() }
          if (opts.objections && ins.objections.length) patch.objections = [...new Set([...d.objections, ...ins.objections])]
          if (ins.competitors.length) patch.competitors = [...new Set([...d.competitors, ...ins.competitors])]
          if (/approved|confirmed/i.test(ins.budget)) patch.budgetConfirmed = true
          const firstUs = ins.next_steps.find((n) => n.owner === 'us')
          if (firstUs) patch.nextStep = firstUs.task
          if (opts.stage && ins.suggested_stage !== d.stage) {
            patch.stage = ins.suggested_stage
            patch.stageChangedAt = now()
            acts.unshift(act(dealId, 'stage', `Stage: ${STAGE_LABEL[d.stage]} → ${STAGE_LABEL[ins.suggested_stage]} (from call)`))
          }
          set((s) => ({
            deals: s.deals.map((x) => (x.id === dealId ? { ...x, ...patch } : x)),
            tasks: [...newTasks, ...s.tasks],
            activities: [...acts, ...s.activities],
          }))
        },

        logEmail: (dealId, to, draft) =>
          set((s) => ({ activities: [act(dealId, 'email', `Email to ${to}: “${draft.subject}”`, draft.body), ...s.activities], deals: touch(s.deals, dealId) })),
      }
    },
    {
      name: 'pulse-crm-v1',
      partialize: ({ toast: _t, ...rest }) => rest,
    },
  ),
)

export { REPS, ME }
export const repById = (id: string) => REPS.find((r) => r.id === id)!
