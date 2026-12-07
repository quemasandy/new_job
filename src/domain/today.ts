import { addDays, differenceInCalendarDays, endOfDay, startOfDay } from 'date-fns'
import type { Assignee, OpportunityStatus, Stage } from './pipeline'

export type StallDays = Record<Exclude<Stage, 'hired'>, number>

export const DEFAULT_STALL_DAYS: StallDays = {
  discovered: 3,
  qualified: 3,
  preparing: 2,
  applied: 14,
  screening: 7,
  interviewing: 10,
  offer: 5,
}

export type TodayLead = {
  id: number
  status: OpportunityStatus
  stage: Stage
  stageChangedAt: Date
  reactivateAt: Date | null
  myOpenBlockers: number
}

export type TodayTask = {
  id: number
  assignee: Assignee
  status: 'open' | 'done' | 'cancelled'
  dueAt: Date
}

/** Local calendar days spent in the current stage. */
export function daysInStage(stageChangedAt: Date, now: Date): number {
  return differenceInCalendarDays(now, stageChangedAt)
}

/** Stalled = strictly more days than the stage's threshold; hired never stalls. */
export function isStalled(stage: Stage, days: number, stallDays: StallDays): boolean {
  return stage !== 'hired' && days > stallDays[stage]
}

const byDate = <X>(get: (x: X) => Date) => (a: X, b: X) => get(a).getTime() - get(b).getTime()

export function todayView<L extends TodayLead, T extends TodayTask>(
  leads: L[],
  tasks: T[],
  now: Date,
  stallDays: StallDays,
): {
  decisions: { blocked: L[]; reactivate: L[] }
  myTasks: { overdue: T[]; today: T[]; upcoming: T[] }
  stalled: L[]
} {
  const dayStart = startOfDay(now).getTime()
  const dayEnd = endOfDay(now).getTime()
  const upcomingEnd = endOfDay(addDays(now, 7)).getTime()

  const mine = tasks
    .filter((t) => t.assignee === 'me' && t.status === 'open')
    .sort(byDate((t) => t.dueAt))
  const due = (t: T) => t.dueAt.getTime()

  const active = leads.filter((l) => l.status === 'active')
  const byStageAge = byDate<L>((l) => l.stageChangedAt)

  return {
    decisions: {
      blocked: active.filter((l) => l.myOpenBlockers > 0).sort(byStageAge),
      reactivate: leads
        .filter((l) => l.status === 'closed' && l.reactivateAt !== null && l.reactivateAt.getTime() <= dayEnd)
        .sort(byDate((l) => l.reactivateAt as Date)),
    },
    myTasks: {
      overdue: mine.filter((t) => due(t) < dayStart),
      today: mine.filter((t) => due(t) >= dayStart && due(t) <= dayEnd),
      upcoming: mine.filter((t) => due(t) > dayEnd && due(t) <= upcomingEnd),
    },
    stalled: active
      .filter(
        (l) =>
          l.myOpenBlockers === 0 &&
          isStalled(l.stage, daysInStage(l.stageChangedAt, now), stallDays),
      )
      .sort(byStageAge),
  }
}
