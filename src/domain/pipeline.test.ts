import { describe, expect, it } from 'vitest'
import { addDays } from 'date-fns'
import {
  ASSIGNEE_LABELS,
  CHANNEL_LABELS,
  CLOSE_REASON_LABELS,
  DEFAULT_FOLLOW_UP_CADENCE,
  KIND_LABELS,
  PRIORITY_LABELS,
  STAGES,
  STAGE_LABELS,
  SUBSTATES,
  SUBSTATE_LABELS,
  defaultTaskFor,
  followUpTask,
  maxStageReached,
  stageIndex,
} from './pipeline'

const now = new Date(2026, 11, 7, 10, 0)

describe('vocabulary', () => {
  it('has the 8 stages in order with exact labels', () => {
    expect(STAGES).toEqual([
      'discovered', 'qualified', 'preparing', 'applied',
      'screening', 'interviewing', 'offer', 'hired',
    ])
    expect(STAGES.map((s) => STAGE_LABELS[s])).toEqual([
      'Descubierta', 'Calificada', 'Preparación', 'Postulada',
      'Screening', 'Entrevistas', 'Oferta', 'Contratado',
    ])
    expect(stageIndex('applied')).toBe(3)
  })

  it('has exact substate labels', () => {
    expect(SUBSTATES.applied).toEqual(['sent', 'ack_generic', 'ack_role'])
    expect(SUBSTATE_LABELS.sent).toBe('Enviada')
    expect(SUBSTATE_LABELS.ack_generic).toBe('Acuse genérico')
    expect(SUBSTATE_LABELS.ack_role).toBe('Acuse con cargo')
    expect(SUBSTATE_LABELS.interviews).toBe('Entrevistas')
    expect(SUBSTATE_LABELS.technical_test).toBe('Prueba técnica')
    expect(SUBSTATE_LABELS.final_evaluation).toBe('Evaluación final')
    expect(SUBSTATE_LABELS.signed).toBe('Contrato firmado')
    expect(SUBSTATE_LABELS.onboarding).toBe('Onboarding')
  })

  it('has exact labels for the other vocabularies', () => {
    expect(CLOSE_REASON_LABELS).toEqual({
      discarded: 'Descartada', rejected: 'Rechazada', no_response: 'Sin respuesta',
      paused: 'Pausada', expired: 'Expirada', declined: 'Declinada',
    })
    expect(CHANNEL_LABELS).toEqual({
      ats: 'Portal/ATS', direct_message: 'Mensaje directo', referral: 'Referido', recruiter: 'Reclutador',
    })
    expect(PRIORITY_LABELS).toEqual({
      exception: 'Excepción', high: 'Alta', medium: 'Media', low: 'Baja',
    })
    expect(KIND_LABELS).toEqual({
      job: 'Empleo', project: 'Proyecto', expert_network: 'Expert network', hourly: 'Pago por hora',
    })
    expect(ASSIGNEE_LABELS).toEqual({ me: 'Yo', agent: 'Agente' })
  })
})

describe('defaultTaskFor', () => {
  it.each([
    ['discovered', 'Calificar', 'qualify', 0],
    ['qualified', 'Preparar candidatura', 'prepare', 0],
    ['preparing', 'Revisar y enviar postulación', 'send', 0],
    ['applied', 'Hacer seguimiento #1', 'follow_up', 5],
    ['screening', 'Preparar screening', 'screening_prep', 1],
    ['interviewing', 'Preparar entrevista', 'interview_prep', 1],
    ['offer', 'Responder la oferta', 'offer_reply', 3],
  ] as const)('%s -> %s', (stage, title, kind, days) => {
    const task = defaultTaskFor(stage, now)
    expect(task).toEqual({ title, kind, assignee: 'me', dueAt: addDays(now, days) })
  })

  it('returns exactly now for same-day tasks', () => {
    expect(defaultTaskFor('discovered', now)!.dueAt.getTime()).toBe(now.getTime())
  })

  it('returns null for hired', () => {
    expect(defaultTaskFor('hired', now)).toBeNull()
  })

  it('honours assignee overrides and cadence', () => {
    expect(defaultTaskFor('discovered', now, { assignees: { discovered: 'agent' } })!.assignee).toBe('agent')
    expect(defaultTaskFor('qualified', now, { assignees: { discovered: 'agent' } })!.assignee).toBe('me')
    expect(defaultTaskFor('applied', now, { cadence: [3] })!.dueAt).toEqual(addDays(now, 3))
  })
})

describe('followUpTask', () => {
  it('uses the default cadence', () => {
    expect(DEFAULT_FOLLOW_UP_CADENCE).toEqual([5, 7])
    expect(followUpTask(0, now)).toEqual({
      title: 'Hacer seguimiento #1', kind: 'follow_up', assignee: 'me', dueAt: addDays(now, 5),
    })
    expect(followUpTask(1, now)).toEqual({
      title: 'Hacer seguimiento #2', kind: 'follow_up', assignee: 'me', dueAt: addDays(now, 7),
    })
  })

  it('falls back to closing/retrying when exhausted', () => {
    expect(followUpTask(2, now)).toEqual({
      title: 'Sin respuesta: cerrar o reintentar', kind: 'retry_send', assignee: 'me', dueAt: addDays(now, 7),
    })
  })

  it('supports a custom cadence and assignee', () => {
    expect(followUpTask(0, now, [3], 'agent')).toMatchObject({ assignee: 'agent', dueAt: addDays(now, 3) })
    expect(followUpTask(1, now, [3]).title).toBe('Sin respuesta: cerrar o reintentar')
  })
})

describe('maxStageReached', () => {
  it('returns the furthest stage', () => {
    expect(maxStageReached(['discovered', 'applied', 'qualified'])).toBe('applied')
    expect(maxStageReached(['offer'])).toBe('offer')
  })
  it('defaults to discovered when empty', () => {
    expect(maxStageReached([])).toBe('discovered')
  })
})
