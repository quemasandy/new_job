import { addDays } from 'date-fns'
import { asc, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { SCORE_CRITERIA, type SubScores } from '../../domain/qualification'
import type { DB } from '../client'
import { activities, blockers, tasks } from '../schema'
import { createTestDb, createTestLead, generalStrategy, goodFacts, noSalaryFacts } from '../testing'
import { addManualBlocker, resolveBlocker } from './blockers'
import {
  closeOpportunity, reevaluateStrategy, requalify, setScores, updateFacts,
} from './opportunities'
import { loadOpportunity, openBlockersOf, openTasksOf } from './opportunity-tasks'
import { getStrategy, updateStrategy } from './strategies'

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

  it('resolving "Falta dato: Salario USD/mes" approves both salary rules, so the lead qualifies without salary', () => {
    const db = createTestDb()
    const { floor, target } = salaryRuleIds(db)
    const opp = createTestLead(db, {}, NOW)
    updateFacts(db, opp.id, noSalaryFacts(NOW), {}, NOW)
    const [missing] = openBlockersOf(db, opp.id)
    expect(missing).toMatchObject({ kind: 'missing_data', description: 'Falta dato: Salario USD/mes', ruleId: floor })

    resolveBlocker(db, missing.id, 'No publican salario; sigo igual', {}, LATER)
    const o = loadOpportunity(db, opp.id)
    expect([...o.approvedRuleIds].sort()).toEqual([floor, target].sort())
    expect(o).toMatchObject({ stage: 'qualified', status: 'active', qualification: { kind: 'ready' } })
    expect(openBlockersOf(db, opp.id)).toEqual([])
    expect(openTitles(db, opp.id)).toEqual(['Preparar candidatura'])
    expect(requalify(db, opp.id, {}, LATER).kind).toBe('ready')
  })

  it('never duplicates an approved rule id', () => {
    const db = createTestDb()
    const { floor, target } = salaryRuleIds(db)
    const opp = createTestLead(db, {}, NOW)
    updateFacts(db, opp.id, { ...goodFacts(NOW), salaryMin: 2800 }, {}, NOW)
    resolveBlocker(db, openBlockersOf(db, opp.id)[0].id, 'Acepto', {}, NOW)
    updateFacts(db, opp.id, { salaryMin: null }, {}, LATER)
    const [missing] = openBlockersOf(db, opp.id)
    expect(missing).toMatchObject({ kind: 'missing_data', ruleId: floor })
    resolveBlocker(db, missing.id, 'Sigo sin salario', {}, LATER)
    expect(loadOpportunity(db, opp.id).approvedRuleIds).toEqual([target, floor])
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
    const { floor, target } = salaryRuleIds(db)
    const opp = createTestLead(db, {}, NOW)
    updateFacts(db, opp.id, noSalaryFacts(NOW), {}, NOW)
    const [missing] = openBlockersOf(db, opp.id)
    closeOpportunity(db, opp.id, 'paused', {}, NOW)
    const before = loadOpportunity(db, opp.id)

    resolveBlocker(db, missing.id, 'Ya no importa', {}, LATER)
    const after = loadOpportunity(db, opp.id)
    expect(blockerById(db, missing.id).resolvedAt).toEqual(LATER)
    expect([...after.approvedRuleIds].sort()).toEqual([floor, target].sort())
    expect(after).toMatchObject({ status: 'closed', stage: 'discovered', qualification: before.qualification })
    expect(openTasksOf(db, opp.id)).toEqual([])
    expect(activitiesOf(db, 'blocker_resolved')).toHaveLength(1)
  })
})
