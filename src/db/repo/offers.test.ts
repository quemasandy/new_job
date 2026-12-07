import { addDays } from 'date-fns'
import { asc, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import type { DB } from '../client'
import { activities, offers } from '../schema'
import { createTestDb, createTestLead } from '../testing'
import { upsertOffer } from './offers'
import { closeOpportunity } from './opportunities'
import { loadOpportunity, openTasksOf } from './opportunity-tasks'
import { updateSettings } from './settings'

const NOW = new Date(2026, 11, 7, 10, 0)
const LATER = addDays(NOW, 2)

const openTitles = (db: DB, id: number) => openTasksOf(db, id).map((t) => t.title).sort()
const activitiesOf = (db: DB, id: number, type: string) =>
  db.select().from(activities).where(eq(activities.opportunityId, id)).orderBy(asc(activities.id)).all()
    .filter((a) => a.type === type)

describe('upsertOffer', () => {
  it('an offer in EUR/year is normalized to USD/month and moves the lead to Oferta', () => {
    const db = createTestDb()
    updateSettings(db, { fxRates: { EUR: 1.1 } })
    const opp = createTestLead(db, { stage: 'interviewing' }, NOW)
    const deadline = addDays(NOW, 5)
    const offer = upsertOffer(db, opp.id, {
      originalAmount: 60000, currency: 'eur', period: 'year', benefits: 'Seguro médico', contractMode: 'eor', deadline,
    }, {}, NOW)
    expect(offer).toMatchObject({
      opportunityId: opp.id, salaryUsdMonth: 5500, originalAmount: 60000, currency: 'EUR', period: 'year',
      benefits: 'Seguro médico', contractMode: 'eor', deadline, notes: null, decision: 'pending', createdAt: NOW,
    })
    expect(loadOpportunity(db, opp.id)).toMatchObject({ stage: 'offer', status: 'active' })
    expect(openTitles(db, opp.id)).toEqual(['Responder la oferta'])
    expect(activitiesOf(db, opp.id, 'offer_recorded')).toEqual([expect.objectContaining({
      at: NOW, author: 'me', summary: 'Oferta registrada: 5500 USD/mes',
    })])
  })

  it('updates the one offer of the lead, keeping what is not given, without moving it again', () => {
    const db = createTestDb()
    updateSettings(db, { fxRates: { EUR: 1.1 } })
    const opp = createTestLead(db, { stage: 'interviewing' }, NOW)
    const first = upsertOffer(db, opp.id, { originalAmount: 60000, currency: 'EUR', period: 'year', benefits: 'Seguro médico' }, {}, NOW)
    const second = upsertOffer(db, opp.id, {
      originalAmount: 66000, currency: 'EUR', period: 'year', decision: 'negotiating',
    }, { author: 'agent' }, LATER)
    expect(second).toMatchObject({
      id: first.id, salaryUsdMonth: 6050, originalAmount: 66000, benefits: 'Seguro médico', decision: 'negotiating',
      createdAt: NOW, updatedAt: LATER,
    })
    expect(db.select().from(offers).all()).toHaveLength(1)
    expect(activitiesOf(db, opp.id, 'stage_change')).toHaveLength(2)
    expect(activitiesOf(db, opp.id, 'offer_recorded').at(-1)).toMatchObject({
      author: 'agent', summary: 'Oferta actualizada: 6050 USD/mes',
    })
  })

  it('without an exchange rate stores the original amount only', () => {
    const db = createTestDb()
    const opp = createTestLead(db, { stage: 'offer' }, NOW)
    const offer = upsertOffer(db, opp.id, { originalAmount: 900000, currency: 'ARS', period: 'month' }, {}, NOW)
    expect(offer).toMatchObject({ salaryUsdMonth: null, originalAmount: 900000, currency: 'ARS' })
    expect(activitiesOf(db, opp.id, 'offer_recorded')[0].summary).toBe('Oferta registrada: 900000 ARS/mes')
    expect(activitiesOf(db, opp.id, 'stage_change')).toHaveLength(1)
  })

  it('on a closed lead records the offer without reopening or moving it', () => {
    const db = createTestDb()
    const opp = createTestLead(db, { stage: 'interviewing' }, NOW)
    closeOpportunity(db, opp.id, 'declined', {}, NOW)
    const offer = upsertOffer(db, opp.id, { originalAmount: 4000, currency: 'USD', period: 'month', decision: 'declined' }, {}, LATER)
    expect(offer).toMatchObject({ salaryUsdMonth: 4000, decision: 'declined' })
    expect(loadOpportunity(db, opp.id)).toMatchObject({ stage: 'interviewing', status: 'closed' })
    expect(openTasksOf(db, opp.id)).toEqual([])
  })
})
