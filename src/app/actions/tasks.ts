'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { ASSIGNEES, TASK_KINDS } from '@/domain/pipeline'
import { getDb } from '@/db/client'
import { addTask, completeTask, rescheduleTask } from '@/db/repo/tasks'
import { failure, localDateTime, type ActionError } from './local-date'

const draftSchema = z.object({
  title: z.string().trim().min(1, 'La tarea necesita un título'),
  kind: z.enum(TASK_KINDS),
  assignee: z.enum(ASSIGNEES),
  /** `YYYY-MM-DDTHH:mm`, local time. */
  dueAt: localDateTime,
})

export type TaskDraftInput = z.input<typeof draftSchema>

const idSchema = z.number().int().positive()

function refresh(opportunityId?: number | null) {
  revalidatePath('/')
  revalidatePath('/pipeline')
  if (opportunityId) revalidatePath(`/oportunidades/${opportunityId}`)
}

export async function addTaskAction(
  input: TaskDraftInput & { opportunityId?: number },
): Promise<{ ok: true } | ActionError> {
  try {
    const { opportunityId, ...draft } = z.object({
      ...draftSchema.shape,
      opportunityId: idSchema.optional(),
    }).parse(input)
    addTask(getDb(), { ...draft, opportunityId })
    refresh(opportunityId)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

/** Completes a task; `next` is required by the repo when it is the last open task of an active lead. */
export async function completeTaskAction(id: number, next?: TaskDraftInput): Promise<{ ok: true } | ActionError> {
  try {
    const task = completeTask(getDb(), idSchema.parse(id), {
      next: next ? draftSchema.parse(next) : undefined,
    })
    refresh(task.opportunityId)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

export async function rescheduleTaskAction(id: number, dueAt: string): Promise<{ ok: true } | ActionError> {
  try {
    const task = rescheduleTask(getDb(), idSchema.parse(id), localDateTime.parse(dueAt))
    refresh(task.opportunityId)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}
