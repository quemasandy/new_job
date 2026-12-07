import { format } from 'date-fns'
import { and, asc, eq } from 'drizzle-orm'
import type { Assignee, OpportunityStatus, TaskDraft } from '../../domain/pipeline'
import type { DB } from '../client'
import { companies, opportunities, tasks } from '../schema'
import type { Opportunity, Task } from '../schema'
import { leadRefs, logActivity, type AuthorOpts } from './activities'
import { recordFollowUp } from './applications'
import { atomically, insertTask, loadOpportunity, openTasksOf, setTaskStatus } from './opportunity-tasks'

// Tasks of leads (and loose ones). Every function keeps the open-task invariant: an active lead
// always has at least one open task.

const NOT_ACTIVE = 'Solo se agregan tareas a oportunidades activas'

export type NewTask = TaskDraft & { opportunityId?: number }

function loadTask(db: DB, id: number): Task {
  const task = db.select().from(tasks).where(eq(tasks.id, id)).get()
  if (!task) throw new Error(`La tarea ${id} no existe`)
  return task
}

function leadOf(db: DB, task: Task): Opportunity | null {
  return task.opportunityId !== null ? loadOpportunity(db, task.opportunityId) : null
}

function checkedDraft(draft: TaskDraft): TaskDraft {
  const title = draft.title.trim()
  if (title === '') throw new Error('La tarea necesita un título')
  return { ...draft, title }
}

/** Adds an open task to an active lead, or a task tied to no lead. */
export function addTask(db: DB, input: NewTask, opts: AuthorOpts = {}, now = new Date()): Task {
  const { opportunityId, ...draft } = input
  const checked = checkedDraft(draft)
  return atomically(db, () => {
    const opp = opportunityId !== undefined ? loadOpportunity(db, opportunityId) : null
    if (opp && opp.status !== 'active') throw new Error(NOT_ACTIVE)
    const task = insertTask(db, opp?.id ?? null, checked, now)
    logActivity(db, {
      ...(opp ? leadRefs(opp) : {}),
      type: 'task_added',
      author: opts.author ?? 'me',
      summary: `Tarea agregada: «${task.title}»`,
      data: { taskId: task.id },
    }, now)
    return task
  })
}

export type CloseTaskOptions = AuthorOpts & {
  /** The task that follows, for the same lead. */
  next?: TaskDraft
}

function closeTask(db: DB, id: number, status: 'done' | 'cancelled', opts: CloseTaskOptions, now: Date): Task {
  const author = opts.author ?? 'me'
  const next = opts.next && checkedDraft(opts.next)
  return atomically(db, () => {
    const task = loadTask(db, id)
    if (task.status !== 'open') throw new Error('La tarea ya no está abierta')
    const opp = leadOf(db, task)
    const active = opp?.status === 'active'
    if (next && opp && !active) throw new Error(NOT_ACTIVE)

    // Completing a follow-up records it: the next follow-up (or `next`) replaces it.
    if (opp && active && status === 'done' && task.kind === 'follow_up') {
      recordFollowUp(db, opp.id, { author, next }, now)
      return loadTask(db, id)
    }
    if (opp && active && !next && !openTasksOf(db, opp.id).some((t) => t.id !== id)) {
      throw new Error('Define la siguiente tarea')
    }

    setTaskStatus(db, [id], status, now)
    const created = next ? insertTask(db, task.opportunityId, next, now) : null
    logActivity(db, {
      ...(opp ? leadRefs(opp) : {}),
      type: status === 'done' ? 'task_completed' : 'task_cancelled',
      author,
      summary: `Tarea ${status === 'done' ? 'completada' : 'cancelada'}: «${task.title}»`
        + (created ? ` · Siguiente: «${created.title}»` : ''),
      data: { taskId: id, nextTaskId: created?.id ?? null },
    }, now)
    return loadTask(db, id)
  })
}

/**
 * Marks an open task done, opening `next` for the same lead when given. Throws 'Define la
 * siguiente tarea' when it would leave an active lead without open tasks. Completing a follow-up
 * of an active lead records the follow-up (recordFollowUp): without `next`, the next follow-up
 * task is created automatically.
 */
export function completeTask(db: DB, id: number, opts: CloseTaskOptions = {}, now = new Date()): Task {
  return closeTask(db, id, 'done', opts, now)
}

/** Cancels an open task. Same protection and `next` as completeTask, but a cancelled follow-up records nothing. */
export function cancelTask(db: DB, id: number, opts: CloseTaskOptions = {}, now = new Date()): Task {
  return closeTask(db, id, 'cancelled', opts, now)
}

/** Moves the due date of an open task. */
export function rescheduleTask(db: DB, id: number, dueAt: Date, opts: AuthorOpts = {}, now = new Date()): Task {
  return atomically(db, () => {
    const task = loadTask(db, id)
    if (task.status !== 'open') throw new Error('Solo se reprograman tareas abiertas')
    const opp = leadOf(db, task)
    const updated = db.update(tasks).set({ dueAt, updatedAt: now }).where(eq(tasks.id, id)).returning().get()
    logActivity(db, {
      ...(opp ? leadRefs(opp) : {}),
      type: 'task_rescheduled',
      author: opts.author ?? 'me',
      summary: `Tarea «${task.title}» reprogramada al ${format(dueAt, 'dd/MM/yyyy')}`,
      data: { taskId: id, from: task.dueAt, to: dueAt },
    }, now)
    return updated
  })
}

export type TaskFilter = { assignee?: Assignee; status?: Task['status']; opportunityId?: number }

export type TaskListItem = Task & {
  opportunityTitle: string | null
  companyName: string | null
  opportunityStatus: OpportunityStatus | null
}

/** Tasks with their lead and company, by due date then id. */
export function listTasks(db: DB, filter: TaskFilter = {}): TaskListItem[] {
  return db.select({
    task: tasks,
    opportunityTitle: opportunities.title,
    companyName: companies.name,
    opportunityStatus: opportunities.status,
  })
    .from(tasks)
    .leftJoin(opportunities, eq(tasks.opportunityId, opportunities.id))
    .leftJoin(companies, eq(opportunities.companyId, companies.id))
    .where(and(
      filter.assignee ? eq(tasks.assignee, filter.assignee) : undefined,
      filter.status ? eq(tasks.status, filter.status) : undefined,
      filter.opportunityId !== undefined ? eq(tasks.opportunityId, filter.opportunityId) : undefined,
    ))
    .orderBy(asc(tasks.dueAt), asc(tasks.id))
    .all()
    .map(({ task, ...lead }) => ({ ...task, ...lead }))
}
