'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { resolveBlocker } from '@/db/repo/blockers'
import { createOpportunity, reactivateOpportunity } from '@/db/repo/opportunities'
import { failure, type ActionError } from './local-date'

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
    resolveBlocker(getDb(), idSchema.parse(id), z.string().parse(note))
    refresh()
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
