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
