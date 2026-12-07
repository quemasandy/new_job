import { subDays } from 'date-fns'
import { count, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { activities, opportunities } from '../schema'
import { createTestDb, createTestLead } from '../testing'
import { previewFacts, updateFacts, type OpportunityFacts } from './opportunities'
import { updateSettings } from './settings'

const NOW = new Date(2026, 11, 7, 10, 0)

const goodFacts = (): OpportunityFacts => ({
  postedAt: subDays(NOW, 3),
  remoteFromCountry: 'yes',
  contractModes: ['contractor'],
  verified: true,
  salaryMin: 4000,
  salaryCurrency: 'USD',
  salaryPeriod: 'month',
  salaryType: 'published',
})

describe('previewFacts', () => {
  it('shows the missing-salary blocker when the salary is removed, without writing', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, NOW)
    updateFacts(db, lead.id, goodFacts(), {}, NOW)
    const before = db.select().from(opportunities).where(eq(opportunities.id, lead.id)).get()
    const [{ n }] = db.select({ n: count() }).from(activities).all()

    const preview = previewFacts(db, lead.id, { salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null }, NOW)

    expect(preview.salaryUsdMonth).toBeNull()
    expect(preview.ruleResult.blockers.map((b) => b.description)).toContain('Falta dato: Salario USD/mes')
    expect(preview.qualification.kind).toBe('needs_validation')
    expect(db.select().from(opportunities).where(eq(opportunities.id, lead.id)).get()).toEqual(before)
    expect(db.select({ n: count() }).from(activities).get()!.n).toBe(n)
  })

  it('recomputes USD/month from the patched salary fields', () => {
    const db = createTestDb()
    updateSettings(db, { fxRates: { EUR: 1.1 } })
    const lead = createTestLead(db, {}, NOW)
    const p = previewFacts(db, lead.id, { salaryMin: 3000, salaryCurrency: 'EUR', salaryPeriod: 'month' }, NOW)
    expect(p.salaryUsdMonth).toBe(3300)
    expect(previewFacts(db, lead.id, { salaryMin: 3000, salaryCurrency: 'XYZ', salaryPeriod: 'month' }, NOW).salaryUsdMonth).toBeNull()
  })

  it('keeps the stored salary when no salary field is patched', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, NOW)
    updateFacts(db, lead.id, goodFacts(), {}, NOW)
    expect(previewFacts(db, lead.id, { verified: false }, NOW).salaryUsdMonth).toBe(4000)
  })

  it('throws for an unknown lead', () => {
    expect(() => previewFacts(createTestDb(), 999, {}, NOW)).toThrow('no existe')
  })
})
