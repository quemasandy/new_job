import { subDays } from 'date-fns'
import { and, eq, isNull } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { SCORE_CRITERIA, type SubScores } from '../../domain/qualification'
import type { Stage } from '../../domain/pipeline'
import { blockers, opportunities, tasks } from '../schema'
import { createTestDb, createTestLead } from '../testing'
import { recordApplication } from './applications'
import { addManualBlocker, resolveBlocker } from './blockers'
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

  describe('record mode retires satisfied rule blockers and never opens new ones', () => {
    const SALARY: OpportunityFacts = { salaryMin: 4000, salaryCurrency: 'USD', salaryPeriod: 'month', salaryType: 'published' }
    const NO_SALARY: OpportunityFacts = { salaryMin: null, salaryCurrency: null, salaryPeriod: null, salaryType: null }
    const resolveTasks = (db: ReturnType<typeof createTestDb>, id: number) =>
      db.select().from(tasks).where(and(eq(tasks.opportunityId, id), eq(tasks.kind, 'resolve_blockers'))).all()

    /** A lead applied while "Falta dato: Salario USD/mes" was open. */
    function appliedWithoutSalary() {
      const db = createTestDb()
      const lead = createTestLead(db, {}, NOW)
      updateFacts(db, lead.id, { ...goodFacts(), ...NO_SALARY }, {}, NOW)
      recordApplication(db, lead.id, { channel: 'ats', sentAt: NOW }, {}, NOW)
      return { db, id: lead.id }
    }

    it('an applied lead whose salary is filled loses "Falta dato" and its "Resolver bloqueos" task', () => {
      const { db, id } = appliedWithoutSalary()
      expect(row(db, id).stage).toBe('applied')
      expect(openBlockers(db, id).map((b) => b.description)).toEqual(['Falta dato: Salario USD/mes'])
      expect(openTasks(db, id).map((t) => t.kind)).toContain('resolve_blockers')

      updateFacts(db, id, SALARY, {}, NOW)
      expect(openBlockers(db, id)).toEqual([])
      expect(openTasks(db, id).map((t) => t.kind)).not.toContain('resolve_blockers')
      expect(resolveTasks(db, id).map((t) => t.status)).toEqual(['done'])
      expect(openTasks(db, id).map((t) => t.title)).toEqual(['Hacer seguimiento #1'])
      expect(row(db, id)).toMatchObject({ stage: 'applied', status: 'active' })
    })

    it('keeps a rule blocker the evaluation still produces', () => {
      const { db, id } = appliedWithoutSalary()
      updateFacts(db, id, { seniority: 'Senior' }, {}, NOW)
      expect(openBlockers(db, id).map((b) => b.description)).toEqual(['Falta dato: Salario USD/mes'])
      expect(openTasks(db, id).map((t) => t.kind)).toContain('resolve_blockers')
    })

    it('a newly missing fact or failing rule opens no blocker in Postulada or later', () => {
      const { db, id } = leadIn('applied')
      updateFacts(db, id, { ...NO_SALARY, remoteFromCountry: null }, {}, NOW)
      expect(row(db, id).ruleResult?.blockers.length).toBeGreaterThan(0)
      expect(openBlockers(db, id)).toEqual([])
      updateFacts(db, id, { ...SALARY, salaryMin: 2600 }, {}, NOW) // below the target: requires approval
      expect(row(db, id).ruleResult?.blockers.map((b) => b.kind)).toContain('approval')
      expect(openBlockers(db, id)).toEqual([])
      expect(openTasks(db, id).map((t) => t.kind)).not.toContain('resolve_blockers')
    })

    it('retires a Preparación confirmation once its rule stops firing, and leaves manual blockers alone', () => {
      const { db, id } = leadIn('preparing')
      updateFacts(db, id, STALE, {}, NOW)
      expect(openBlockers(db, id).map((b) => b.kind)).toEqual(['approval'])
      addManualBlocker(db, id, { description: 'Pedir la banda salarial', resolver: 'me' }, {}, NOW)
      moveStage(db, id, 'applied', {}, NOW)
      updateFacts(db, id, { postedAt: subDays(NOW, 2) }, {}, NOW)
      expect(openBlockers(db, id).map((b) => b.description)).toEqual(['Pedir la banda salarial'])
      expect(openTasks(db, id).map((t) => t.kind)).toContain('resolve_blockers')
    })
  })

  describe('moveStage keeps "Resolver bloqueos" while blockers stay open', () => {
    it('Calificada → Preparación with an open blocker keeps its "Resolver bloqueos" task', () => {
      const { db, id } = leadIn('qualified')
      addManualBlocker(db, id, { description: 'Confirmar la zona horaria', resolver: 'me' }, {}, NOW)
      const [resolve] = openTasks(db, id).filter((t) => t.kind === 'resolve_blockers')
      moveStage(db, id, 'preparing', {}, NOW)
      const open = openTasks(db, id)
      expect(open.filter((t) => t.kind === 'resolve_blockers').map((t) => t.id)).toEqual([resolve.id])
      expect(open.map((t) => t.kind)).toContain('send')
    })

    it('a move with no open blocker leaves no "Resolver bloqueos" task', () => {
      const { db, id } = leadIn('qualified')
      moveStage(db, id, 'preparing', {}, NOW)
      expect(openTasks(db, id).map((t) => t.kind)).not.toContain('resolve_blockers')
    })
  })
})
