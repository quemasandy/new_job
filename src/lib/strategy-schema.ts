import { z } from 'zod'
import { PRIORITIES } from '@/domain/pipeline'
import { SCORE_CRITERIA } from '@/domain/qualification'
import { parseDecimal } from './rule-schema'

const cleanList = z.array(z.string()).transform((l) => [...new Set(l.map((s) => s.trim()).filter(Boolean))])

export const objectiveSchema = z.object({
  name: z.string().trim().min(1, 'La estrategia necesita un nombre'),
  description: z.string().trim(),
  roles: z.array(z.object({ name: z.string().trim(), priority: z.enum(PRIORITIES) }))
    .transform((roles) => roles.filter((r) => r.name !== '')),
  industries: cleanList,
  avoidIndustries: cleanList,
  planBNote: z.string().trim(),
})

export const criteriaSchema = z.object({ freeCriteria: z.string().trim() })

export const sourcesSchema = z.object({ sources: cleanList })

export const scheduleSchema = z.object({
  days: z.array(z.number().int().min(0).max(6)).transform((d) => [...new Set(d)].sort((a, b) => a - b)),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora va como HH:mm, por ejemplo 10:00'),
})

export const autonomySchema = z.object({
  autoPrepare: z.boolean(),
  maxPerRun: z.number('El tope por corrida va de 0 a 50').int('El tope por corrida va de 0 a 50')
    .min(0, 'El tope por corrida va de 0 a 50').max(50, 'El tope por corrida va de 0 a 50'),
  companySuggestions: z.enum(['suggest', 'auto']),
})

const weight = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const n = typeof v === 'number' ? v : parseDecimal(v)
  if (n === null || n < 0) {
    ctx.addIssue({ code: 'custom', message: 'Los pesos son números desde 0' })
    return z.NEVER
  }
  return n
})

export const scoringSchema = z.object({
  weights: z.object(Object.fromEntries(SCORE_CRITERIA.map((c) => [c, weight])) as Record<(typeof SCORE_CRITERIA)[number], typeof weight>)
    .refine((w) => Object.values(w).some((n) => n > 0), 'Al menos un peso debe ser mayor que 0'),
  threshold: z.union([z.string(), z.number()]).transform((v, ctx) => {
    const n = typeof v === 'number' ? v : parseDecimal(v)
    if (n === null || !Number.isInteger(n) || n < 0 || n > 100) {
      ctx.addIssue({ code: 'custom', message: 'El umbral va de 0 a 100' })
      return z.NEVER
    }
    return n
  }),
})
