'use server'

import { z } from 'zod'
import { getDb } from '@/db/client'
import { addManualBlocker } from '@/db/repo/blockers'
import { addNote } from '@/db/repo/activities'
import { previewFacts, setScores, setSubstate, updateFacts, type FactsPreview } from '@/db/repo/opportunities'
import { SUBSTATES } from '@/domain/pipeline'
import { CRITERION_LABELS, SCORE_CRITERIA, type SubScores } from '@/domain/qualification'
import type { Qualification } from '@/domain/qualification'
import { factsToFormValues } from '@/lib/facts-form'
import { factsSchema, type FactsFormValues } from './facts-schema'
import { failure, type ActionError } from './local-date'
import { refreshLead } from './refresh'

const idSchema = z.number().int().positive()

export async function updateFactsAction(
  id: number,
  facts: FactsFormValues,
): Promise<{ ok: true; qualification: Qualification; values: FactsFormValues } | ActionError> {
  try {
    const parsed = idSchema.parse(id)
    const { opportunity, qualification } = updateFacts(getDb(), parsed, factsSchema.parse(facts))
    refreshLead(parsed)
    // The stored row, not what was sent: the rules may have changed the priority.
    return { ok: true, qualification, values: factsToFormValues(opportunity) }
  } catch (e) {
    return failure(e)
  }
}

/** Evaluates the rules for the values on screen; writes nothing and revalidates nothing. */
export async function previewRulesAction(
  id: number,
  facts: FactsFormValues,
): Promise<({ ok: true } & FactsPreview) | ActionError> {
  try {
    return { ok: true, ...previewFacts(getDb(), idSchema.parse(id), factsSchema.parse(facts)) }
  } catch (e) {
    return failure(e)
  }
}

const scoresSchema = z.object(Object.fromEntries(SCORE_CRITERIA.map((c) => [c, z.object({
  score: z.number('Escribe un puntaje de 0 a 100 en ' + CRITERION_LABELS[c])
    .int('El puntaje de ' + CRITERION_LABELS[c] + ' debe ser entero')
    .min(0, 'El puntaje va de 0 a 100').max(100, 'El puntaje va de 0 a 100'),
  reason: z.string().trim().min(1, 'Escribe la razón de ' + CRITERION_LABELS[c]),
})])) as Record<(typeof SCORE_CRITERIA)[number], z.ZodObject<{ score: z.ZodNumber; reason: z.ZodString }>>)

export async function setScoresAction(
  id: number,
  scores: SubScores,
): Promise<{ ok: true; qualification: Qualification } | ActionError> {
  try {
    const parsed = idSchema.parse(id)
    const { qualification } = setScores(getDb(), parsed, scoresSchema.parse(scores))
    refreshLead(parsed)
    return { ok: true, qualification }
  } catch (e) {
    return failure(e)
  }
}

const blockerSchema = z.object({
  description: z.string().trim().min(1, 'Describe el bloqueo'),
  resolver: z.enum(['me', 'agent', 'company']),
  nextStep: z.string().trim().optional().transform((v) => v || undefined),
})

export async function addManualBlockerAction(
  id: number,
  input: z.input<typeof blockerSchema>,
): Promise<{ ok: true } | ActionError> {
  try {
    const parsed = idSchema.parse(id)
    addManualBlocker(getDb(), parsed, blockerSchema.parse(input))
    refreshLead(parsed)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

const ALL_SUBSTATES = Object.values(SUBSTATES).flat() as [string, ...string[]]

export async function setSubstateAction(
  id: number,
  substate: string,
  evidence?: string,
): Promise<{ ok: true } | ActionError> {
  try {
    const parsed = idSchema.parse(id)
    const sub = z.enum(ALL_SUBSTATES, 'Subestado inválido').parse(substate) as (typeof ALL_SUBSTATES)[number]
    setSubstate(getDb(), parsed, sub as Parameters<typeof setSubstate>[2], { evidence: evidence?.trim() || undefined })
    refreshLead(parsed)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

export async function addNoteAction(
  id: number,
  summary: string,
  evidence?: string,
): Promise<{ ok: true } | ActionError> {
  try {
    const parsed = idSchema.parse(id)
    addNote(getDb(), { opportunityId: parsed, summary: z.string().parse(summary), evidence, author: 'me' })
    refreshLead(parsed, { broad: false })
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}
