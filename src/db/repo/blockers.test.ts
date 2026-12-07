import { addDays } from 'date-fns'
import { asc, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { SCORE_CRITERIA, type SubScores } from '../../domain/qualification'
import type { DB } from '../client'
import { activities, blockers, tasks } from '../schema'
import { createTestDb, createTestLead, generalStrategy, goodFacts, noSalaryFacts } from '../testing'
import { addManualBlocker, resolveBlocker } from './blockers'
import {
  closeOpportunity, reactivateOpportunity, reevaluateStrategy, requalify, setScores, updateFacts,
} from './opportunities'
import { loadOpportunity, openBlockersOf, openTasksOf } from './opportunity-tasks'
import { addRule, getStrategy, updateStrategy } from './strategies'

const NOW = new Date(2026, 11, 7, 10, 0)
const LATER = addDays(NOW, 2)

const openTitles = (db: DB, id: number) => openTasksOf(db, id).map((t) => t.title).sort()
const blockerById = (db: DB, id: number) => db.select().from(blockers).where(eq(blockers.id, id)).get()!
const activitiesOf = (db: DB, type: string) =>
  db.select().from(activities).where(eq(activities.type, type)).orderBy(asc(activities.id)).all()
const subs = (score: number) =>
  Object.fromEntries(SCORE_CRITERIA.map((c) => [c, { score, reason: 'r' }])) as SubScores

/** Ids of the "Búsqueda general" salary rules: the floor (discard < 2500) and the target (approval < 3000). */
function salaryRuleIds(db: DB) {
  const rules = getStrategy(db, generalStrategy(db).id)!.rules
  const id = (effect: string) =>
    rules.find((r) => r.conditions[0].field === 'salary_usd_month' && r.effect === effect)!.id
  return { floor: id('discard'), target: id('requires_approval') }
}

describe('addManualBlocker', () => {
  it('adds a manual blocker with the "Resolver bloqueos" task and logs it', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const b = addManualBlocker(db, opp.id, {
      description: 'Esperar que Ana confirme el rango', resolver: 'company', nextStep: 'Escribirle el lunes',
    }, { author: 'agent' }, NOW)
    expect(b).toMatchObject({
      opportunityId: opp.id, kind: 'manual', ruleId: null, resolver: 'company', nextStep: 'Escribirle el lunes',
      description: 'Esperar que Ana confirme el rango', resolvedAt: null, createdAt: NOW,
    })
    expect(openTitles(db, opp.id)).toEqual(['Calificar', 'Resolver bloqueos'])
    expect(activitiesOf(db, 'blocker_added')).toEqual([expect.objectContaining({
      opportunityId: opp.id, companyId: opp.companyId, author: 'agent', at: NOW,
      summary: 'Bloqueo agregado: Esperar que Ana confirme el rango',
    })])
  })

  it('rejects an empty description and a lead that is not active', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    expect(() => addManualBlocker(db, opp.id, { description: '  ', resolver: 'me' }, {}, NOW))
      .toThrow('Describe el bloqueo')
    closeOpportunity(db, opp.id, 'paused', {}, NOW)
    expect(() => addManualBlocker(db, opp.id, { description: 'Algo', resolver: 'me' }, {}, NOW))
      .toThrow('Solo se agregan bloqueos a oportunidades activas')
    expect(db.select().from(blockers).all()).toEqual([])
  })
})

