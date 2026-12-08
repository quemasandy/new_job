import { subDays } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { loadDashboardData } from '@/db/repo/dashboard'
import { markResponse, recordApplication } from '@/db/repo/applications'
import { closeOpportunity, moveStage } from '@/db/repo/opportunities'
import { createTestDb, createTestLead } from '@/db/testing'
import { buildDashboardView } from './dashboard-view'

const NOW = new Date(2026, 11, 7, 12, 0)
const ago = (days: number) => subDays(NOW, days)

/** Every number reachable from `value`, so a NaN/Infinity anywhere fails the test. */
function badNumbers(value: unknown, path = 'view', found: string[] = []): string[] {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) found.push(`${path}=${value}`)
  } else if (typeof value === 'string') {
    if (/NaN|Infinity/.test(value)) found.push(`${path}="${value}"`)
  } else if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) found.push(`${path}=Invalid Date`)
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => badNumbers(v, `${path}[${i}]`, found))
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) badNumbers(v, `${path}.${k}`, found)
  }
  return found
}

describe('buildDashboardView', () => {
  it('has no NaN or Infinity and honest empty states on an empty database', () => {
    const view = buildDashboardView(loadDashboardData(createTestDb(), {}, NOW), 'channel', NOW)
    expect(badNumbers(view)).toEqual([])
    expect(view.journey.rows).toEqual([])
    expect(view.funnel.steps).toHaveLength(9)
    expect(view.funnel.steps.every((s) => s.count === 0 && s.rateFromPrevious === null)).toBe(true)
    expect(view.funnel.diagnosis.status).toBe('insufficient_data')
    expect(view.funnel.simulator.applications).toBe(150)
    expect(view.funnel.simulator.rates).toEqual({ toScreening: 0.2, toInterview: 0.5, toOffer: 0.2, toHire: 0.33 })
    expect(view.funnel.simulator.fromData).toEqual([false, false, false, false])
    expect(view.works.groups).toEqual([])
    expect(view.works.overallRate).toBeNull()
    expect(view.whyStopped.topDiscardReasons).toEqual([])
    expect(view.whyStopped.feedback).toEqual([])
  })

  it('composes the views from a small pipeline', () => {
    const db = createTestDb()
    const a = createTestLead(db, { title: 'Activa', stage: 'preparing' }, ago(30))
    recordApplication(db, a.id, { channel: 'ats', sentAt: ago(20) }, {}, ago(20))
    markResponse(db, 1, ago(18), {}, ago(18))
    moveStage(db, a.id, 'screening', {}, ago(10))
    const b = createTestLead(db, { title: 'Cerrada vieja', companyName: 'Vieja' }, ago(90))
    closeOpportunity(db, b.id, 'discarded', { note: 'Salario bajo' }, ago(60))
    const c = createTestLead(db, { title: 'Cerrada', companyName: 'Reciente' }, ago(20))
    closeOpportunity(db, c.id, 'rejected', { companyFeedback: 'Buscan más senior' }, ago(3))

    const view = buildDashboardView(loadDashboardData(db, {}, NOW), 'channel', NOW)
    expect(badNumbers(view)).toEqual([])
    // Old closed lead is out of the journey; closed-recently stays after the active one.
    expect(view.journey.rows.map((r) => r.title)).toEqual(['Activa', 'Cerrada'])
    expect(view.journey.rows[0]).toMatchObject({ stage: 'screening', stageLabel: 'Screening', daysInStage: 10 })
    expect(view.journey.rows[0].segments.map((s) => s.stage)).toEqual(['preparing', 'applied', 'screening'])
    expect(view.journey.rows[0].ariaLabel).toMatch(/Screening 10 d$/)
    expect(view.funnel.steps[0]).toMatchObject({ label: 'Descubiertas', count: 3, rateFromPrevious: null })
    expect(view.funnel.steps[4]).toMatchObject({ label: 'Postuladas', count: 1 })
    expect(view.works.groups[0]).toMatchObject({ value: 'Portal/ATS', n: 1 })
    expect(view.funnel.channels.find((c2) => c2.channel === 'ats')).toMatchObject({ applications: 1, responses: 1 })
    expect(view.whyStopped.topDiscardReasons).toEqual([{ label: 'Salario bajo', count: 1 }])
    expect(view.whyStopped.feedback).toHaveLength(1)
  })

  it('sorts situations Bloqueado, Estancado, Avanzando, Contratado, Cerrado', () => {
    const db = createTestDb()
    const adv = createTestLead(db, { title: 'Avanza' }, ago(1))
    const stalled = createTestLead(db, { title: 'Estancada' }, ago(30))
    const closed = createTestLead(db, { title: 'Cierre', companyName: 'X' }, ago(5))
    closeOpportunity(db, closed.id, 'paused', {}, ago(1))
    const view = buildDashboardView(loadDashboardData(db, {}, NOW), 'channel', NOW)
    expect(view.journey.rows.map((r) => r.title)).toEqual(['Estancada', 'Avanza', 'Cierre'])
    expect(view.journey.rows.map((r) => r.situationLabel)).toEqual(['Estancado', 'Avanzando', 'Cerrado'])
    expect(adv.id).toBeGreaterThan(0)
    expect(stalled.id).toBeGreaterThan(0)
  })

  it('reports the week against the goal and a missing baseline as null', () => {
    const db = createTestDb()
    const lead = createTestLead(db, { stage: 'preparing' }, ago(5))
    recordApplication(db, lead.id, { channel: 'ats', sentAt: ago(1) }, {}, ago(1))
    const { week } = buildDashboardView(loadDashboardData(db, {}, NOW), 'channel', NOW).funnel
    expect(week.applications).toEqual({ value: 1, target: 10 })
    expect(week.interviews).toEqual({ value: 0, target: null })
    expect(week.appliedToScreening).toEqual({ value: 0, target: null })
  })
})
