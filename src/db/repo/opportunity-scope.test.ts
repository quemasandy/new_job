import { subDays } from 'date-fns'
import { and, eq, isNull } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { SCORE_CRITERIA, type SubScores } from '../../domain/qualification'
import type { Stage } from '../../domain/pipeline'
import { blockers, opportunities, tasks } from '../schema'
import { createTestDb, createTestLead } from '../testing'
import { resolveBlocker } from './blockers'
import { moveStage, setScores, updateFacts, type OpportunityFacts } from './opportunities'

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

const subs = (score: number) =>
  Object.fromEntries(SCORE_CRITERIA.map((c) => [c, { score, reason: 'r' }])) as SubScores

const row = (db: ReturnType<typeof createTestDb>, id: number) =>
  db.select().from(opportunities).where(eq(opportunities.id, id)).get()!

function leadIn(stage: Stage) {
  const db = createTestDb()
  const lead = createTestLead(db, {}, NOW)
  updateFacts(db, lead.id, goodFacts(), {}, NOW)
  if (row(db, lead.id).stage !== stage) moveStage(db, lead.id, stage, {}, NOW)
  return { db, id: lead.id }
}

const openBlockers = (db: ReturnType<typeof createTestDb>, id: number) =>
  db.select().from(blockers).where(and(eq(blockers.opportunityId, id), isNull(blockers.resolvedAt))).all()
const openTasks = (db: ReturnType<typeof createTestDb>, id: number) =>
  db.select().from(tasks).where(and(eq(tasks.opportunityId, id), eq(tasks.status, 'open'))).all()

const STALE = { postedAt: subDays(NOW, 30) }

describe('rule outcomes by stage', () => {
  it('only records the evaluation of a lead in Entrevistas: no close, no blocker', () => {
    const { db, id } = leadIn('interviewing')
    updateFacts(db, id, STALE, {}, NOW)
    const o = row(db, id)
    expect(o.status).toBe('active')
    expect(o.stage).toBe('interviewing')
    expect(o.qualification?.kind).toBe('discard')
    expect(o.ruleResult?.outcome).toBe('discard')
    expect(openBlockers(db, id)).toHaveLength(0)
    expect(openTasks(db, id).length).toBeGreaterThan(0)
  })

  it('raises the confirmation blocker in Preparación and keeps the lead active', () => {
    const { db, id } = leadIn('preparing')
    updateFacts(db, id, STALE, {}, NOW)
    expect(row(db, id).status).toBe('active')
    expect(openBlockers(db, id).map((b) => b.kind)).toEqual(['approval'])
  })

  it('still closes a Calificada lead whose rules discard it', () => {
    const { db, id } = leadIn('qualified')
    updateFacts(db, id, STALE, {}, NOW)
    expect(row(db, id).status).toBe('closed')
  })

  it('keeps a Postulada lead active when its score falls below the threshold', () => {
    const { db, id } = leadIn('applied')
    setScores(db, id, subs(10), {}, NOW)
    const o = row(db, id)
    expect(o.status).toBe('active')
    expect(o.qualification?.kind).toBe('discard')
    expect(openBlockers(db, id)).toHaveLength(0)
  })

  it('keeps "Resolver bloqueos" in step on a Postulada lead and leaves an open task', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, NOW)
    updateFacts(db, lead.id, { ...goodFacts(), salaryMin: null, salaryCurrency: null, salaryPeriod: null }, {}, NOW)
    const [missing] = openBlockers(db, lead.id)
    expect(missing.description).toBe('Falta dato: Salario USD/mes')
    moveStage(db, lead.id, 'applied', {}, NOW)
    updateFacts(db, lead.id, {}, {}, NOW)
    expect(openTasks(db, lead.id).map((t) => t.kind)).toContain('resolve_blockers')

    resolveBlocker(db, missing.id, 'ok', {}, NOW)
    expect(openTasks(db, lead.id).map((t) => t.kind)).not.toContain('resolve_blockers')
    expect(openTasks(db, lead.id).length).toBeGreaterThan(0)
    expect(row(db, lead.id).stage).toBe('applied')
  })
})
