import { describe, expect, it } from 'vitest'
import { cvVersions } from '../schema'
import { createTestDb, createTestLead } from '../testing'
import { addContact, linkContact } from './contacts'
import { updateFacts } from './opportunities'
import { loadOpportunityPage } from './opportunity-page'
import { updateSettings } from './settings'

const NOW = new Date(2026, 11, 7, 10, 0)

describe('loadOpportunityPage', () => {
  it('is null for a missing lead', () => {
    expect(loadOpportunityPage(createTestDb(), 999, NOW)).toBeNull()
  })

  it('separates allowed CVs from all CV labels', () => {
    const db = createTestDb()
    const ok = db.insert(cvVersions).values({ label: 'B CV', status: 'allowed' }).returning().get()
    db.insert(cvVersions).values({ label: 'A prohibido', status: 'forbidden' }).run()
    const first = db.insert(cvVersions).values({ label: 'A CV', status: 'allowed' }).returning().get()
    const lead = createTestLead(db, {}, NOW)
    const page = loadOpportunityPage(db, lead.id, NOW)!
    expect(page.cvVersions).toEqual([{ id: first.id, label: 'A CV' }, { id: ok.id, label: 'B CV' }])
    expect(Object.values(page.cvLabels).sort()).toEqual(['A CV', 'A prohibido', 'B CV'])
  })

  it('lists only the company contacts not yet linked', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, NOW)
    const a = addContact(db, { companyId: lead.companyId, name: 'Ana' }, {}, NOW)
    addContact(db, { companyId: lead.companyId, name: 'Beto' }, {}, NOW)
    linkContact(db, lead.id, a.id, {}, NOW)
    const other = createTestLead(db, { companyName: 'Otra', title: 'X' }, NOW)
    addContact(db, { companyId: other.companyId, name: 'Ajena' }, {}, NOW)
    const page = loadOpportunityPage(db, lead.id, NOW)!
    expect(page.companyContacts.map((c) => c.name)).toEqual(['Beto'])
    expect(page.detail.contacts.map((c) => c.name)).toEqual(['Ana'])
  })

  it('offers USD, the configured rates and the lead currency', () => {
    const db = createTestDb()
    updateSettings(db, { fxRates: { EUR: 1.1, COP: 0.00025 } })
    const lead = createTestLead(db, {}, NOW)
    updateFacts(db, lead.id, { salaryMin: 1, salaryCurrency: 'GBP', salaryPeriod: 'month' }, {}, NOW)
    expect(loadOpportunityPage(db, lead.id, NOW)!.currencies).toEqual(['USD', 'EUR', 'COP', 'GBP'])
    expect(loadOpportunityPage(db, createTestLead(db, { title: 'Y' }, NOW).id, NOW)!.currencies).toEqual(['USD', 'EUR', 'COP'])
  })

  it('passes the stage default tasks as moveDefaults', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, NOW)
    const { moveDefaults } = loadOpportunityPage(db, lead.id, NOW)!
    expect(moveDefaults.qualified).toMatchObject({ kind: expect.any(String), dueAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/) })
    expect(moveDefaults.hired).toBeNull()
  })
})
