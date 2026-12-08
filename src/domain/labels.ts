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

export const CONTACT_KIND_LABELS = {
  recruiter: 'Reclutador',
  hiring_manager: 'Hiring manager',
  employee: 'Empleado',
  referral: 'Referido',
} as const

export const BLOCKER_RESOLVER_LABELS = { me: 'Yo', agent: 'Agente', company: 'La empresa' } as const

export const ACTIVITY_AUTHOR_LABELS = {
  me: 'Yo', agent: 'Agente', system: 'Sistema', inbox: 'Bandeja', import: 'Importación',
} as const

export const OFFER_DECISION_LABELS = {
  pending: 'Pendiente', accepted: 'Aceptada', declined: 'Declinada', negotiating: 'En negociación',
} as const

export const SALARY_TYPE_LABELS = { published: 'Publicado', estimated: 'Estimado', offer: 'Oferta' } as const

export const SALARY_PERIOD_LABELS = { hour: 'Hora', month: 'Mes', year: 'Año' } as const

export const LEAD_SOURCE_LABELS: Record<string, string> = {
  manual: 'Manual', import: 'Importación', agent: 'Agente',
}
