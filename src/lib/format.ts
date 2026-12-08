import { differenceInCalendarDays, format } from 'date-fns'
import { es } from 'date-fns/locale'

const USD = new Intl.NumberFormat('es', { useGrouping: 'always', maximumFractionDigits: 0 })

/** "USD 3.500/mes" */
export function formatUsdMonth(n: number): string {
  return `USD ${USD.format(n)}/mes`
}

/** "lun 7 dic, 14:30" in the Mac's local time. */
export function formatDue(d: Date): string {
  return format(d, 'EEE d MMM, HH:mm', { locale: es })
}

/** "lunes 7 de diciembre" */
export function formatDay(d: Date): string {
  return format(d, "EEEE d 'de' MMMM", { locale: es })
}

/** "7 dic 2026" */
export function formatDate(d: Date): string {
  return format(d, 'd MMM yyyy', { locale: es })
}

/** Value for <input type="datetime-local">. */
export function toLocalInput(d: Date): string {
  return format(d, "yyyy-MM-dd'T'HH:mm")
}

export function overdueBy(d: Date, now: Date): string {
  const days = differenceInCalendarDays(now, d)
  return days <= 0 ? 'hoy' : days === 1 ? 'hace 1 día' : `hace ${days} días`
}

/** "7 dic 2026, 14:30" */
export function formatDateTime(d: Date): string {
  return format(d, 'd MMM yyyy, HH:mm', { locale: es })
}

/** Value for <input type="date">. */
export function toDateInput(d: Date): string {
  return format(d, 'yyyy-MM-dd')
}

const WEEKDAYS_ES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const

/** Three-letter Spanish weekday for JS `getDay()` numbering (0 = domingo). */
export const weekdayShort = (day: number): string => WEEKDAYS_ES[day] ?? ''

/** "mié y sáb · 10:00" (days by JS getDay(), 0 = domingo); no days ⇒ "Sin días". */
export function formatSchedule(schedule: { days: number[]; time: string }): string {
  const names = WEEKDAY_ORDER.filter((d) => schedule.days.includes(d)).map(weekdayShort)
  if (names.length === 0) return 'Sin días'
  const days = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`
  return `${days} · ${schedule.time}`
}

/** "4,2 ★ (310)" — the rating with a decimal comma, reviews when known. */
export function formatReputation(rating: number, reviews: number | null): string {
  const r = new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(rating)
  return reviews === null ? `${r} ★` : `${r} ★ (${reviews})`
}

/** Outcome of a re-evaluation; no lead is closed by it. */
export function formatReevaluation({ changed, wouldDiscard }: { changed: number; wouldDiscard: number }): string {
  return `Reevaluadas: ${changed} con cambios · ${wouldDiscard} quedarían descartadas (tienen un bloqueo para que confirmes)`
}

const decimal = (digits: number) =>
  new Intl.NumberFormat('es', { minimumFractionDigits: digits, maximumFractionDigits: digits })

/** "20,0 %" for a 0–1 rate; no base (null) ⇒ "—". */
export function formatPercent(rate: number | null, digits = 1): string {
  if (rate === null || !Number.isFinite(rate)) return '—'
  return `${decimal(digits).format(rate * 100)} %`
}

/** "30,00" — a plain number with a decimal comma; not finite ⇒ "—". */
export function formatDecimal(n: number, digits = 2): string {
  return Number.isFinite(n) ? decimal(digits).format(n) : '—'
}

/** Difference between two rates in percentage points: "+12,5 pp", "−5,0 pp", "0,0 pp". */
export function formatPoints(diff: number | null): string {
  if (diff === null || !Number.isFinite(diff)) return '—'
  const pts = Math.round(diff * 1000) / 10
  if (pts === 0) return '0,0 pp'
  return `${pts > 0 ? '+' : '−'}${decimal(1).format(Math.abs(pts))} pp`
}
