import { describe, expect, it } from 'vitest'
import { factsSchema } from '../app/actions/facts-schema'
import { createTestDb, createTestLead } from '../db/testing'
import { updateFacts } from '../db/repo/opportunities'
import { factsToFormValues } from './facts-form'

const NOW = new Date(2026, 11, 7, 0, 0)

describe('factsToFormValues', () => {
  it('round-trips through the schema to the stored facts, so an unchanged save sends nothing new', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, NOW)
    const { opportunity } = updateFacts(db, lead.id, {
      postedAt: new Date(2026, 11, 1), remoteFromCountry: 'yes', contractModes: ['direct'], salaryMin: 3000,
      salaryCurrency: 'USD', salaryPeriod: 'month', salaryType: 'published', requiredSkills: ['Node', 'SQL'],
      verified: true, priority: 'high',
    }, {}, NOW)
    const sent = factsSchema.parse(factsToFormValues(opportunity))
    expect(sent).toMatchObject({
      postedAt: opportunity.postedAt, remoteFromCountry: 'yes', contractModes: ['direct'], salaryMin: 3000,
      salaryMax: null, salaryCurrency: 'USD', requiredSkills: ['Node', 'SQL'], verified: true, priority: 'high',
      description: null, verifiedUrl: null,
    })
  })

  it('reflects a priority lowered by the rules, so the next save does not revert it', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, NOW)
    const { opportunity } = updateFacts(db, lead.id, { priority: 'medium' }, {}, NOW)
    expect(factsToFormValues({ ...opportunity, priority: 'low' }).priority).toBe('low')
  })
})
