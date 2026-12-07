import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { CHANNELS, STAGES } from '../domain/pipeline'
import { funnelCounts, keyRates, transitions } from '../domain/funnel'
import { applications, blockers, companies, cvVersions, offers, opportunities, profile, tasks } from './schema'
import { createTestDb } from './testing'
import { loadDashboardData } from './repo/dashboard'
import { getProfile } from './repo/profile'
import { databaseHasData, seedSampleData } from './seed-data'

const NOW = new Date(2026, 11, 7, 12, 0)

function seeded() {
  const db = createTestDb()
  const result = seedSampleData(db, NOW)
  return { db, result }
}

describe('databaseHasData', () => {
  it('ignores the default strategies, settings and profile, and sees leads and companies', () => {
    const db = createTestDb()
    expect(databaseHasData(db)).toBe(false)
    seedSampleData(db, NOW)
    expect(databaseHasData(db)).toBe(true)
  })
})

describe('seedSampleData', () => {
  it('creates at least 30 leads with every stage among the non-closed ones', () => {
    const { db, result } = seeded()
    const leads = db.select().from(opportunities).all()
    expect(result.leads).toBe(leads.length)
    expect(leads.length).toBeGreaterThanOrEqual(30)
    const live = leads.filter((l) => l.status !== 'closed')
    for (const stage of STAGES) expect(live.some((l) => l.stage === stage)).toBe(true)
    expect(live.filter((l) => l.stage === 'offer' || l.stage === 'hired').length).toBeGreaterThanOrEqual(2)
  })

  it('uses only the fictitious companies, all three strategies and the example domain for e-mails', () => {
    const { db } = seeded()
    expect(db.select().from(companies).all().map((c) => c.name).sort()).toEqual([
      'Atlas Robotics', 'Lumen Data', 'Nimbus Labs', 'Orbital Pay', 'Quantia Health', 'Verde Energy',
    ])
    expect(new Set(db.select().from(opportunities).all().map((l) => l.strategyId)).size).toBe(3)
    const contacts = db.query.contacts.findMany().sync()
    const withEmail = contacts.filter((c) => c.email)
    expect(withEmail.length).toBeGreaterThan(0)
    for (const c of withEmail) {
      expect(c.email).toMatch(/\.example$/)
      expect(c.emailSourceUrl).toMatch(/^https:\/\/[a-z-]+\.example\//)
    }
  })

  it('records applications in all 4 channels and never with the forbidden CV', () => {
    const { db } = seeded()
    const apps = db.select().from(applications).all()
    expect(apps.length).toBeGreaterThanOrEqual(10)
    expect(new Set(apps.map((a) => a.channel))).toEqual(new Set(CHANNELS))
    const forbidden = db.select().from(cvVersions).where(eq(cvVersions.status, 'forbidden')).all()
    expect(forbidden.map((c) => c.label)).toEqual(['CV interno de la consultora'])
    expect(apps.some((a) => a.cvVersionId === forbidden[0].id)).toBe(false)
    const used = new Set(apps.map((a) => a.cvVersionId).filter((id) => id !== null))
    expect(used.size).toBe(2)
    expect(apps.some((a) => a.ackAt !== null)).toBe(true)
    expect(apps.some((a) => a.respondedAt !== null)).toBe(true)
  })

  it('gives every active lead an open task, with overdue, today and upcoming ones for me and some for the agent', () => {
    const { db } = seeded()
    const openTasks = db.select().from(tasks).where(eq(tasks.status, 'open')).all()
    const active = db.select().from(opportunities).where(eq(opportunities.status, 'active')).all()
    for (const lead of active) expect(openTasks.some((t) => t.opportunityId === lead.id)).toBe(true)

    const mine = openTasks.filter((t) => t.assignee === 'me')
    const dayStart = new Date(2026, 11, 7).getTime()
    const dayEnd = new Date(2026, 11, 8).getTime()
    expect(mine.some((t) => t.dueAt.getTime() < dayStart)).toBe(true)
    expect(mine.some((t) => t.dueAt.getTime() >= dayStart && t.dueAt.getTime() < dayEnd)).toBe(true)
    expect(mine.some((t) => t.dueAt.getTime() >= dayEnd)).toBe(true)
    expect(openTasks.filter((t) => t.assignee === 'agent').length).toBeGreaterThanOrEqual(2)
  })

  it('has open blockers, stalled leads and a due reactivation', () => {
    const { db } = seeded()
    const open = db.select().from(blockers).all().filter((b) => b.resolvedAt === null)
    const kinds = new Set(open.map((b) => b.kind))
    expect(kinds).toContain('missing_data')
    expect(kinds).toContain('approval')
    expect(kinds).toContain('manual')

    const { journeys } = loadDashboardData(db, {}, NOW)
    const stalled = journeys.filter((j) => j.status === 'active' && j.openBlockers === 0 && j.events.length > 0)
      .filter((j) => {
        const last = j.events.at(-1)!.at
        return (NOW.getTime() - last.getTime()) / 86_400_000 > 7
      })
    expect(stalled.length).toBeGreaterThanOrEqual(3)

    const leads = db.select().from(opportunities).all()
    const reactivable = leads.filter((l) => l.status === 'closed' && l.reactivateAt !== null && l.reactivateAt <= NOW)
    expect(reactivable.length).toBeGreaterThanOrEqual(1)
  })

  it('closes leads with every reason, feedback, do-not-reapply, and has one offer in EUR per year', () => {
    const { db } = seeded()
    const closed = db.select().from(opportunities).where(eq(opportunities.status, 'closed')).all()
    expect(new Set(closed.map((l) => l.closeReason))).toEqual(
      new Set(['discarded', 'rejected', 'no_response', 'paused', 'expired', 'declined']),
    )
    expect(closed.some((l) => l.companyFeedback)).toBe(true)
    expect(closed.some((l) => l.ourHypotheses)).toBe(true)
    expect(closed.some((l) => l.doNotReapply)).toBe(true)
    for (const l of closed.filter((c) => c.closeReason === 'discarded')) expect(l.closeNote).toBeTruthy()

    const eur = db.select().from(offers).all().filter((o) => o.currency === 'EUR')
    expect(eur).toHaveLength(1)
    expect(eur[0]).toMatchObject({ period: 'year', originalAmount: 62000 })
    expect(eur[0].salaryUsdMonth).toBeGreaterThan(0)
  })

  it('keeps the profile untouched', () => {
    const { db } = seeded()
    expect(db.select().from(profile).all()).toEqual([])
    expect(getProfile(db).fullName).toBe('')
  })

  it('feeds the dashboard without NaN in the derived funnel numbers', () => {
    const { db } = seeded()
    const data = loadDashboardData(db, {}, NOW)
    expect(data.funnelLeads.length).toBe(db.select().from(opportunities).all().length)
    const counts = funnelCounts(data.funnelLeads)
    for (const t of transitions(counts)) {
      expect(Number.isNaN(t.rate)).toBe(false)
      expect(t.rate === null || (t.rate >= 0 && t.rate <= 1)).toBe(true)
    }
    for (const rate of Object.values(keyRates(counts))) expect(Number.isNaN(rate)).toBe(false)
    expect(counts.hired).toBeGreaterThanOrEqual(1)
    expect(data.appliedLeads.length).toBeGreaterThanOrEqual(10)
    expect(data.offerSalariesUsdMonth.length).toBeGreaterThanOrEqual(3)
    expect(data.discoveredLast14d).toBeGreaterThan(0)
    expect(data.whyStopped.discardReasons.length).toBeGreaterThanOrEqual(3)
  })
})