describe('resolveBlocker', () => {
  it('resolving a manual blocker completes "Resolver bloqueos" and keeps the stage task', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const b = addManualBlocker(db, opp.id, { description: 'Esperar a Ana', resolver: 'company' }, {}, NOW)
    const resolved = resolveBlocker(db, b.id, 'Ana confirmó', {}, LATER)
    expect(resolved).toMatchObject({ id: b.id, resolvedAt: LATER, resolutionNote: 'Ana confirmó' })
    expect(openTitles(db, opp.id)).toEqual(['Calificar'])
    expect(db.select().from(tasks).where(eq(tasks.kind, 'resolve_blockers')).all())
      .toEqual([expect.objectContaining({ status: 'done', doneAt: LATER })])
    expect(loadOpportunity(db, opp.id)).toMatchObject({ approvedRuleIds: [], stage: 'discovered' })
    expect(activitiesOf(db, 'blocker_resolved')).toEqual([expect.objectContaining({
      opportunityId: opp.id, at: LATER, summary: 'Bloqueo resuelto: Esperar a Ana — Ana confirmó',
    })])
    expect(() => resolveBlocker(db, b.id, 'Otra vez', {}, LATER)).toThrow('El bloqueo ya está resuelto')
  })

  it('resolving the salary approval blocker ⇒ Calificada, and a later reevaluateStrategy does not bring it back', () => {
    const db = createTestDb()
    const { target } = salaryRuleIds(db)
    const opp = createTestLead(db, {}, NOW)
    updateFacts(db, opp.id, { ...goodFacts(NOW), salaryMin: 2800 }, {}, NOW)
    const [approval] = openBlockersOf(db, opp.id)
    expect(approval).toMatchObject({ kind: 'approval', ruleId: target, description: 'Salario entre piso y meta' })
    expect(loadOpportunity(db, opp.id).stage).toBe('discovered')

    resolveBlocker(db, approval.id, 'Acepto 2800 USD/mes', {}, LATER)
    expect(loadOpportunity(db, opp.id)).toMatchObject({ stage: 'qualified', status: 'active', approvedRuleIds: [target] })
    expect(openBlockersOf(db, opp.id)).toEqual([])
    expect(openTitles(db, opp.id)).toEqual(['Preparar candidatura'])

    expect(reevaluateStrategy(db, generalStrategy(db).id, {}, addDays(LATER, 1))).toEqual({ changed: 0, wouldDiscard: 0 })
    expect(openBlockersOf(db, opp.id)).toEqual([])
    expect(loadOpportunity(db, opp.id).stage).toBe('qualified')
  })

  /** A lead in Descubierta whose "Falta dato: Salario USD/mes" was resolved with the salary still unknown. */
  function acceptedSalaryGap(db: DB) {
    const opp = createTestLead(db, {}, NOW)
    updateFacts(db, opp.id, noSalaryFacts(NOW), {}, NOW)
    const [missing] = openBlockersOf(db, opp.id)
    expect(missing).toMatchObject({
      kind: 'missing_data', description: 'Falta dato: Salario USD/mes', ruleId: salaryRuleIds(db).floor,
    })
    resolveBlocker(db, missing.id, 'No publican salario; sigo igual', {}, LATER)
    return opp
  }
  const salary = (amount: number) => ({ salaryMin: amount, salaryCurrency: 'USD', salaryPeriod: 'month' as const })

  it('resolving "Falta dato: Salario USD/mes" accepts the gap: the lead qualifies without salary, no rule is approved', () => {
    const db = createTestDb()
    const opp = acceptedSalaryGap(db)
    const o = loadOpportunity(db, opp.id)
    expect(o.approvedRuleIds).toEqual(['missing:salary_usd_month'])
    expect(o).toMatchObject({ stage: 'qualified', status: 'active', qualification: { kind: 'ready' } })
    expect(openBlockersOf(db, opp.id)).toEqual([])
    expect(openTitles(db, opp.id)).toEqual(['Preparar candidatura'])
    expect(activitiesOf(db, 'blocker_resolved')[0].data).toMatchObject({ approvedRuleIds: ['missing:salary_usd_month'] })
    expect(requalify(db, opp.id, {}, LATER).kind).toBe('ready')
    expect(reevaluateStrategy(db, generalStrategy(db).id, {}, LATER)).toEqual({ changed: 0, wouldDiscard: 0 })
    expect(openBlockersOf(db, opp.id)).toEqual([])
  })

  it('after accepting the gap, a salary of 2800 still asks for approval ("Salario entre piso y meta")', () => {
    const db = createTestDb()
    const opp = acceptedSalaryGap(db)
    updateFacts(db, opp.id, salary(2800), {}, addDays(LATER, 1))
    expect(openBlockersOf(db, opp.id)).toEqual([expect.objectContaining({
      kind: 'approval', ruleId: salaryRuleIds(db).target, description: 'Salario entre piso y meta',
    })])
    expect(loadOpportunity(db, opp.id)).toMatchObject({ status: 'active', stage: 'qualified' })
    expect(openTitles(db, opp.id)).toEqual(['Preparar candidatura', 'Resolver bloqueos'])
  })

  it('after accepting the gap, a salary of 1200 still discards the lead', () => {
    const db = createTestDb()
    const opp = acceptedSalaryGap(db)
    updateFacts(db, opp.id, salary(1200), {}, addDays(LATER, 1))
    expect(loadOpportunity(db, opp.id)).toMatchObject({
      status: 'closed', closeReason: 'discarded', closeNote: 'Si Salario USD/mes < 2500 → Descartar',
    })
  })

  it('after accepting the gap, a points rule on the salary adds its points once the salary is known', () => {
    const db = createTestDb()
    const bonus = addRule(db, generalStrategy(db).id, {
      conditions: [{ field: 'salary_usd_month', operator: 'gte', value: 5000 }], effect: 'points', points: 10,
      enabled: true, onMissing: 'skip',
    })
    const opp = acceptedSalaryGap(db)
    expect(setScores(db, opp.id, subs(70), {}, LATER).opportunity.score).toBe(70)
    const { opportunity } = updateFacts(db, opp.id, salary(5200), {}, addDays(LATER, 1))
    expect(opportunity.score).toBe(80)
    expect(opportunity.ruleResult!.fired).toEqual([expect.objectContaining({ ruleId: bonus.id, effect: 'points' })])
  })

  it('keeps earlier approvals and appends the field marker', () => {
    const db = createTestDb()
    const { floor, target } = salaryRuleIds(db)
    const opp = createTestLead(db, {}, NOW)
    updateFacts(db, opp.id, { ...goodFacts(NOW), salaryMin: 2800 }, {}, NOW)
    resolveBlocker(db, openBlockersOf(db, opp.id)[0].id, 'Acepto', {}, NOW)
    updateFacts(db, opp.id, { salaryMin: null }, {}, LATER)
    const [missing] = openBlockersOf(db, opp.id)
    expect(missing).toMatchObject({ kind: 'missing_data', ruleId: floor })
    resolveBlocker(db, missing.id, 'Sigo sin salario', {}, LATER)
    expect(loadOpportunity(db, opp.id).approvedRuleIds).toEqual([target, 'missing:salary_usd_month'])
  })

  it('does not duplicate an approval the lead already has', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    updateFacts(db, opp.id, goodFacts(NOW), {}, NOW)
    const strict = addRule(db, generalStrategy(db).id, {
      conditions: [{ field: 'salary_usd_month', operator: 'lt', value: 5000 }], effect: 'discard', enabled: true, onMissing: 'block',
    })
    reevaluateStrategy(db, generalStrategy(db).id, {}, NOW)
    const [confirm] = openBlockersOf(db, opp.id)
    expect(confirm).toMatchObject({ kind: 'approval', ruleId: strict.id })
    closeOpportunity(db, opp.id, 'discarded', {}, NOW)
    reactivateOpportunity(db, opp.id, {}, LATER) // approves the culprit; the confirmation stays open
    expect(loadOpportunity(db, opp.id).approvedRuleIds).toEqual([strict.id])

    resolveBlocker(db, confirm.id, 'Mantener', {}, LATER)
    expect(loadOpportunity(db, opp.id)).toMatchObject({ approvedRuleIds: [strict.id], status: 'active' })
    expect(activitiesOf(db, 'blocker_resolved')[0].data).toMatchObject({ approvedRuleIds: [] })
  })

  it('resolving the threshold confirmation keeps the lead active', () => {
    const db = createTestDb()
    const general = generalStrategy(db)
    const opp = createTestLead(db, {}, NOW)
    updateFacts(db, opp.id, goodFacts(NOW), {}, NOW)
    setScores(db, opp.id, subs(65), {}, NOW)
    updateStrategy(db, general.id, { threshold: 70 })
    reevaluateStrategy(db, general.id, {}, NOW)
    const [confirm] = openBlockersOf(db, opp.id)
    expect(confirm).toMatchObject({ kind: 'approval', ruleId: 'threshold' })

    resolveBlocker(db, confirm.id, 'La quiero igual', {}, LATER)
    expect(loadOpportunity(db, opp.id)).toMatchObject({
      status: 'active', stage: 'qualified', approvedRuleIds: ['threshold'], qualification: { kind: 'ready', score: 65 },
    })
    expect(openBlockersOf(db, opp.id)).toEqual([])
    expect(openTitles(db, opp.id)).toEqual(['Preparar candidatura'])
    expect(blockerById(db, confirm.id)).toMatchObject({ resolvedAt: LATER, resolutionNote: 'La quiero igual' })
  })

  it('on a closed lead only marks it resolved and records the approvals', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    updateFacts(db, opp.id, noSalaryFacts(NOW), {}, NOW)
    const [missing] = openBlockersOf(db, opp.id)
    closeOpportunity(db, opp.id, 'paused', {}, NOW)
    const before = loadOpportunity(db, opp.id)

    resolveBlocker(db, missing.id, 'Ya no importa', {}, LATER)
    const after = loadOpportunity(db, opp.id)
    expect(blockerById(db, missing.id).resolvedAt).toEqual(LATER)
    expect(after.approvedRuleIds).toEqual(['missing:salary_usd_month'])
    expect(after).toMatchObject({ status: 'closed', stage: 'discovered', qualification: before.qualification })
    expect(openTasksOf(db, opp.id)).toEqual([])
    expect(activitiesOf(db, 'blocker_resolved')).toHaveLength(1)
  })
})
