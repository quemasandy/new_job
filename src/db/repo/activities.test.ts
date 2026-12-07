import { asc, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import type { DB } from '../client'
import { activities, contacts } from '../schema'
import { createTestDb, createTestLead } from '../testing'
import { addNote, logActivity } from './activities'
import { findOrCreateCompany } from './companies'

const NOW = new Date(2026, 11, 7, 10, 0)

const allActivities = (db: DB) =>
  db.select().from(activities).orderBy(asc(activities.id)).all()

describe('logActivity', () => {
  it('inserts one entry stamped with now, with optional references, evidence and data', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const entry = logActivity(db, {
      opportunityId: opp.id, companyId: opp.companyId, type: 'custom', author: 'agent', summary: 'Algo pasó',
      evidence: 'https://nimbus.dev/jobs/1', data: { n: 1 },
    }, NOW)
    expect(entry).toMatchObject({
      opportunityId: opp.id, companyId: opp.companyId, contactId: null, type: 'custom', author: 'agent',
      at: NOW, summary: 'Algo pasó', evidence: 'https://nimbus.dev/jobs/1', data: { n: 1 }, createdAt: NOW,
    })
    const bare = logActivity(db, { type: 'custom', author: 'system', summary: 'Sin referencias' }, NOW)
    expect(bare).toMatchObject({ opportunityId: null, companyId: null, contactId: null, evidence: null, data: {} })
  })
})

describe('addNote', () => {
  it('adds a note to a lead, filed under its company too', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const note = addNote(db, {
      opportunityId: opp.id, summary: '  Ana dice que el rango es flexible  ', evidence: 'Llamada', author: 'me',
    }, NOW)
    expect(note).toMatchObject({
      type: 'note', opportunityId: opp.id, companyId: opp.companyId, contactId: null, author: 'me', at: NOW,
      summary: 'Ana dice que el rango es flexible', evidence: 'Llamada',
    })
  })

  it('adds a note to a contact (under its company), to a company or to nothing', () => {
    const db = createTestDb()
    const company = findOrCreateCompany(db, 'Orbital Pay')
    const ana = db.insert(contacts).values({ companyId: company.id, name: 'Ana' }).returning().get()
    expect(addNote(db, { contactId: ana.id, summary: 'Prefiere correo', author: 'me' }, NOW))
      .toMatchObject({ contactId: ana.id, companyId: company.id, opportunityId: null, evidence: null })
    expect(addNote(db, { companyId: company.id, summary: 'Contrata remoto desde LatAm', author: 'import' }, NOW))
      .toMatchObject({ companyId: company.id, opportunityId: null, contactId: null, author: 'import' })
    expect(addNote(db, { summary: 'Los lunes responden más', author: 'me' }, NOW))
      .toMatchObject({ companyId: null, opportunityId: null, contactId: null })
    expect(allActivities(db).filter((a) => a.type === 'note')).toHaveLength(3)
  })

  it('rejects an empty note and an unknown lead, writing nothing', () => {
    const db = createTestDb()
    expect(() => addNote(db, { summary: '   ', author: 'me' }, NOW)).toThrow('La nota no puede estar vacía')
    expect(() => addNote(db, { opportunityId: 999, summary: 'Hola', author: 'me' }, NOW)).toThrow()
    expect(db.select().from(activities).where(eq(activities.type, 'note')).all()).toEqual([])
  })
})
