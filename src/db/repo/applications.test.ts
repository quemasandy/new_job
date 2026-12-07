import { addDays, subDays } from 'date-fns'
import { asc, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import type { DB } from '../client'
import { activities, applications, contacts, cvVersions, opportunityContacts } from '../schema'
import { createTestDb, createTestLead } from '../testing'
import { markResponse, recordApplication, recordFollowUp, setAck } from './applications'
import { addContact } from './contacts'
import { closeOpportunity, moveStage } from './opportunities'
import { loadOpportunity, openTasksOf } from './opportunity-tasks'
import { updateSettings } from './settings'

const NOW = new Date(2026, 11, 7, 10, 0)
const LATER = addDays(NOW, 2)

const openTitles = (db: DB, id: number) => openTasksOf(db, id).map((t) => t.title).sort()
const activitiesOf = (db: DB, id: number, type: string) =>
  db.select().from(activities).where(eq(activities.opportunityId, id)).orderBy(asc(activities.id)).all()
    .filter((a) => a.type === type)
const applicationById = (db: DB, id: number) => db.select().from(applications).where(eq(applications.id, id)).get()!
const addCv = (db: DB, label: string, status: 'allowed' | 'forbidden') =>
  db.insert(cvVersions).values({ label, status }).returning().get()

/** A lead in Preparación with its application sent at `sentAt`. */
function appliedLead(db: DB, title = 'Backend Engineer', sentAt = NOW) {
  const opp = createTestLead(db, { title, stage: 'preparing' }, NOW)
  const app = recordApplication(db, opp.id, { channel: 'ats', sentAt }, {}, sentAt)
  return { opp, app }
}

describe('recordApplication', () => {
  it('moves a lead before Postulada to Postulada (Enviada) with the first follow-up counted from sentAt', () => {
    const db = createTestDb()
    updateSettings(db, { followUpCadence: [3, 6], stageAssignees: { applied: 'agent' } })
    const cv = addCv(db, 'CV IA aplicada', 'allowed')
    const opp = createTestLead(db, { stage: 'preparing' }, NOW)
    const sentAt = subDays(NOW, 1)
    const app = recordApplication(db, opp.id, {
      channel: 'direct_message', sentAt, cvVersionId: cv.id, note: 'Mensaje a Ana',
    }, { author: 'agent' }, NOW)

    expect(app).toMatchObject({
      opportunityId: opp.id, channel: 'direct_message', sentAt, cvVersionId: cv.id, contactId: null, substate: 'sent',
      note: 'Mensaje a Ana', ackAt: null, respondedAt: null, createdAt: NOW,
    })
    expect(loadOpportunity(db, opp.id)).toMatchObject({ stage: 'applied', substate: 'sent', stageChangedAt: NOW })
    expect(openTasksOf(db, opp.id)).toEqual([expect.objectContaining({
      title: 'Hacer seguimiento #1', kind: 'follow_up', assignee: 'agent', dueAt: addDays(sentAt, 3),
    })])
    expect(activitiesOf(db, opp.id, 'stage_change').at(-1)).toMatchObject({ data: { from: 'preparing', to: 'applied' }, author: 'agent' })
    expect(activitiesOf(db, opp.id, 'application_recorded')).toEqual([expect.objectContaining({
      author: 'agent', at: NOW, summary: 'Postulación enviada por Mensaje directo con el CV «CV IA aplicada»',
      data: expect.objectContaining({ applicationId: app.id, channel: 'direct_message' }),
    })])
  })

  it('on a lead already in Screening only records the application', () => {
    const db = createTestDb()
    const opp = createTestLead(db, { stage: 'screening' }, NOW)
    const app = recordApplication(db, opp.id, { channel: 'recruiter', sentAt: NOW }, {}, LATER)
    expect(app.substate).toBe('sent')
    expect(loadOpportunity(db, opp.id)).toMatchObject({ stage: 'screening', substate: null, stageChangedAt: NOW })
    expect(openTitles(db, opp.id)).toEqual(['Preparar screening'])
    expect(activitiesOf(db, opp.id, 'stage_change')).toHaveLength(1) // the creation
    expect(activitiesOf(db, opp.id, 'application_recorded')[0].summary).toBe('Postulación enviada por Reclutador')
  })

  it('rejects a forbidden CV version and a lead that is not active, writing nothing', () => {
    const db = createTestDb()
    const forbidden = addCv(db, 'CV inflado', 'forbidden')
    const opp = createTestLead(db, { stage: 'preparing' }, NOW)
    expect(() => recordApplication(db, opp.id, { channel: 'ats', sentAt: NOW, cvVersionId: forbidden.id }, {}, NOW))
      .toThrow('Esa versión de CV está marcada como prohibida')
    expect(db.select().from(applications).all()).toEqual([])
    expect(loadOpportunity(db, opp.id).stage).toBe('preparing')

    closeOpportunity(db, opp.id, 'paused', {}, NOW)
    expect(() => recordApplication(db, opp.id, { channel: 'ats', sentAt: NOW }, {}, NOW))
      .toThrow('Solo se registran postulaciones de oportunidades activas')
    expect(db.select().from(applications).all()).toEqual([])
  })

  it('with a contact, links it once and moves its last contact date forward only', () => {
    const db = createTestDb()
    const opp = createTestLead(db, { stage: 'preparing' }, NOW)
    const ana = addContact(db, { companyId: opp.companyId, name: 'Ana', kind: 'referral' }, {}, NOW)
    const app = recordApplication(db, opp.id, { channel: 'referral', sentAt: NOW, contactId: ana.id }, {}, NOW)
    expect(app.contactId).toBe(ana.id)
    recordApplication(db, opp.id, { channel: 'referral', sentAt: LATER, contactId: ana.id }, {}, LATER)
    recordApplication(db, opp.id, { channel: 'referral', sentAt: subDays(NOW, 5), contactId: ana.id }, {}, LATER)
    expect(db.select().from(opportunityContacts).all()).toEqual([
      expect.objectContaining({ opportunityId: opp.id, contactId: ana.id }),
    ])
    expect(db.select().from(contacts).where(eq(contacts.id, ana.id)).get()!.lastContactAt).toEqual(LATER)
    expect(activitiesOf(db, opp.id, 'application_recorded')[0]).toMatchObject({ contactId: ana.id })
  })
})

describe('recordFollowUp', () => {
  it('two follow-ups ⇒ "Sin respuesta: cerrar o reintentar"', () => {
    const db = createTestDb()
    const { opp } = appliedLead(db)
    expect(openTitles(db, opp.id)).toEqual(['Hacer seguimiento #1'])
    const [first] = openTasksOf(db, opp.id)

    const second = recordFollowUp(db, opp.id, {}, LATER)
    expect(second).toMatchObject({ title: 'Hacer seguimiento #2', kind: 'follow_up', assignee: 'me', dueAt: addDays(LATER, 7) })
    expect(openTasksOf(db, opp.id).map((t) => t.id)).toEqual([second.id])
    expect(db.select().from(applications).all()).toHaveLength(1)
    expect(openTasksOf(db, opp.id).find((t) => t.id === first.id)).toBeUndefined()
    expect(activitiesOf(db, opp.id, 'follow_up')).toEqual([expect.objectContaining({
      at: LATER, summary: 'Seguimiento #1 hecho', data: { number: 1 },
    })])

    const third = addDays(LATER, 7)
    expect(recordFollowUp(db, opp.id, { author: 'agent' }, third)).toMatchObject({
      title: 'Sin respuesta: cerrar o reintentar', kind: 'follow_up', dueAt: addDays(third, 7),
    })
    expect(openTitles(db, opp.id)).toEqual(['Sin respuesta: cerrar o reintentar'])
    expect(activitiesOf(db, opp.id, 'follow_up').at(-1)).toMatchObject({ summary: 'Seguimiento #2 hecho', author: 'agent' })
  })

  it('counts only the follow-ups since the latest application', () => {
    const db = createTestDb()
    const { opp } = appliedLead(db)
    recordFollowUp(db, opp.id, {}, addDays(NOW, 5))
    recordFollowUp(db, opp.id, {}, addDays(NOW, 12))
    const resent = addDays(NOW, 20)
    recordApplication(db, opp.id, { channel: 'direct_message', sentAt: resent }, {}, resent)
    expect(openTitles(db, opp.id)).toEqual(['Sin respuesta: cerrar o reintentar']) // only recorded
    expect(recordFollowUp(db, opp.id, {}, addDays(resent, 5)).title).toBe('Hacer seguimiento #2')
  })

  it('without any application counts every follow-up of the lead; rejects a lead that is not active', () => {
    const db = createTestDb()
    const opp = createTestLead(db, { stage: 'applied' }, NOW)
    expect(recordFollowUp(db, opp.id, {}, LATER).title).toBe('Hacer seguimiento #2')
    expect(recordFollowUp(db, opp.id, {}, LATER).title).toBe('Sin respuesta: cerrar o reintentar')
    closeOpportunity(db, opp.id, 'no_response', {}, LATER)
    expect(() => recordFollowUp(db, opp.id, {}, LATER)).toThrow('Solo se hace seguimiento de oportunidades activas')
  })
})

describe('setAck', () => {
  it('a generic ack vs one naming the role: application and lead substate, with evidence', () => {
    const db = createTestDb()
    const { opp: a, app: appA } = appliedLead(db, 'A')
    const { opp: b, app: appB } = appliedLead(db, 'B')

    const generic = setAck(db, appA.id, { type: 'generic', evidence: 'Correo automático: "Recibimos tu postulación"', at: NOW }, {}, LATER)
    expect(generic).toMatchObject({
      substate: 'ack_generic', ackEvidence: 'Correo automático: "Recibimos tu postulación"', ackAt: NOW,
    })
    expect(loadOpportunity(db, a.id)).toMatchObject({ stage: 'applied', substate: 'ack_generic' })

    const role = setAck(db, appB.id, { type: 'role', evidence: 'Ana: "revisando tu perfil para Backend Engineer"', at: LATER }, { author: 'inbox' }, LATER)
    expect(role).toMatchObject({ substate: 'ack_role', ackAt: LATER })
    expect(loadOpportunity(db, b.id)).toMatchObject({ stage: 'applied', substate: 'ack_role' })
    expect(activitiesOf(db, b.id, 'substate_change')).toEqual([expect.objectContaining({
      evidence: 'Ana: "revisando tu perfil para Backend Engineer"', author: 'inbox', data: { from: 'sent', to: 'ack_role' },
    })])
    expect(activitiesOf(db, b.id, 'ack_recorded')).toEqual([expect.objectContaining({
      summary: 'Acuse con cargo recibido', evidence: 'Ana: "revisando tu perfil para Backend Engineer"', at: LATER,
    })])
    expect(activitiesOf(db, a.id, 'ack_recorded')[0].summary).toBe('Acuse genérico recibido')
    expect(openTitles(db, a.id)).toEqual(['Hacer seguimiento #1'])
    expect(openTitles(db, b.id)).toEqual(['Hacer seguimiento #1'])
  })

  it('an ack without evidence throws, writing nothing', () => {
    const db = createTestDb()
    const { opp, app } = appliedLead(db)
    expect(() => setAck(db, app.id, { type: 'role', evidence: '  ', at: NOW }, {}, NOW))
      .toThrow('El acuse necesita evidencia')
    expect(applicationById(db, app.id)).toMatchObject({ substate: 'sent', ackEvidence: null })
    expect(loadOpportunity(db, opp.id).substate).toBe('sent')
  })

  it('on a lead past Postulada only updates the application', () => {
    const db = createTestDb()
    const { opp, app } = appliedLead(db)
    moveStage(db, opp.id, 'screening', {}, NOW)
    setAck(db, app.id, { type: 'role', evidence: 'Correo de Ana', at: LATER }, {}, LATER)
    expect(applicationById(db, app.id).substate).toBe('ack_role')
    expect(loadOpportunity(db, opp.id)).toMatchObject({ stage: 'screening', substate: null })
    expect(activitiesOf(db, opp.id, 'substate_change')).toEqual([])
    expect(activitiesOf(db, opp.id, 'ack_recorded')).toHaveLength(1)
  })
})

describe('markResponse', () => {
  it('stores when the company answered and logs it, without moving the stage', () => {
    const db = createTestDb()
    const { opp, app } = appliedLead(db)
    expect(markResponse(db, app.id, LATER, {}, LATER)).toMatchObject({ respondedAt: LATER })
    expect(loadOpportunity(db, opp.id)).toMatchObject({ stage: 'applied', substate: 'sent' })
    expect(openTitles(db, opp.id)).toEqual(['Hacer seguimiento #1'])
    expect(activitiesOf(db, opp.id, 'response_received')).toEqual([expect.objectContaining({
      at: LATER, summary: 'La empresa respondió', data: expect.objectContaining({ applicationId: app.id }),
    })])
  })
})
