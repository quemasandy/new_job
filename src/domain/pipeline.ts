import { addDays } from 'date-fns'

export const STAGES = [
  'discovered', 'qualified', 'preparing', 'applied',
  'screening', 'interviewing', 'offer', 'hired',
] as const
export type Stage = (typeof STAGES)[number]

export const STAGE_LABELS: Record<Stage, string> = {
  discovered: 'Descubierta',
  qualified: 'Calificada',
  preparing: 'Preparación',
  applied: 'Postulada',
  screening: 'Screening',
  interviewing: 'Entrevistas',
  offer: 'Oferta',
  hired: 'Contratado',
}

export function stageIndex(stage: Stage): number {
  return STAGES.indexOf(stage)
}

export const SUBSTATES = {
  applied: ['sent', 'ack_generic', 'ack_role'],
  interviewing: ['interviews', 'technical_test', 'final_evaluation'],
  hired: ['signed', 'onboarding'],
} as const
export type Substate = (typeof SUBSTATES)[keyof typeof SUBSTATES][number]

export const SUBSTATE_LABELS: Record<Substate, string> = {
  sent: 'Enviada',
  ack_generic: 'Acuse genérico',
  ack_role: 'Acuse con cargo',
  interviews: 'Entrevistas',
  technical_test: 'Prueba técnica',
  final_evaluation: 'Evaluación final',
  signed: 'Contrato firmado',
  onboarding: 'Onboarding',
}

export const CLOSE_REASONS = [
  'discarded', 'rejected', 'no_response', 'paused', 'expired', 'declined',
] as const
export type CloseReason = (typeof CLOSE_REASONS)[number]

export const CLOSE_REASON_LABELS: Record<CloseReason, string> = {
  discarded: 'Descartada',
  rejected: 'Rechazada',
  no_response: 'Sin respuesta',
  paused: 'Pausada',
  expired: 'Expirada',
  declined: 'Declinada',
}

export type OpportunityStatus = 'active' | 'won' | 'closed'

export const CHANNELS = ['ats', 'direct_message', 'referral', 'recruiter'] as const
export type Channel = (typeof CHANNELS)[number]
export const CHANNEL_LABELS: Record<Channel, string> = {
  ats: 'Portal/ATS',
  direct_message: 'Mensaje directo',
  referral: 'Referido',
  recruiter: 'Reclutador',
}

export const PRIORITIES = ['exception', 'high', 'medium', 'low'] as const
export type Priority = (typeof PRIORITIES)[number]
export const PRIORITY_LABELS: Record<Priority, string> = {
  exception: 'Excepción',
  high: 'Alta',
  medium: 'Media',
  low: 'Baja',
}

export const OPPORTUNITY_KINDS = ['job', 'project', 'expert_network', 'hourly'] as const
export type OpportunityKind = (typeof OPPORTUNITY_KINDS)[number]
export const KIND_LABELS: Record<OpportunityKind, string> = {
  job: 'Empleo',
  project: 'Proyecto',
  expert_network: 'Expert network',
  hourly: 'Pago por hora',
}

export const ASSIGNEES = ['me', 'agent'] as const
export type Assignee = (typeof ASSIGNEES)[number]
export const ASSIGNEE_LABELS: Record<Assignee, string> = {
  me: 'Yo',
  agent: 'Agente',
}

export const TASK_KINDS = [
  'qualify', 'prepare', 'send', 'follow_up', 'retry_send', 'resolve_blockers',
  'screening_prep', 'interview_prep', 'offer_reply', 'reactivate', 'other',
] as const
export type TaskKind = (typeof TASK_KINDS)[number]

export type TaskDraft = {
  title: string
  kind: TaskKind
  assignee: Assignee
  dueAt: Date
}

/** Days until each follow-up after applying (1st, 2nd, ...). */
export const DEFAULT_FOLLOW_UP_CADENCE = [5, 7]

const EXHAUSTED_FOLLOW_UP_DAYS = 7

export function followUpTask(
  done: number,
  now: Date,
  cadence: number[] = DEFAULT_FOLLOW_UP_CADENCE,
  assignee: Assignee = 'me',
): TaskDraft {
  if (done < cadence.length) {
    return {
      title: `Hacer seguimiento #${done + 1}`,
      kind: 'follow_up',
      assignee,
      dueAt: addDays(now, cadence[done]),
    }
  }
  return {
    title: 'Sin respuesta: cerrar o reintentar',
    kind: 'retry_send',
    assignee,
    dueAt: addDays(now, EXHAUSTED_FOLLOW_UP_DAYS),
  }
}

const STAGE_TASKS: Record<Exclude<Stage, 'applied' | 'hired'>, { title: string; kind: TaskKind; days: number }> = {
  discovered: { title: 'Calificar', kind: 'qualify', days: 0 },
  qualified: { title: 'Preparar candidatura', kind: 'prepare', days: 0 },
  preparing: { title: 'Revisar y enviar postulación', kind: 'send', days: 0 },
  screening: { title: 'Preparar screening', kind: 'screening_prep', days: 1 },
  interviewing: { title: 'Preparar entrevista', kind: 'interview_prep', days: 1 },
  offer: { title: 'Responder la oferta', kind: 'offer_reply', days: 3 },
}

export function defaultTaskFor(
  stage: Stage,
  now: Date,
  opts: { cadence?: number[]; assignees?: Partial<Record<Stage, Assignee>> } = {},
): TaskDraft | null {
  if (stage === 'hired') return null
  const assignee = opts.assignees?.[stage] ?? 'me'
  if (stage === 'applied') return followUpTask(0, now, opts.cadence, assignee)
  const { title, kind, days } = STAGE_TASKS[stage]
  return { title, kind, assignee, dueAt: addDays(now, days) }
}

export function maxStageReached(stages: Stage[]): Stage {
  return stages.reduce<Stage>(
    (max, s) => (stageIndex(s) > stageIndex(max) ? s : max),
    'discovered',
  )
}
