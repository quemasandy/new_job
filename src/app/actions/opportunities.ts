'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { resolveBlocker } from '@/db/repo/blockers'
import { closeOpportunity, createOpportunity, moveStage, reactivateOpportunity } from '@/db/repo/opportunities'
import { ASSIGNEES, CLOSE_REASONS, STAGES, SUBSTATES, TASK_KINDS, type Stage, type Substate } from '@/domain/pipeline'
import { failure, localDateTime, type ActionError } from './local-date'

const createSchema = z.object({
  companyName: z.string().trim().min(1, 'Escribe la empresa'),
  title: z.string().trim().min(1, 'Escribe el título'),
  url: z.string().trim().optional(),
  description: z.string().trim().optional(),
  strategyId: z.number().int().positive().optional(),
})

export type CreateOpportunityInput = z.input<typeof createSchema>

function refresh(id?: number) {
  revalidatePath('/')
  revalidatePath('/pipeline')
  if (id !== undefined) revalidatePath(`/oportunidades/${id}`)
}

export async function createOpportunityAction(
  input: CreateOpportunityInput,
): Promise<{ ok: true; id: number } | { ok: false; duplicateOfId: number } | ActionError> {
  try {
    const data = createSchema.parse(input)
    const result = createOpportunity(getDb(), {
      companyName: data.companyName,
      title: data.title,
      url: data.url || undefined,
      description: data.description || undefined,
      strategyId: data.strategyId,
    })
    if (!result.ok) return { ok: false, duplicateOfId: result.duplicateOfId }
    refresh(result.opportunity.id)
    return { ok: true, id: result.opportunity.id }
  } catch (e) {
    return failure(e)
  }
}

const idSchema = z.number().int().positive()

export async function resolveBlockerAction(id: number, note: string): Promise<{ ok: true } | ActionError> {
  try {
    const db = getDb()
    const blockerId = idSchema.parse(id)
    const { opportunityId } = resolveBlocker(db, blockerId, z.string().parse(note))
    refresh(opportunityId)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

export async function reactivateAction(id: number): Promise<{ ok: true } | ActionError> {
  try {
    const parsed = idSchema.parse(id)
    reactivateOpportunity(getDb(), parsed)
    refresh(parsed)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

const taskSchema = z.object({
  title: z.string().trim().min(1, 'Escribe el título de la tarea'),
  kind: z.enum(TASK_KINDS),
  assignee: z.enum(ASSIGNEES),
  dueAt: localDateTime,
})

export type MoveTaskInput = z.input<typeof taskSchema>

export async function moveStageAction(
  id: number,
  to: Stage,
  task: MoveTaskInput | null,
  substate?: Substate,
): Promise<{ ok: true } | ActionError> {
  try {
    const parsedId = idSchema.parse(id)
    const stage = z.enum(STAGES).parse(to)
    const allowed: readonly string[] = SUBSTATES[stage as keyof typeof SUBSTATES] ?? []
    const sub = z.string().optional().refine((v) => v === undefined || allowed.includes(v), 'Subestado inválido').parse(substate)
    const draft = task === null ? null : taskSchema.parse(task)
    moveStage(getDb(), parsedId, stage, {
      substate: sub as Substate | undefined,
      task: draft ?? (stage === 'hired' ? undefined : null),
    })
    refresh(parsedId)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

const optionalText = z.string().trim().optional().transform((v) => v || undefined)

const closeSchema = z.object({
  note: optionalText,
  companyFeedback: optionalText,
  ourHypotheses: optionalText,
  doNotReapply: z.boolean().optional(),
  reactivateAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida').optional().or(z.literal('').transform(() => undefined))
    .transform((v, ctx) => {
      if (!v) return undefined
      const [y, m, d] = v.split('-').map(Number)
      const date = new Date(y, m - 1, d, 9, 0)
      if (date.getMonth() !== m - 1 || date.getDate() !== d) {
        ctx.addIssue({ code: 'custom', message: 'Fecha inválida' })
        return z.NEVER
      }
      return date
    }),
})

export type CloseInput = z.input<typeof closeSchema>

export async function closeOpportunityAction(
  id: number,
  reason: (typeof CLOSE_REASONS)[number],
  opts: CloseInput = {},
): Promise<{ ok: true } | ActionError> {
  try {
    const parsedId = idSchema.parse(id)
    const why = z.enum(CLOSE_REASONS).parse(reason)
    const o = closeSchema.parse(opts)
    closeOpportunity(getDb(), parsedId, why, o)
    refresh(parsedId)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}
