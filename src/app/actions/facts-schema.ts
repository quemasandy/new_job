import { z } from 'zod'
import type { OpportunityFacts } from '@/db/repo/opportunities'
import { OPPORTUNITY_KINDS, PRIORITIES } from '@/domain/pipeline'
import { VALUE_LABELS } from '@/domain/rules'
import { httpUrl } from '@/lib/url-schema'
import { localDate } from './local-date'

// The Datos form, as raw form values (strings) → OpportunityFacts. Kept out of the 'use server'
// modules, which may only export async functions.

export const CONTRACT_MODES = Object.keys(VALUE_LABELS.contract_modes ?? {}) as [string, ...string[]]

/** Blank text ⇒ null (sin dato). */
const text = z.string().trim().transform((v) => v || null)

/** Optional enum: '' ⇒ null. */
const choice = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.union([z.literal(''), z.enum(values)]).transform((v): T[number] | null => (v === '' ? null : v))

const amount = z.string().trim().refine((v) => v === '' || /^\d+$/.test(v), 'El salario debe ser un número entero')
  .transform((v) => (v === '' ? null : Number(v)))

const date = z.union([z.literal('').transform(() => null), localDate])

export const factsSchema = z.object({
  postedAt: date,
  verified: z.boolean(),
  verifiedUrl: httpUrl('La URL de verificación'),
  remoteFromCountry: choice(['yes', 'no']),
  remoteNote: text,
  /** None checked ⇒ null (sin dato), never []. */
  contractModes: z.array(z.enum(CONTRACT_MODES)).transform((v) => (v.length > 0 ? v : null)),
  salaryMin: amount,
  salaryMax: amount,
  salaryCurrency: text.transform((v) => v?.toUpperCase() ?? null),
  salaryPeriod: choice(['hour', 'month', 'year']),
  salaryType: choice(['published', 'estimated', 'offer']),
  seniority: text,
  roleType: text,
  /** Comma-separated. */
  requiredSkills: z.string().transform((v) => {
    const skills = v.split(',').map((s) => s.trim()).filter(Boolean)
    return skills.length > 0 ? skills : null
  }),
  kind: z.enum(OPPORTUNITY_KINDS),
  description: text,
  priority: z.enum(PRIORITIES),
  fraudFlag: z.boolean(),
}).transform((f): OpportunityFacts => f)

export type FactsFormValues = z.input<typeof factsSchema>
