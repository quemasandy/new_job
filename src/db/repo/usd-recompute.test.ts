import { describe, expect, it } from 'vitest'
import { and, eq, isNull } from 'drizzle-orm'
import { blockers, opportunities, tasks } from '../schema'
import { createTestDb, createTestLead, noSalaryFacts } from '../testing'
import { recordApplication } from './applications'
import { closeOpportunity, moveStage, recomputeUsdAmounts, updateFacts } from './opportunities'
import { upsertOffer } from './offers'
import { updateSettings } from './settings'

const openBlockers = (db: ReturnType<typeof createTestDb>, id: number) =>
  db.select().from(blockers).where(and(eq(blockers.opportunityId, id), isNull(blockers.resolvedAt))).all()

describe('recomputeUsdAmounts', () => {
  it('gives a EUR lead its USD amount once the rate exists, and drops the "Falta dato" blocker', () => {
    const db = createTestDb()
    const lead = createTestLead(db)
    updateFacts(db, lead.id, { ...noSalaryFacts(), salaryMin: 4000, salaryCurrency: 'EUR', salaryPeriod: 'month', salaryType: 'published' })
    expect(db.select().from(opportunities).where(eq(opportunities.id, lead.id)).get()!.salaryUsdMonth).toBeNull()
    expect(openBlockers(db, lead.id).some((b) => b.description === 'Falta dato: Salario USD/mes')).toBe(true)

    updateSettings(db, { fxRates: { EUR: 1.1 } })
    expect(recomputeUsdAmounts(db)).toEqual({ updated: 1, wouldDiscard: 0 })
    const after = db.select().from(opportunities).where(eq(opportunities.id, lead.id)).get()!
    expect(after.salaryUsdMonth).toBe(4400)
    expect(openBlockers(db, lead.id).some((b) => b.description === 'Falta dato: Salario USD/mes')).toBe(false)
    expect(recomputeUsdAmounts(db)).toEqual({ updated: 0, wouldDiscard: 0 })
  })

  it('updates offers and hour-based leads, and never closes a lead that would be discarded', () => {
    const db = createTestDb()
    const low = createTestLead(db, { title: 'Bajo' })
    updateFacts(db, low.id, { ...noSalaryFacts(), salaryMin: 20, salaryCurrency: 'USD', salaryPeriod: 'hour', salaryType: 'published' })
    const closed = createTestLead(db, { title: 'Cerrado' })
    updateFacts(db, closed.id, { ...noSalaryFacts(), salaryMin: 30, salaryCurrency: 'USD', salaryPeriod: 'hour', salaryType: 'published' })
    closeOpportunity(db, closed.id, 'rejected')
    const offered = createTestLead(db, { title: 'Oferta' })
    upsertOffer(db, offered.id, { originalAmount: 100, currency: 'USD', period: 'hour' })

    updateSettings(db, { hoursPerMonth: 100 }) // 20/h: 3200 → 2000 (below the floor); the offer 16000 → 10000
    const r = recomputeUsdAmounts(db)
    expect(r.updated).toBe(3)
    expect(r.wouldDiscard).toBe(1)
    const row = (id: number) => db.select().from(opportunities).where(eq(opportunities.id, id)).get()!
    expect(row(low.id)).toMatchObject({ salaryUsdMonth: 2000, status: 'active' })
    expect(row(closed.id)).toMatchObject({ salaryUsdMonth: 3000, status: 'closed' })
  })

  it('a Postulada lead in EUR with no rate loses its "Falta dato" once EUR is added in settings', () => {
    const db = createTestDb()
    const lead = createTestLead(db)
    updateFacts(db, lead.id, { ...noSalaryFacts(), salaryMin: 4000, salaryCurrency: 'EUR', salaryPeriod: 'month', salaryType: 'published' })
    recordApplication(db, lead.id, { channel: 'ats', sentAt: new Date() })
    expect(openBlockers(db, lead.id).map((b) => b.description)).toEqual(['Falta dato: Salario USD/mes'])

    updateSettings(db, { fxRates: { EUR: 1.1 } })
    recomputeUsdAmounts(db)
    const after = db.select().from(opportunities).where(eq(opportunities.id, lead.id)).get()!
    expect(after).toMatchObject({ salaryUsdMonth: 4400, stage: 'applied', status: 'active' })
    expect(openBlockers(db, lead.id)).toEqual([])
    const open = db.select().from(tasks).where(and(eq(tasks.opportunityId, lead.id), eq(tasks.status, 'open'))).all()
    expect(open.map((t) => t.kind)).not.toContain('resolve_blockers')
    expect(open.length).toBeGreaterThan(0)
  })

  it('re-evaluates a Preparación lead with its stage mode: a would-be discard asks for confirmation', () => {
    const db = createTestDb()
    const lead = createTestLead(db)
    updateFacts(db, lead.id, { ...noSalaryFacts(), salaryMin: 20, salaryCurrency: 'USD', salaryPeriod: 'hour', salaryType: 'published' })
    moveStage(db, lead.id, 'preparing')
    updateSettings(db, { hoursPerMonth: 100 }) // 3200 → 2000, below the floor
    expect(recomputeUsdAmounts(db)).toEqual({ updated: 1, wouldDiscard: 1 })
    const after = db.select().from(opportunities).where(eq(opportunities.id, lead.id)).get()!
    expect(after).toMatchObject({ salaryUsdMonth: 2000, stage: 'preparing', status: 'active' })
    expect(openBlockers(db, lead.id).map((b) => b.kind)).toContain('approval')
  })
})
