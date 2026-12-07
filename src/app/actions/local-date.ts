import { z } from 'zod'

/** `YYYY-MM-DDTHH:mm`, the value of <input type="datetime-local">, in the Mac's local time. */
export const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Fecha inválida').transform((s, ctx) => {
  const [date, time] = s.split('T')
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const parsed = new Date(y, m - 1, d, h, min)
  if (Number.isNaN(parsed.getTime()) || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) {
    ctx.addIssue({ code: 'custom', message: 'Fecha inválida' })
    return z.NEVER
  }
  return parsed
})

/** `YYYY-MM-DD` (<input type="date">) as midnight local time. */
export const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida').transform((s, ctx) => {
  const [y, m, d] = s.split('-').map(Number)
  const parsed = new Date(y, m - 1, d)
  if (Number.isNaN(parsed.getTime()) || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) {
    ctx.addIssue({ code: 'custom', message: 'Fecha inválida' })
    return z.NEVER
  }
  return parsed
})

export type ActionError = { ok: false; error: string }

export function failure(e: unknown): ActionError {
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? 'Datos inválidos' }
  return { ok: false, error: e instanceof Error ? e.message : 'Algo salió mal' }
}
