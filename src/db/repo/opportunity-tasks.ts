import { and, eq, inArray, isNull } from 'drizzle-orm'
import { defaultTaskFor, type Stage, type TaskDraft } from '../../domain/pipeline'
import type { DB } from '../client'
import { blockers, opportunities, tasks } from '../schema'
import type { Blocker, Opportunity, Settings, Task } from '../schema'
import { getSettings } from './settings'

// Task bookkeeping of opportunities — the open-task invariant (every active lead has an open task)
// and the "Resolver bloqueos" task that follows its open blockers — plus the small loaders it needs.
// Shared by the opportunity repo and the task/blocker repos.

/**
 * Runs fn in one transaction (a savepoint when already inside one). better-sqlite3 is synchronous on a
 * single connection, so every query made through `db` inside fn belongs to that transaction.
 */
export function atomically<T>(db: DB, fn: () => T): T {
  return db.transaction(() => fn())
}

export function loadOpportunity(db: DB, id: number): Opportunity {
  const opp = db.select().from(opportunities).where(eq(opportunities.id, id)).get()
  if (!opp) throw new Error(`La oportunidad ${id} no existe`)
  return opp
}

export function openTasksOf(db: DB, opportunityId: number): Task[] {
  return db.select().from(tasks)
    .where(and(eq(tasks.opportunityId, opportunityId), eq(tasks.status, 'open'))).all()
}

export function openBlockersOf(db: DB, opportunityId: number): Blocker[] {
  return db.select().from(blockers)
    .where(and(eq(blockers.opportunityId, opportunityId), isNull(blockers.resolvedAt))).all()
}

/** The stage default task with the user's follow-up cadence and stage assignees. */
export function stageTask(settings: Settings, stage: Stage, now: Date): TaskDraft | null {
  return defaultTaskFor(stage, now, { cadence: settings.followUpCadence, assignees: settings.stageAssignees })
}

/** Inserts an open task; a null opportunityId makes a task not tied to any lead. */
export function insertTask(db: DB, opportunityId: number | null, draft: TaskDraft, now: Date): Task {
  const { title, kind, assignee, dueAt } = draft
  return db.insert(tasks)
    .values({ opportunityId, title, kind, assignee, dueAt, createdAt: now, updatedAt: now }).returning().get()
}

export function setTaskStatus(db: DB, ids: number[], status: 'done' | 'cancelled', now: Date): void {
  if (ids.length === 0) return
  db.update(tasks).set({ status, doneAt: status === 'done' ? now : null, updatedAt: now })
    .where(inArray(tasks.id, ids)).run()
}

/** Marks the open "Resolver bloqueos" tasks done. */
export function completeResolveTasks(db: DB, opportunityId: number, now: Date): void {
  const ids = openTasksOf(db, opportunityId).filter((t) => t.kind === 'resolve_blockers').map((t) => t.id)
  setTaskStatus(db, ids, 'done', now)
}

/** Whether the opportunity has at least one open task. */
export function hasOpenTask(db: DB, opportunityId: number): boolean {
  return db.select({ id: tasks.id }).from(tasks)
    .where(and(eq(tasks.opportunityId, opportunityId), eq(tasks.status, 'open'))).limit(1).get() !== undefined
}

/**
 * Keeps the open-task invariant: when an active opportunity has no open task, creates its stage
 * default task. Returns the created task, or null when none was needed. Logs nothing.
 */
export function ensureStageTask(db: DB, opportunityId: number, now = new Date()): Task | null {
  return atomically(db, () => {
    const opp = loadOpportunity(db, opportunityId)
    if (opp.status !== 'active' || hasOpenTask(db, opportunityId)) return null
    const draft = stageTask(getSettings(db), opp.stage, now)
    return draft ? insertTask(db, opportunityId, draft, now) : null
  })
}

/**
 * "Resolver bloqueos" upkeep of an active opportunity: with any open blocker, ensures one open
 * `resolve_blockers` task; with none, marks those tasks done and ensures the stage task. Logs nothing.
 */
export function syncBlockerTasks(db: DB, opportunityId: number, now = new Date()): void {
  atomically(db, () => {
    if (loadOpportunity(db, opportunityId).status !== 'active') return
    if (openBlockersOf(db, opportunityId).length === 0) {
      completeResolveTasks(db, opportunityId, now)
      ensureStageTask(db, opportunityId, now)
      return
    }
    if (!openTasksOf(db, opportunityId).some((t) => t.kind === 'resolve_blockers')) {
      insertTask(db, opportunityId, { title: 'Resolver bloqueos', kind: 'resolve_blockers', assignee: 'me', dueAt: now }, now)
    }
  })
}
