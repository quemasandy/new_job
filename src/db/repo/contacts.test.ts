import { addDays, subDays } from 'date-fns'
import { asc, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import type { DB } from '../client'
import { activities, contacts, opportunityContacts } from '../schema'
import { createTestDb, createTestLead } from '../testing'
import { recordApplication } from './applications'
import { findOrCreateCompany } from './companies'
import { addContact, linkContact, listContacts } from './contacts'
import { closeOpportunity, moveStage } from './opportunities'
import { addTask } from './tasks'

const NOW = new Date(2026, 11, 7, 10, 0)
const LATER = addDays(NOW, 2)

const activitiesOf = (db: DB, type: string) =>
  db.select().from(activities).where(eq(activities.type, type)).orderBy(asc(activities.id)).all()

describe('addContact', () => {
  it('stores a contact of a company and logs it under the company and the contact', () => {
    const db = createTestDb()
    const company = findOrCreateCompany(db, 'Orbital Pay')
    const ana = addContact(db, {
      companyId: company.id, name: ' Ana Torres ', role: 'Tech Recruiter', kind: 'recruiter',
      sourceUrl: 'https://orbital.example/team', email: 'ana@orbital.example', emailSourceUrl: 'https://orbital.example/careers',
      notes: 'Responde rápido',
    }, { author: 'agent' }, NOW)
    expect(ana).toMatchObject({
      companyId: company.id, name: 'Ana Torres', role: 'Tech Recruiter', kind: 'recruiter', email: 'ana@orbital.example',
      emailSourceUrl: 'https://orbital.example/careers', lastContactAt: null, createdAt: NOW,
    })
    expect(activitiesOf(db, 'contact_added')).toEqual([expect.objectContaining({
      companyId: company.id, contactId: ana.id, opportunityId: null, author: 'agent', summary: 'Contacto agregado: Ana Torres',
    })])
  })

  it('an email without the page where it was published is rejected, writing nothing', () => {
    const db = createTestDb()
    const company = findOrCreateCompany(db, 'Orbital Pay')
    expect(() => addContact(db, { companyId: company.id, name: 'Ana', email: 'ana@orbital.example' }, {}, NOW))
      .toThrow('Solo se guardan correos publicados: agrega la fuente')
    expect(() => addContact(db, { companyId: company.id, name: 'Ana', email: 'ana@orbital.example', emailSourceUrl: '  ' }, {}, NOW))
      .toThrow('Solo se guardan correos publicados: agrega la fuente')
    expect(db.select().from(contacts).all()).toEqual([])
    expect(activitiesOf(db, 'contact_added')).toEqual([])
    expect(addContact(db, { companyId: company.id, name: 'Bea' }, {}, NOW)).toMatchObject({ email: null, kind: 'recruiter' })
  })

  it('requires an existing company and a name', () => {
    const db = createTestDb()
    expect(() => addContact(db, { companyId: 999, name: 'Ana' }, {}, NOW)).toThrow('La empresa 999 no existe')
    const company = findOrCreateCompany(db, 'Orbital Pay')
    expect(() => addContact(db, { companyId: company.id, name: ' ' }, {}, NOW)).toThrow('El contacto necesita un nombre')
  })
})

describe('linkContact', () => {
  it('links a contact to a lead once, logging only the first time', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const ana = addContact(db, { companyId: opp.companyId, name: 'Ana' }, {}, NOW)
    const link = linkContact(db, opp.id, ana.id, {}, NOW)
    expect(link).toMatchObject({ opportunityId: opp.id, contactId: ana.id })
    expect(linkContact(db, opp.id, ana.id, {}, LATER).id).toBe(link.id)
    expect(db.select().from(opportunityContacts).all()).toHaveLength(1)
    expect(activitiesOf(db, 'contact_linked')).toEqual([expect.objectContaining({
      opportunityId: opp.id, companyId: opp.companyId, contactId: ana.id, summary: 'Contacto vinculado: Ana',
    })])
  })
})

describe('listContacts', () => {
  it('lists contacts by name with company, linked leads, last contact and the next task of active leads', () => {
    const db = createTestDb()
    const l1 = createTestLead(db, { title: 'L1', stage: 'preparing' }, NOW)
    const l2 = createTestLead(db, { title: 'L2' }, NOW)
    const won = createTestLead(db, { title: 'Ganada', stage: 'offer' }, NOW)
    const closed = createTestLead(db, { title: 'Cerrada' }, NOW)
    const orbital = findOrCreateCompany(db, 'Orbital Pay')
    const bea = addContact(db, { companyId: l1.companyId, name: 'Bea' }, {}, NOW)
    const ana = addContact(db, { companyId: l1.companyId, name: 'ana' }, {}, NOW)
    const carlos = addContact(db, { companyId: orbital.id, name: 'Carlos' }, {}, NOW)

    // Ana: the won lead's open task is the earliest, but only active leads count.
    addTask(db, { opportunityId: won.id, title: 'Enviar contrato', kind: 'other', assignee: 'me', dueAt: subDays(NOW, 9) }, {}, NOW)
    moveStage(db, won.id, 'hired', {}, NOW)
    addTask(db, { opportunityId: l2.id, title: 'Escribir a Ana', kind: 'other', assignee: 'agent', dueAt: subDays(NOW, 1) }, {}, NOW)
    for (const id of [l1.id, l2.id, won.id, closed.id]) linkContact(db, id, ana.id, {}, NOW)
    closeOpportunity(db, closed.id, 'rejected', {}, NOW)
    recordApplication(db, l1.id, { channel: 'referral', sentAt: LATER, contactId: bea.id }, {}, LATER)

    const list = listContacts(db)
    expect(list.map((c) => c.name)).toEqual(['ana', 'Bea', 'Carlos'])
    const [a, b, c] = list
    expect(a).toMatchObject({
      id: ana.id, companyName: 'Nimbus Labs', opportunities: 4, lastContactAt: null,
      nextTask: { title: 'Escribir a Ana', dueAt: subDays(NOW, 1), assignee: 'agent' },
    })
    expect(b).toMatchObject({
      id: bea.id, opportunities: 1, lastContactAt: LATER,
      nextTask: { title: 'Hacer seguimiento #1', dueAt: addDays(LATER, 5), assignee: 'me' },
    })
    expect(c).toMatchObject({ id: carlos.id, companyName: 'Orbital Pay', opportunities: 0, nextTask: null })
  })
})
