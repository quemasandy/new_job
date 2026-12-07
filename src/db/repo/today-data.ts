import { and, asc, eq, isNotNull, isNull, or } from 'drizzle-orm'
import { STAGE_LABELS } from '../../domain/pipeline'
import type { Assignee, Stage, TaskKind } from '../../domain/pipeline'
import { daysInStage, todayView } from '../../domain/today'
import type { TodayLead, TodayTask } from '../../domain/today'
import type { DB } from '../client'
import { blockers, companies, opportunities, strategies, tasks } from '../schema'
import { getSettings } from './settings'

export type TodayBlocker = { id: number; description: string; nextStep: string | null }

export type TodayLeadItem = TodayLead & {
  title: string
  companyName: string
  stageLabel: string
  daysInStage: number
  /** Days after which the stage counts as stalled; null for Contratado. */
  stallThreshold: number | null
  /** Open blockers addressed to me. */
  blockers: TodayBlocker[]
}

export type TodayTaskItem = TodayTask & {
  title: string
  kind: TaskKind
  assignee: Assignee
  opportunityId: number | null
  opportunityTitle: string | null
  companyName: string | null
  /** The only open task of an active lead: completing it needs a next one. */
  isOnlyOpenTask: boolean
}

export type TodayData = {
  decisions: { blocked: TodayLeadItem[]; reactivate: TodayLeadItem[] }
  myTasks: { overdue: TodayTaskItem[]; today: TodayTaskItem[]; upcoming: TodayTaskItem[] }
  stalled: TodayLeadItem[]
  strategies: { id: number; name: string }[]
}

/** Everything the Hoy screen shows, in a fixed number of queries. */
export function loadTodayData(db: DB, now = new Date()): TodayData {
  const settings = getSettings(db)

  const leadRows = db.select({
    id: opportunities.id,
    title: opportunities.title,
    companyName: companies.name,
    status: opportunities.status,
    stage: opportunities.stage,
    stageChangedAt: opportunities.stageChangedAt,
    reactivateAt: opportunities.reactivateAt,
  }).from(opportunities)
    .innerJoin(companies, eq(opportunities.companyId, companies.id))
    .where(or(
      eq(opportunities.status, 'active'),
      and(eq(opportunities.status, 'closed'), isNotNull(opportunities.reactivateAt)),
    ))
    .all()

  const blockersByLead = new Map<number, TodayBlocker[]>()
  const blockerRows = db.select({
    id: blockers.id,
    opportunityId: blockers.opportunityId,
    description: blockers.description,
    nextStep: blockers.nextStep,
  }).from(blockers)
    .innerJoin(opportunities, eq(blockers.opportunityId, opportunities.id))
    .where(and(
      isNull(blockers.resolvedAt),
      eq(blockers.resolver, 'me'),
      eq(opportunities.status, 'active'),
    ))
    .orderBy(asc(blockers.id))
    .all()
  for (const { opportunityId, ...b } of blockerRows) {
    blockersByLead.set(opportunityId, [...(blockersByLead.get(opportunityId) ?? []), b])
  }

  const taskRows = db.select({
    id: tasks.id,
    title: tasks.title,
    kind: tasks.kind,
    assignee: tasks.assignee,
    status: tasks.status,
    dueAt: tasks.dueAt,
    opportunityId: tasks.opportunityId,
    opportunityTitle: opportunities.title,
    companyName: companies.name,
    opportunityStatus: opportunities.status,
  }).from(tasks)
    .leftJoin(opportunities, eq(tasks.opportunityId, opportunities.id))
    .leftJoin(companies, eq(opportunities.companyId, companies.id))
    .where(eq(tasks.status, 'open'))
    .orderBy(asc(tasks.dueAt), asc(tasks.id))
    .all()

  const openPerLead = new Map<number, number>()
  for (const t of taskRows) {
    if (t.opportunityId !== null) openPerLead.set(t.opportunityId, (openPerLead.get(t.opportunityId) ?? 0) + 1)
  }

  const leads: TodayLeadItem[] = leadRows.map((l) => ({
    ...l,
    myOpenBlockers: blockersByLead.get(l.id)?.length ?? 0,
    blockers: blockersByLead.get(l.id) ?? [],
    stageLabel: STAGE_LABELS[l.stage],
    daysInStage: daysInStage(l.stageChangedAt, now),
    stallThreshold: l.stage === 'hired' ? null : settings.stallDays[l.stage as Exclude<Stage, 'hired'>],
  }))

  const taskItems: TodayTaskItem[] = taskRows.map(({ opportunityStatus, ...t }) => ({
    ...t,
    isOnlyOpenTask: opportunityStatus === 'active' && openPerLead.get(t.opportunityId as number) === 1,
  }))

  const view = todayView(leads, taskItems, now, settings.stallDays)

  return {
    ...view,
    strategies: db.select({ id: strategies.id, name: strategies.name }).from(strategies)
      .where(eq(strategies.active, true)).orderBy(asc(strategies.id)).all(),
  }
}
