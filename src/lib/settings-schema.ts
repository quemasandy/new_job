import { z } from 'zod'
import { STAGES } from '@/domain/pipeline'
import { parseDecimal } from './rule-schema'

/** The stages that have a stall threshold and an assignee (Contratado has neither). */
export const SETTINGS_STAGES = STAGES.filter((s) => s !== 'hired')

const text = z.union([z.string(), z.number()]).transform((v) => String(v).trim())

/** Whole number from typed text (or a number) within [min, max]; the message is the Spanish error. */
function intIn(min: number, max: number, message: string) {
  return text.transform((t, ctx) => {
    const n = /^-?\d+$/.test(t) ? Number(t) : NaN
    if (!Number.isSafeInteger(n) || n < min || n > max) {
      ctx.addIssue({ code: 'custom', message })
      return z.NEVER
    }
    return n
  })
}

const optionalIntIn = (min: number, max: number, message: string) =>
  text.transform((t, ctx) => {
    if (t === '') return null
    const n = /^-?\d+$/.test(t) ? Number(t) : NaN
    if (!Number.isSafeInteger(n) || n < min || n > max) {
      ctx.addIssue({ code: 'custom', message })
      return z.NEVER
    }
    return n
  })

const CADENCE_ERROR = 'Los días van de 1 a 60, separados por comas'

export const cadenceSchema = z.object({ cadence: z.string() }).transform(({ cadence }, ctx) => {
  const parts = cadence.split(',').map((p) => p.trim()).filter(Boolean)
  if (parts.length === 0) {
    ctx.addIssue({ code: 'custom', message: 'Escribe al menos un día, por ejemplo 5, 7' })
    return z.NEVER
  }
  const days = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN))
  if (days.some((d) => !Number.isInteger(d) || d < 1 || d > 60)) {
    ctx.addIssue({ code: 'custom', message: CADENCE_ERROR })
    return z.NEVER
  }
  return { followUpCadence: [...new Set(days)].sort((a, b) => a - b) }
})

const stallDay = intIn(1, 90, 'Los días van de 1 a 90')
export const stallSchema = z.object({
  stallDays: z.object(Object.fromEntries(SETTINGS_STAGES.map((s) => [s, stallDay])) as Record<(typeof SETTINGS_STAGES)[number], typeof stallDay>),
})

export const assigneesSchema = z.object({
  stageAssignees: z.partialRecord(z.enum(SETTINGS_STAGES), z.enum(['me', 'agent'])),
})

const currency = z.string().transform((s) => s.trim().toUpperCase())
export const moneySchema = z.object({
  fxRates: z.array(z.object({ currency, rate: text })),
  hoursPerMonth: intIn(1, 744, 'Las horas por mes van de 1 a 744'),
}).transform(({ fxRates, hoursPerMonth }, ctx) => {
  const rates: Record<string, number> = {}
  for (const row of fxRates) {
    if (row.currency === '' && row.rate === '') continue
    const fail = (message: string) => { ctx.addIssue({ code: 'custom', message }); return z.NEVER }
    if (!/^[A-Z]{3}$/.test(row.currency)) return fail('La moneda son 3 letras, por ejemplo EUR')
    if (row.currency === 'USD') return fail('USD no necesita tipo de cambio')
    if (row.currency in rates) return fail(`${row.currency} está repetida`)
    const rate = parseDecimal(row.rate)
    if (rate === null || rate <= 0) return fail('El tipo de cambio debe ser mayor que 0')
    rates[row.currency] = rate
  }
  return { fxRates: rates, hoursPerMonth }
})

export const goalsSchema = z.object({
  weeklyApplicationsGoal: intIn(1, 200, 'La meta semanal va de 1 a 200'),
  baselineInterviewsPerWeek: optionalIntIn(0, 100, 'Las entrevistas por semana van de 0 a 100'),
  baselineAppliedToScreening: optionalIntIn(0, 100, 'El porcentaje va de 0 a 100'),
})

export const backupSettingsSchema = z.object({
  backupDir: z.string().transform((s) => s.trim()).refine(
    (s) => s === '' || /^(\/|[A-Za-z]:[\\/])/.test(s), 'La carpeta debe ser una ruta absoluta',
  ).transform((s) => (s === '' ? null : s)),
  backupKeep: intIn(1, 365, 'Conservar va de 1 a 365 respaldos'),
})
