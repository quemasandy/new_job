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
