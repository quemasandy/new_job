import { z } from 'zod'
import { parseDecimal } from './rule-schema'

const text = z.string().trim().optional().transform((v) => v || null)

const url = (label: string) => z.string().trim().optional().transform((v, ctx) => {
  if (!v) return null
  try {
    const u = new URL(v)
    if (u.protocol === 'http:' || u.protocol === 'https:') return v
  } catch { /* falls through */ }
  ctx.addIssue({ code: 'custom', message: `${label} debe ser un enlace (https://…)` })
  return z.NEVER
})

/** The company form: raw text in, a CompanyInput out (rating as a number with one decimal). */
export const companyFormSchema = z.object({
  name: z.string().trim().min(1, 'La empresa necesita un nombre'),
  website: url('El sitio web'),
  careersUrl: url('La página de empleo'),
  ats: text,
  boardToken: text,
  industry: text,
  size: text,
  isConsultancy: z.boolean().optional().transform((v) => v ?? false),
  reputationRating: z.union([z.string(), z.number()]).nullish().transform((v, ctx) => {
    if (v === null || v === undefined || String(v).trim() === '') return null
    const n = typeof v === 'number' ? v : parseDecimal(v)
    if (n === null || n < 0 || n > 5) {
      ctx.addIssue({ code: 'custom', message: 'La nota va de 0 a 5' })
      return z.NEVER
    }
    return Math.round(n * 10) / 10
  }),
  reputationReviews: z.union([z.string(), z.number()]).nullish().transform((v, ctx) => {
    if (v === null || v === undefined || String(v).trim() === '') return null
    const n = typeof v === 'number' ? v : parseDecimal(v)
    if (n === null || !Number.isInteger(n) || n < 0) {
      ctx.addIssue({ code: 'custom', message: 'Las reseñas son un entero desde 0' })
      return z.NEVER
    }
    return n
  }),
  reputationSourceUrl: url('La fuente de la reputación'),
  reputationOrigin: z.enum(['search', 'manual']).nullish().transform((v) => v ?? null),
  notes: text,
}).superRefine((c, ctx) => {
  if ((c.reputationRating !== null || c.reputationReviews !== null) && c.reputationOrigin === null) {
    ctx.addIssue({ code: 'custom', path: ['reputationOrigin'], message: 'Indica el origen de la reputación' })
  } else if (c.reputationOrigin === 'search' && c.reputationSourceUrl === null) {
    ctx.addIssue({ code: 'custom', path: ['reputationSourceUrl'], message: 'El origen "Búsqueda" necesita el enlace de la fuente' })
  }
})

export type CompanyFormInput = z.input<typeof companyFormSchema>
export type CompanyFormData = z.output<typeof companyFormSchema>
