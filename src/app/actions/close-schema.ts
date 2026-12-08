import { z } from 'zod'

// The close dialog's fields → closeOpportunity options. Kept out of the 'use server' module,
// which may only export async functions.

/** Not sent ⇒ undefined (keep the stored value); emptied ⇒ null (clear it). */
const clearableText = z.string().trim().optional().transform((v) => (v === undefined ? undefined : v || null))

export const closeSchema = z.object({
  note: clearableText,
  companyFeedback: clearableText,
  ourHypotheses: clearableText,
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
