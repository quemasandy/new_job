import { differenceInCalendarDays, format } from 'date-fns'
import { es } from 'date-fns/locale'
import type { TaskKind } from '@/domain/pipeline'

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  qualify: 'Calificar',
  prepare: 'Preparar',
  send: 'Enviar',
  follow_up: 'Seguimiento',
  retry_send: 'Reintentar envío',
  resolve_blockers: 'Resolver bloqueos',
  screening_prep: 'Preparar screening',
  interview_prep: 'Preparar entrevista',
  offer_reply: 'Responder oferta',
  reactivate: 'Reactivar',
  other: 'Otra',
}

/** "lun 7 dic, 14:30" in the Mac's local time. */
export function formatDue(d: Date): string {
  return format(d, "EEE d MMM, HH:mm", { locale: es })
}

export function formatDay(d: Date): string {
  return format(d, "EEEE d 'de' MMMM", { locale: es })
}

/** Value for <input type="datetime-local">. */
export function toLocalInput(d: Date): string {
  return format(d, "yyyy-MM-dd'T'HH:mm")
}

export function overdueBy(d: Date, now: Date): string {
  const days = differenceInCalendarDays(now, d)
  return days <= 0 ? 'hoy' : days === 1 ? 'hace 1 día' : `hace ${days} días`
}
