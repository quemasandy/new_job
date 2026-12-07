'use server'

import { z } from 'zod'
import { getDb } from '@/db/client'
import { markResponse, recordApplication, recordFollowUp, setAck } from '@/db/repo/applications'
import { upsertOffer } from '@/db/repo/offers'
import { CHANNELS } from '@/domain/pipeline'
import { failure, localDate, localDateTime, type ActionError } from './local-date'
import { refreshLead } from './refresh'

const idSchema = z.number().int().positive()
const optionalText = z.string().trim().optional().transform((v) => v || undefined)
const optionalId = z.number().int().positive().optional()

const applicationSchema = z.object({
  channel: z.enum(CHANNELS, 'Elige el canal'),
  /** `YYYY-MM-DDTHH:mm`, local time. */
  sentAt: localDateTime,
  contactId: optionalId,
  cvVersionId: optionalId,
  note: optionalText,
})

export async function recordApplicationAction(
  opportunityId: number,
  input: z.input<typeof applicationSchema>,
): Promise<{ ok: true } | ActionError> {
  try {
    const id = idSchema.parse(opportunityId)
    recordApplication(getDb(), id, applicationSchema.parse(input))
    refreshLead(id, { extra: ['/contactos'] })
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

export async function recordFollowUpAction(opportunityId: number): Promise<{ ok: true } | ActionError> {
  try {
    const id = idSchema.parse(opportunityId)
    recordFollowUp(getDb(), id)
    refreshLead(id)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

const ackSchema = z.object({
  type: z.enum(['generic', 'role'], 'Elige el tipo de acuse'),
  evidence: z.string().trim().min(1, 'El acuse necesita evidencia'),
  /** `YYYY-MM-DDTHH:mm`, local time. */
  at: localDateTime,
})

export async function setAckAction(
  opportunityId: number,
  applicationId: number,
  input: z.input<typeof ackSchema>,
): Promise<{ ok: true } | ActionError> {
  try {
    const id = idSchema.parse(opportunityId)
    setAck(getDb(), idSchema.parse(applicationId), ackSchema.parse(input))
    refreshLead(id)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

export async function markResponseAction(
  opportunityId: number,
  applicationId: number,
  at: string,
): Promise<{ ok: true } | ActionError> {
  try {
    const id = idSchema.parse(opportunityId)
    markResponse(getDb(), idSchema.parse(applicationId), localDateTime.parse(at))
    refreshLead(id, { broad: false })
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

const amount = z.string().trim().refine((v) => v === '' || /^\d+$/.test(v), 'El monto debe ser un número entero')
  .transform((v) => (v === '' ? null : Number(v)))

const offerSchema = z.object({
  originalAmount: amount,
  currency: z.string().trim().min(1, 'Elige la moneda'),
  period: z.enum(['hour', 'month', 'year'], 'Elige el periodo'),
  benefits: z.string().trim().transform((v) => v || null),
  contractMode: z.string().trim().transform((v) => v || null),
  /** `YYYY-MM-DD` or empty. */
  deadline: z.union([z.literal('').transform(() => null), localDate]),
  notes: z.string().trim().transform((v) => v || null),
  decision: z.enum(['pending', 'accepted', 'declined', 'negotiating']),
})

export async function upsertOfferAction(
  opportunityId: number,
  input: z.input<typeof offerSchema>,
): Promise<{ ok: true } | ActionError> {
  try {
    const id = idSchema.parse(opportunityId)
    upsertOffer(getDb(), id, offerSchema.parse(input))
    refreshLead(id)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}
