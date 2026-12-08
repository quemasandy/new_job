import { addDays, subDays } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { funnelCounts } from '../../domain/funnel'
import { leadJourney } from '../../domain/insights'
import { cvVersions } from '../schema'
import { createTestDb, createTestLead, generalStrategy, goodFacts } from '../testing'
import { markResponse, recordApplication } from './applications'
import { addContact } from './contacts'
import { addManualBlocker } from './blockers'
import { loadDashboardData } from './dashboard'
import { closeOpportunity, moveStage, reactivateOpportunity, setScores, updateFacts } from './opportunities'
import { upsertOffer } from './offers'
import { findOrCreateCompany, updateCompany } from './companies'
import { listStrategies } from './strategies'
import { loadTodayData } from './today-data'

const NOW = new Date(2026, 11, 7, 12, 0)
const ago = (days: number) => subDays(NOW, days)

const SCORES = Object.fromEntries(
  ['fit', 'compensation', 'growth', 'company_quality', 'hire_probability'].map((c) => [c, { score: 80, reason: 'ok' }]),
) as Parameters<typeof setScores>[2]

describe('loadDashboardData', () => {
  it('counts a lead that went back to Postulada once, at its furthest stage', () => {
    const db = createTestDb()
    const lead = createTestLead(db, { stage: 'preparing' }, ago(30))
    recordApplication(db, lead.id, { channel: 'ats', sentAt: ago(20) }, {}, ago(20))
    moveStage(db, lead.id, 'interviewing', {}, ago(10))
    moveStage(db, lead.id, 'applied', {}, ago(5))

    const data = loadDashboardData(db, {}, NOW)
    expect(data.funnelLeads).toEqual([{ maxStage: 'interviewing', verified: false, source: 'manual' }])
    const counts = funnelCounts(data.funnelLeads)
    expect(counts.interviewing).toBe(1)
    expect(counts.discovered).toBe(1)
    expect(data.journeys[0]).toMatchObject({ stage: 'applied', status: 'active', endedAt: null })
    expect(data.journeys[0].events.map((e) => e.to)).toEqual(['preparing', 'applied', 'interviewing', 'applied'])
  })

  it('counts a lead closed after Screening in Screening', () => {
    const db = createTestDb()
    const lead = createTestLead(db, { stage: 'preparing' }, ago(30))
    recordApplication(db, lead.id, { channel: 'ats', sentAt: ago(20) }, {}, ago(20))
    moveStage(db, lead.id, 'screening', {}, ago(10))
    closeOpportunity(db, lead.id, 'rejected', { note: 'No encaja' }, ago(3))

    const data = loadDashboardData(db, {}, NOW)
    expect(data.whyStopped.closed).toEqual([{ reason: 'rejected', maxStage: 'screening' }])
    expect(data.whyStopped.discardReasons).toEqual([])
    expect(data.journeys[0]).toMatchObject({ status: 'closed', endedAt: ago(3) })
    expect(data.appliedLeads[0].reachedScreening).toBe(true)
  })

  it('lists the close note of discarded leads as discard reasons', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, ago(2))
    closeOpportunity(db, lead.id, 'discarded', { note: 'Salario bajo el piso' }, ago(1))
    const other = createTestLead(db, { title: 'Otro' }, ago(2))
    closeOpportunity(db, other.id, 'discarded', {}, ago(1))

    const { whyStopped } = loadDashboardData(db, {}, NOW)
    expect(whyStopped.discardReasons).toEqual(['Salario bajo el piso'])
    expect(whyStopped.closed).toHaveLength(2)
  })

  it('a lead reactivated today after 38 days closed has 0 days in Calificada and is not stalled, as in Hoy', () => {
    const db = createTestDb()
    const lead = createTestLead(db, { stage: 'qualified' }, ago(40))
    closeOpportunity(db, lead.id, 'paused', {}, ago(38))
    reactivateOpportunity(db, lead.id, {}, NOW)

    const data = loadDashboardData(db, {}, NOW)
    expect(data.journeys[0].statusEvents).toEqual([{ at: ago(38), type: 'closed' }, { at: NOW, type: 'reactivated' }])
    const journey = leadJourney(data.journeys[0], NOW, data.settings.stallDays)
    expect(journey).toEqual({ daysByStage: { qualified: 2 }, daysInCurrentStage: 0, situation: 'advancing' })

    expect(loadTodayData(db, NOW).stalled).toEqual([])
    // Five days later both screens call it stalled, from the same clock.
    const later = addDays(NOW, 5)
    expect(leadJourney(loadDashboardData(db, {}, later).journeys[0], later, data.settings.stallDays))
      .toMatchObject({ daysInCurrentStage: 5, situation: 'stalled' })
    expect(loadTodayData(db, later).stalled.map((l) => [l.id, l.daysInStage])).toEqual([[lead.id, 5]])
  })

  it('excludes a lead discovered 20 days ago from discoveredLast14d', () => {
    const db = createTestDb()
    createTestLead(db, { title: 'Vieja' }, ago(20))
    createTestLead(db, { title: 'Reciente' }, ago(3))
    expect(loadDashboardData(db, {}, NOW).discoveredLast14d).toBe(1)
  })

  it('filters by strategy', () => {
    const db = createTestDb()
    const [general, other] = listStrategies(db)
    createTestLead(db, { title: 'A', strategyId: general.id }, ago(2))
    createTestLead(db, { title: 'B', strategyId: other.id }, ago(2))
    createTestLead(db, { title: 'C', strategyId: other.id }, ago(2))

    expect(loadDashboardData(db, { strategyId: other.id }, NOW)).toMatchObject({ discoveredLast14d: 2 })
    expect(loadDashboardData(db, { strategyId: other.id }, NOW).journeys.map((j) => j.title)).toEqual(['B', 'C'])
    expect(loadDashboardData(db, {}, NOW).journeys).toHaveLength(3)
  })

  it('"from" excludes older leads but discoveredLast14d ignores it', () => {
    const db = createTestDb()
    createTestLead(db, { title: 'Vieja' }, ago(20))
    createTestLead(db, { title: 'Reciente' }, ago(3))
    const data = loadDashboardData(db, { from: ago(10) }, NOW)
    expect(data.journeys.map((j) => j.title)).toEqual(['Reciente'])
    expect(data.funnelLeads).toHaveLength(1)
    expect(data.discoveredLast14d).toBe(1)
    const wide = loadDashboardData(db, { from: ago(30) }, NOW)
    expect(wide.journeys).toHaveLength(2)
    expect(wide.discoveredLast14d).toBe(1)
  })

  it('gives closed leads no open blockers but keeps them on active ones', () => {
    const db = createTestDb()
    const closed = createTestLead(db, { title: 'Cerrada' }, ago(5))
    addManualBlocker(db, closed.id, { description: 'Falta el contrato', resolver: 'company' }, {}, ago(4))
    closeOpportunity(db, closed.id, 'paused', {}, ago(3))
    const active = createTestLead(db, { title: 'Activa' }, ago(5))
    addManualBlocker(db, active.id, { description: 'Falta algo', resolver: 'me' }, {}, ago(4))
    addManualBlocker(db, active.id, { description: 'Falta otra cosa', resolver: 'me' }, {}, ago(4))

    const byTitle = Object.fromEntries(loadDashboardData(db, {}, NOW).journeys.map((j) => [j.title, j]))
    expect(byTitle['Cerrada'].openBlockers).toBe(0)
    expect(byTitle['Activa'].openBlockers).toBe(2)
  })

  it('collects application, interview and offer figures', () => {
    const db = createTestDb()
    const a = createTestLead(db, { title: 'A', stage: 'preparing' }, ago(30))
    recordApplication(db, a.id, { channel: 'ats', sentAt: ago(20) }, {}, ago(20))
    moveStage(db, a.id, 'screening', {}, ago(12))
    moveStage(db, a.id, 'interviewing', {}, ago(8))
    moveStage(db, a.id, 'screening', {}, ago(6))
    upsertOffer(db, a.id, { originalAmount: 4200, currency: 'USD', period: 'month' }, {}, ago(2))
    const b = createTestLead(db, { title: 'B', stage: 'preparing' }, ago(30))
    recordApplication(db, b.id, { channel: 'recruiter', sentAt: ago(9) }, {}, ago(9))
    recordApplication(db, b.id, { channel: 'ats', sentAt: ago(4) }, {}, ago(4))
    const c = createTestLead(db, { title: 'C', stage: 'preparing' }, ago(30))
    upsertOffer(db, c.id, { currency: 'USD', period: 'month' }, {}, ago(1)) // no amount

    const data = loadDashboardData(db, {}, NOW)
    expect(data.applicationDates).toEqual([ago(20), ago(9), ago(4)])
    expect(data.interviewDates).toEqual([ago(12), ago(8), ago(6)])
    expect(data.offerSalariesUsdMonth).toEqual([4200])
    expect(data.profile.targetSalaryUsdMonth).toBe(3000)
    expect(data.settings.hoursPerMonth).toBe(160)
  })

  it('populates the dimensions from the earliest application', () => {
    const db = createTestDb()
    const strategy = generalStrategy(db)
    const cv = db.insert(cvVersions).values({ label: 'CV IA aplicada' }).returning().get()
    const other = db.insert(cvVersions).values({ label: 'CV general' }).returning().get()
    const company = findOrCreateCompany(db, 'Nimbus Labs')
    updateCompany(db, company.id, { industry: 'IA' })
    const lead = createTestLead(db, { stage: 'discovered', strategyId: strategy.id }, ago(40))
    updateFacts(db, lead.id, { ...goodFacts(ago(40)), postedAt: ago(40 + 6), roleType: 'Backend' }, {}, ago(40))
    setScores(db, lead.id, SCORES, {}, ago(40))
    const referral = addContact(db, { companyId: company.id, name: 'Marta Vidal', kind: 'referral' }, {}, ago(39))
    recordApplication(db, lead.id, {
      channel: 'direct_message', sentAt: ago(30), cvVersionId: cv.id, contactId: referral.id,
    }, {}, ago(30))
    recordApplication(db, lead.id, { channel: 'ats', sentAt: ago(25), cvVersionId: other.id }, {}, ago(25))
    markResponse(db, 1, ago(20), {}, ago(20))

    const { appliedLeads } = loadDashboardData(db, {}, NOW)
    expect(appliedLeads).toHaveLength(1)
    expect(appliedLeads[0].dims).toEqual({
      channel: 'Mensaje directo',
      referral: 'Sí',
      cv_version: 'CV IA aplicada',
      days_since_posted_at_apply: '15+',
      score_bucket: '75–89',
      strategy: strategy.name,
      role_type: 'Backend',
      industry: 'IA',
    })
  })

  it('leaves unknown dimensions null and counts leads without applications out', () => {
    const db = createTestDb()
    createTestLead(db, { title: 'Sin postular' }, ago(5))
    const lead = createTestLead(db, { title: 'Postulada', stage: 'preparing' }, ago(5))
    recordApplication(db, lead.id, { channel: 'recruiter', sentAt: ago(2) }, {}, ago(2))
    const { appliedLeads } = loadDashboardData(db, {}, NOW)
    expect(appliedLeads).toHaveLength(1)
    expect(appliedLeads[0]).toMatchObject({
      reachedScreening: false,
      dims: {
        channel: 'Reclutador', referral: 'No', cv_version: null, days_since_posted_at_apply: null,
        score_bucket: null, role_type: null, industry: null,
      },
    })
  })

  it('ignores the period for dates beyond now', () => {
    const db = createTestDb()
    createTestLead(db, { title: 'Futura' }, addDays(NOW, 3))
    expect(loadDashboardData(db, {}, NOW).discoveredLast14d).toBe(0)
  })

  describe('applications and recentFeedback', () => {
    it('lists every application of included leads with its response date', () => {
      const db = createTestDb()
      const a = createTestLead(db, { title: 'A', stage: 'preparing' }, ago(30))
      const b = createTestLead(db, { title: 'B', companyName: 'Otra', stage: 'preparing' }, ago(5))
      recordApplication(db, a.id, { channel: 'ats', sentAt: ago(20) }, {}, ago(20))
      markResponse(db, 1, ago(18), {}, ago(18))
      recordApplication(db, b.id, { channel: 'referral', sentAt: ago(2) }, {}, ago(2))

      expect(loadDashboardData(db, {}, NOW).applications).toEqual([
        { channel: 'ats', respondedAt: ago(18) },
        { channel: 'referral', respondedAt: null },
      ])
      expect(loadDashboardData(db, { from: ago(10) }, NOW).applications).toEqual([
        { channel: 'referral', respondedAt: null },
      ])
    })

    it('returns the newest 10 closed leads that have feedback text', () => {
      const db = createTestDb()
      for (let i = 0; i < 12; i += 1) {
        const lead = createTestLead(db, { title: `L${i}`, companyName: `Co ${i}` }, ago(40))
        closeOpportunity(db, lead.id, 'rejected', {
          companyFeedback: i === 11 ? '   ' : `dijo ${i}`,
          ourHypotheses: i === 11 ? '' : undefined,
        }, ago(30 - i))
      }
      const noText = createTestLead(db, { title: 'Sin texto' }, ago(40))
      closeOpportunity(db, noText.id, 'rejected', {}, ago(1))

      const { recentFeedback } = loadDashboardData(db, {}, NOW)
      expect(recentFeedback).toHaveLength(10)
      expect(recentFeedback[0]).toMatchObject({
        title: 'L10', companyName: 'Co 10', reason: 'rejected', companyFeedback: 'dijo 10', ourHypotheses: null,
      })
      expect(recentFeedback[0].closedAt).toEqual(ago(20))
      expect(recentFeedback.map((f) => f.title)).not.toContain('Sin texto')
      expect(recentFeedback.map((f) => f.title)).not.toContain('L11')
    })
  })

  describe('weekly activity ignores the discovery period', () => {
    it('counts last-7-day applications and screening entries of leads discovered before `from`', () => {
      const db = createTestDb()
      const old = createTestLead(db, { title: 'Vieja', stage: 'preparing' }, ago(60))
      recordApplication(db, old.id, { channel: 'ats', sentAt: ago(2) }, {}, ago(2))
      moveStage(db, old.id, 'screening', {}, ago(1))

      const data = loadDashboardData(db, { from: ago(30) }, NOW)
      expect(data.funnelLeads).toEqual([])
      expect(data.applications).toEqual([])
      expect(data.applicationDates).toEqual([ago(2)])
      expect(data.interviewDates).toEqual([ago(1)])
    })

    it('still filters those dates by strategy', () => {
      const db = createTestDb()
      const [general, other] = listStrategies(db)
      const a = createTestLead(db, { title: 'A', strategyId: general.id, stage: 'preparing' }, ago(60))
      const b = createTestLead(db, { title: 'B', strategyId: other.id, stage: 'preparing' }, ago(60))
      recordApplication(db, a.id, { channel: 'ats', sentAt: ago(2) }, {}, ago(2))
      recordApplication(db, b.id, { channel: 'ats', sentAt: ago(3) }, {}, ago(3))
      moveStage(db, a.id, 'screening', {}, ago(1))
      moveStage(db, b.id, 'interviewing', {}, ago(2))

      const data = loadDashboardData(db, { strategyId: other.id, from: ago(30) }, NOW)
      expect(data.applicationDates).toEqual([ago(3)])
      expect(data.interviewDates).toEqual([ago(2)])
    })
  })
})
