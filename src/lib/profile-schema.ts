import { z } from 'zod'
import { normalizeUrl } from '@/domain/url'

const text = z.string().transform((s) => s.trim())
const cleanList = z.array(z.string()).transform((l) => [...new Set(l.map((s) => s.trim()).filter(Boolean))])

export const basicSchema = z.object({ fullName: text, location: text, country: text, englishLevel: text })

const positiveInt = (message: string) => z.union([z.string(), z.number()]).transform((v, ctx) => {
  const t = String(v).trim()
  const n = /^\d+$/.test(t) ? Number(t) : NaN
  if (!Number.isSafeInteger(n) || n <= 0) {
    ctx.addIssue({ code: 'custom', message })
    return z.NEVER
  }
  return n
})

export const salarySchema = z.object({
  target: positiveInt('La meta debe ser un entero mayor que 0'),
  floor: positiveInt('El piso debe ser un entero mayor que 0'),
}).refine((s) => s.floor <= s.target, { message: 'El piso no puede superar la meta', path: ['floor'] })
  .transform(({ target, floor }) => ({ targetSalaryUsdMonth: target, floorSalaryUsdMonth: floor }))

export const modesSchema = z.object({
  contractModes: z.array(z.enum(['direct', 'contractor', 'eor'])).transform((m) => (['direct', 'contractor', 'eor'] as const).filter((x) => m.includes(x))),
})

export const masterCvSchema = z.object({ masterCv: text })

export const roleTypesSchema = z.object({ roleTypes: cleanList })

export const caseSchema = z.object({
  title: text.refine((t) => t !== '', 'Escribe el título del caso'),
  context: text,
  actions: text,
  result: text,
  skills: z.string().transform((s) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))]),
  evidenceUrl: text.refine((u) => u === '' || normalizeUrl(u) !== null, 'La evidencia debe ser una URL http o https')
    .transform((u) => (u === '' ? null : u)),
})

export const skillSchema = z.object({
  name: text.refine((t) => t !== '', 'Escribe la habilidad'),
  level: z.enum(['have', 'learning']),
  years: z.union([z.string(), z.number(), z.null()]).transform((v, ctx) => {
    const t = v === null ? '' : String(v).trim()
    if (t === '') return null
    const n = /^\d+$/.test(t) ? Number(t) : NaN
    if (!Number.isSafeInteger(n) || n > 60) {
      ctx.addIssue({ code: 'custom', message: 'Los años van de 0 a 60' })
      return z.NEVER
    }
    return n
  }),
})

export const textLineSchema = z.object({ value: text.refine((t) => t !== '', 'Escribe el texto') })
