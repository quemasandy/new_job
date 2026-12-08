import { addDays, subDays } from 'date-fns'
import { and, asc, eq, isNull } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { SCORE_CRITERIA, type SubScores } from '../../domain/qualification'
import type { DB } from '../client'
import type { Blocker } from '../schema'
import { activities, blockers, contacts, opportunities, opportunityContacts, tasks } from '../schema'
import { createTestDb } from '../testing'
import { findOrCreateCompany, listCompanies, setCompanyList, updateCompany } from './companies'
import * as repo from './opportunities'
import * as taskHelpers from './opportunity-tasks'
import * as views from './opportunity-views'
import {
  buildLeadFacts, closeOpportunity, createOpportunity, getOpportunityDetail, listPipeline, moveStage,
  reactivateOpportunity, reevaluateCompany, reevaluateStrategy, requalify, setScores, setSubstate, updateFacts,
  type CreateOpportunityInput, type OpportunityFacts,
} from './opportunities'
import { updateSettings } from './settings'
import { addRule, getStrategy, listStrategies, setStrategyActive, updateStrategy } from './strategies'

const NOW = new Date(2026, 11, 7, 10, 0)
const LATER = addDays(NOW, 2)

function setup() {
  const db = createTestDb()
  const general = listStrategies(db).find((s) => s.name === 'Búsqueda general')!
  const nubank = listStrategies(db).find((s) => s.name === 'Nubank')!
  return { db, general, nubank }
}

function create(db: DB, input: Partial<CreateOpportunityInput> = {}, now = NOW) {
  const r = createOpportunity(db, { companyName: 'Nimbus Labs', title: 'Backend Engineer', ...input }, {}, now)
  if (!r.ok) throw new Error(`duplicate of ${r.duplicateOfId}`)
  return r.opportunity
}

/** Every fact "Búsqueda general" needs except the salary. */
const noSalaryFacts = (): OpportunityFacts => ({
  postedAt: subDays(NOW, 3),
  remoteFromCountry: 'yes',
  contractModes: ['contractor'],
  verified: true,
})

/** Complete facts that pass every "Búsqueda general" rule. */
const goodFacts = (): OpportunityFacts => ({
  ...noSalaryFacts(),
  salaryMin: 4000,
  salaryCurrency: 'USD',
  salaryPeriod: 'month',
  salaryType: 'published',
})

const subs = (score: number) =>
  Object.fromEntries(SCORE_CRITERIA.map((c) => [c, { score, reason: 'r' }])) as SubScores

const get = (db: DB, id: number) => db.select().from(opportunities).where(eq(opportunities.id, id)).get()!
const allTasks = (db: DB, id: number) =>
  db.select().from(tasks).where(eq(tasks.opportunityId, id)).orderBy(asc(tasks.id)).all()
const openTasks = (db: DB, id: number) => allTasks(db, id).filter((t) => t.status === 'open')
const openTitles = (db: DB, id: number) => openTasks(db, id).map((t) => t.title).sort()
const openBlockers = (db: DB, id: number) =>
  db.select().from(blockers).where(and(eq(blockers.opportunityId, id), isNull(blockers.resolvedAt)))
    .orderBy(asc(blockers.id)).all()
const activitiesOf = (db: DB, id: number, type?: string) =>
  db.select().from(activities).where(eq(activities.opportunityId, id)).orderBy(asc(activities.id)).all()
    .filter((a) => type === undefined || a.type === type)
const addOtherTask = (db: DB, opportunityId: number, dueAt = NOW, title = 'Llamar a Ana') =>
  db.insert(tasks).values({ opportunityId, title, kind: 'other', assignee: 'agent', dueAt }).returning().get()
const firstRuleId = (db: DB, strategyId: number) => getStrategy(db, strategyId)!.rules[0].id
const discardRule = (field: 'salary_usd_month' | 'seniority', operator: 'lt' | 'eq', value: number | string) => ({
  conditions: [{ field, operator, value }], effect: 'discard' as const, enabled: true, onMissing: 'skip' as const,
})
/** What Task 10's resolveBlocker does with a confirm blocker: approve its rule ("keep it") and requalify. */
function keepDespite(db: DB, blocker: Blocker, now: Date) {
  const opp = get(db, blocker.opportunityId)
  db.update(opportunities).set({ approvedRuleIds: [...opp.approvedRuleIds, blocker.ruleId!] })
    .where(eq(opportunities.id, opp.id)).run()
  db.update(blockers).set({ resolvedAt: now, resolutionNote: 'Mantener' }).where(eq(blockers.id, blocker.id)).run()
  return requalify(db, opp.id, {}, now)
}
const addBlocker = (db: DB, opportunityId: number, description: string) =>
  db.insert(blockers).values({ opportunityId, description, kind: 'manual', resolver: 'me', createdAt: NOW, updatedAt: NOW }).run()
const confirmRuleIds = (db: DB, id: number) =>
  openBlockers(db, id).filter((b) => b.kind === 'approval').map((b) => b.ruleId).sort()

describe('createOpportunity', () => {
  it('reports a duplicate URL despite www., utm params, http and a trailing slash, writing nothing', () => {
    const { db } = setup()
    const a = create(db, { url: 'https://boards.greenhouse.io/nimbus/jobs/123' })
    const r = createOpportunity(db, {
      companyName: 'Otra', title: 'Otro', url: 'http://www.boards.greenhouse.io/nimbus/jobs/123/?utm_source=linkedin',
    }, {}, NOW)
    expect(r).toEqual({ ok: false, duplicateOfId: a.id })
    expect(db.select().from(opportunities).all()).toHaveLength(1)
    expect(listCompanies(db).map((c) => c.name)).toEqual(['Nimbus Labs'])
  })

  it('reports a duplicate by normalized URL even when the keys differ', () => {
    const { db } = setup()
    const a = create(db, { source: 'greenhouse', externalId: '123', url: 'https://nimbus.dev/jobs/123' })
    const r = createOpportunity(db, { companyName: 'Nimbus Labs', title: 'Otro', url: 'https://www.nimbus.dev/jobs/123/' }, {}, NOW)
    expect(r).toEqual({ ok: false, duplicateOfId: a.id })
  })

  it('reports a duplicate for the same source + external id', () => {
    const { db } = setup()
    const a = create(db, { source: 'greenhouse', externalId: '123', url: 'https://a.com/1' })
    const dup = createOpportunity(db, {
      companyName: 'X', title: 'Y', source: 'greenhouse', externalId: '123', url: 'https://b.com/2',
    }, {}, NOW)
    expect(dup).toEqual({ ok: false, duplicateOfId: a.id })
    const other = createOpportunity(db, { companyName: 'X', title: 'Y', source: 'greenhouse', externalId: '124' }, {}, NOW)
    expect(other.ok).toBe(true)
  })

  it('still reports a duplicate of a closed lead', () => {
    const { db } = setup()
    const a = create(db, { url: 'https://nimbus.dev/jobs/9' })
    closeOpportunity(db, a.id, 'rejected', {}, NOW)
    const r = createOpportunity(db, { companyName: 'Nimbus Labs', title: 'Otro', url: 'https://nimbus.dev/jobs/9?ref=x' }, {}, NOW)
    expect(r).toEqual({ ok: false, duplicateOfId: a.id })
  })

  it('creates the lead in Descubierta with the "Calificar" task and a stage_change from null', () => {
    const { db, general } = setup()
    const opp = create(db, { url: 'https://nimbus.dev/jobs/1', description: 'Rol backend' })
    expect(opp).toMatchObject({
      stage: 'discovered', substate: null, status: 'active', strategyId: general.id, source: 'manual',
      kind: 'job', priority: 'medium', normalizedUrl: 'https://nimbus.dev/jobs/1', description: 'Rol backend',
      stageChangedAt: NOW, createdAt: NOW, qualification: null, ruleResult: null,
    })
    expect(openTasks(db, opp.id)).toEqual([
      expect.objectContaining({ title: 'Calificar', kind: 'qualify', assignee: 'me', dueAt: NOW }),
    ])
    const acts = activitiesOf(db, opp.id)
    expect(acts).toHaveLength(1)
    expect(acts[0]).toMatchObject({
      type: 'stage_change', author: 'me', at: NOW, companyId: opp.companyId, data: { from: null, to: 'discovered' },
    })
    expect(openBlockers(db, opp.id)).toEqual([])
  })

  it('uses the first active strategy by default, honors an explicit one and the author', () => {
    const { db, general, nubank } = setup()
    expect(create(db, { title: 'Explícita', strategyId: nubank.id }).strategyId).toBe(nubank.id)
    setStrategyActive(db, general.id, false)
    const r = createOpportunity(db, { companyName: 'Acme', title: 'Data' }, { author: 'agent' }, NOW)
    expect(r.ok && r.opportunity.strategyId).toBe(nubank.id)
    expect(r.ok && activitiesOf(db, r.opportunity.id)[0].author).toBe('agent')
  })

  it('creates in a later stage with its default substate and task; Contratado is won without a task', () => {
    const { db } = setup()
    updateSettings(db, { stageAssignees: { applied: 'agent' } })
    const applied = create(db, { title: 'Aplicada', stage: 'applied' })
    expect(applied).toMatchObject({ stage: 'applied', substate: 'sent', status: 'active' })
    expect(openTasks(db, applied.id)).toEqual([
      expect.objectContaining({ title: 'Hacer seguimiento #1', kind: 'follow_up', assignee: 'agent', dueAt: addDays(NOW, 5) }),
    ])
    expect(activitiesOf(db, applied.id)[0].data).toEqual({ from: null, to: 'applied' })

    const hired = create(db, { title: 'Contratado', stage: 'hired' })
    expect(hired).toMatchObject({ stage: 'hired', substate: 'signed', status: 'won', closedAt: NOW })
    expect(allTasks(db, hired.id)).toEqual([])
  })
})

describe('buildLeadFacts', () => {
  it('maps lead, company and accepted list to rule facts; missing stays null', () => {
    const { db, general } = setup()
    const company = findOrCreateCompany(db, 'Orbital Pay', {
      industry: 'Pagos', isConsultancy: true, reputationRating: 4, reputationReviews: 120,
    })
    const opp = create(db, { companyName: 'Orbital Pay' })
    updateFacts(db, opp.id, { ...goodFacts(), roleType: 'Backend' }, {}, NOW)
    const o = get(db, opp.id)
    expect(buildLeadFacts(o, company, null, NOW)).toEqual({
      days_since_posted: 3, remote_from_country: 'yes', contract_modes: ['contractor'], salary_usd_month: 4000,
      reputation_rating: 4, reputation_reviews: 120, verified_official: true, company_list: 'none',
      company_is_consultancy: true, industry: 'Pagos', role_type: 'Backend', seniority: null, opportunity_kind: 'job',
    })
    const accepted = setCompanyList(db, general.id, company.id, 'excluded')
    expect(buildLeadFacts(o, company, accepted, NOW).company_list).toBe('excluded')
    const suggested = setCompanyList(db, general.id, company.id, 'exception', 'suggested')
    expect(buildLeadFacts(o, company, suggested, NOW).company_list).toBe('none')

    const fresh = create(db, { title: 'Sin datos' })
    expect(buildLeadFacts(fresh, company, null, NOW)).toMatchObject({
      days_since_posted: null, remote_from_country: null, contract_modes: null, salary_usd_month: null,
      verified_official: false,
    })
  })
})

describe('updateFacts and requalify', () => {
  it('missing salary ⇒ blocker "Falta dato: Salario USD/mes" + "Resolver bloqueos", stays in Descubierta', () => {
    const { db, general } = setup()
    const opp = create(db)
    const { opportunity, qualification } = updateFacts(db, opp.id, noSalaryFacts(), {}, NOW)
    expect(qualification.kind).toBe('needs_validation')
    expect(opportunity).toMatchObject({ stage: 'discovered', status: 'active', salaryUsdMonth: null })
    const salaryRule = getStrategy(db, general.id)!.rules.find((r) => r.conditions[0].field === 'salary_usd_month')!
    expect(openBlockers(db, opp.id)).toEqual([expect.objectContaining({
      description: 'Falta dato: Salario USD/mes', kind: 'missing_data', resolver: 'me',
      nextStep: 'Completa el dato en la ficha', ruleId: salaryRule.id, createdAt: NOW,
    })])
    expect(openTitles(db, opp.id)).toEqual(['Calificar', 'Resolver bloqueos'])
    expect(openTasks(db, opp.id).find((t) => t.kind === 'resolve_blockers'))
      .toMatchObject({ assignee: 'me', dueAt: NOW })
  })

  it('complete facts ⇒ Calificada with "Preparar candidatura"', () => {
    const { db } = setup()
    const opp = create(db)
    const { opportunity, qualification } = updateFacts(db, opp.id, goodFacts(), {}, NOW)
    expect(qualification).toEqual({ kind: 'ready', score: null, readyWithoutAsking: false })
    expect(opportunity).toMatchObject({
      stage: 'qualified', status: 'active', salaryUsdMonth: 4000, stageChangedAt: NOW, qualification,
    })
    expect(openTitles(db, opp.id)).toEqual(['Preparar candidatura'])
    expect(allTasks(db, opp.id).find((t) => t.title === 'Calificar')!.status).toBe('cancelled')
    expect(activitiesOf(db, opp.id, 'stage_change').at(-1)!.data).toEqual({ from: 'discovered', to: 'qualified' })
    expect(activitiesOf(db, opp.id, 'qualification')).toHaveLength(1)
  })

  it('supplying the missing data resolves the blocker as "Ya no aplica" and completes "Resolver bloqueos"', () => {
    const { db } = setup()
    const opp = create(db)
    updateFacts(db, opp.id, { ...noSalaryFacts(), contractModes: ['eor'] }, {}, NOW)
    const [blocker] = openBlockers(db, opp.id)
    const { opportunity } = updateFacts(db, opp.id, { salaryMin: 3500, salaryCurrency: 'USD', salaryPeriod: 'month' }, {}, LATER)
    expect(opportunity.stage).toBe('qualified')
    expect(openBlockers(db, opp.id)).toEqual([])
    expect(db.select().from(blockers).where(eq(blockers.id, blocker.id)).get())
      .toMatchObject({ resolvedAt: LATER, resolutionNote: 'Ya no aplica' })
    expect(allTasks(db, opp.id).find((t) => t.kind === 'resolve_blockers'))
      .toMatchObject({ status: 'done', doneAt: LATER })
    expect(openTitles(db, opp.id)).toEqual(['Preparar candidatura'])
  })

  it('posted 30 days ago ⇒ closed as discarded with the rule as note, persisting no blockers', () => {
    const { db } = setup()
    const opp = create(db)
    const { opportunity, qualification } = updateFacts(db, opp.id, { postedAt: subDays(NOW, 30) }, {}, NOW)
    expect(qualification).toMatchObject({ kind: 'discard', reason: 'Si Días desde publicación > 21 → Descartar' })
    expect(opportunity).toMatchObject({
      status: 'closed', closeReason: 'discarded', closeNote: 'Si Días desde publicación > 21 → Descartar', closedAt: NOW,
    })
    expect(openTasks(db, opp.id)).toEqual([])
    expect(db.select().from(blockers).where(eq(blockers.opportunityId, opp.id)).all()).toEqual([])
    expect(activitiesOf(db, opp.id, 'closed')[0].data).toEqual({ reason: 'discarded', stage: 'discovered' })
  })

  it('patches only the given keys, normalizes the salary to USD/month and logs the changed keys', () => {
    const { db } = setup()
    updateSettings(db, { fxRates: { EUR: 1.1 } })
    const opp = create(db)
    updateFacts(db, opp.id, goodFacts(), {}, NOW)
    const r = updateFacts(db, opp.id, { salaryMin: 60000, salaryCurrency: 'EUR', salaryPeriod: 'year', seniority: 'Senior' }, { author: 'agent' }, NOW)
    expect(r.opportunity).toMatchObject({
      salaryUsdMonth: 5500, seniority: 'Senior', remoteFromCountry: 'yes', contractModes: ['contractor'],
    })
    const log = activitiesOf(db, opp.id, 'facts_updated').at(-1)!
    expect(log).toMatchObject({ author: 'agent', data: { changed: ['salaryMin', 'salaryCurrency', 'salaryPeriod', 'seniority'] } })
    expect(log.summary).toBe('Datos actualizados: Salario mínimo, Moneda, Periodo del salario, Seniority')
    expect(updateFacts(db, opp.id, { salaryCurrency: null }, {}, NOW).opportunity.salaryUsdMonth).toBeNull()
  })

  it('stores plan B and ready-without-asking; a low-priority rule lowers priority once, never raising it back', () => {
    const { db, general } = setup()
    findOrCreateCompany(db, 'Lumen Data', { isConsultancy: true, reputationRating: 4 })
    addRule(db, general.id, {
      conditions: [{ field: 'role_type', operator: 'eq', value: 'Soporte' }], effect: 'low_priority', enabled: true, onMissing: 'skip',
    })
    const opp = create(db, { companyName: 'Lumen Data' })
    const { opportunity, qualification } = updateFacts(db, opp.id, { ...goodFacts(), roleType: 'Soporte' }, {}, NOW)
    expect(qualification).toEqual({ kind: 'ready', score: null, readyWithoutAsking: true })
    expect(opportunity).toMatchObject({ planB: true, readyWithoutAsking: true, priority: 'low' })
    expect(updateFacts(db, opp.id, { priority: 'high' }, {}, NOW).opportunity.priority).toBe('high')
    expect(updateFacts(db, opp.id, { roleType: 'Backend' }, {}, NOW).opportunity.priority).toBe('high')
  })

  it('on a closed lead stores the evaluation only: no reopening, blockers or tasks', () => {
    const { db } = setup()
    const opp = create(db)
    closeOpportunity(db, opp.id, 'paused', {}, NOW)
    const { opportunity, qualification } = updateFacts(db, opp.id, { postedAt: subDays(NOW, 2) }, {}, NOW)
    expect(qualification.kind).toBe('needs_validation')
    expect(opportunity).toMatchObject({ status: 'closed', closeReason: 'paused', qualification })
    expect(openBlockers(db, opp.id)).toEqual([])
    expect(openTasks(db, opp.id)).toEqual([])
  })

  it('a pending would-discard confirmation survives an unrelated requalify and keeps the lead active', () => {
    const { db, general } = setup()
    const opp = create(db)
    updateFacts(db, opp.id, goodFacts(), {}, NOW)
    addRule(db, general.id, {
      conditions: [{ field: 'salary_usd_month', operator: 'lt', value: 5000 }], effect: 'discard', enabled: true, onMissing: 'block',
    })
    reevaluateStrategy(db, general.id, {}, NOW)
    const [confirm] = openBlockers(db, opp.id)
    updateFacts(db, opp.id, { remoteNote: 'LatAm' }, {}, LATER)
    expect(requalify(db, opp.id, {}, LATER).kind).toBe('discard')
    expect(get(db, opp.id)).toMatchObject({ status: 'active', stage: 'qualified' })
    expect(openBlockers(db, opp.id).map((b) => b.id)).toEqual([confirm.id])
    expect(openTitles(db, opp.id)).toEqual(['Preparar candidatura', 'Resolver bloqueos'])
  })
})

describe('reevaluateCompany', () => {
  it('a lowered reputation that fires a discard rule leaves a confirm blocker and the lead active', () => {
    const { db, general } = setup()
    const company = findOrCreateCompany(db, 'Nimbus Labs', { reputationRating: 4.5 })
    addRule(db, general.id, {
      conditions: [{ field: 'reputation_rating', operator: 'lt', value: 3 }], effect: 'discard', enabled: true, onMissing: 'skip',
    })
    const opp = create(db)
    updateFacts(db, opp.id, goodFacts(), {}, NOW)
    const preparing = create(db, { title: 'En preparación' })
    updateFacts(db, preparing.id, goodFacts(), {}, NOW)
    moveStage(db, preparing.id, 'preparing', {}, NOW)
    const other = create(db, { companyName: 'Otra', title: 'Ajena' })
    updateFacts(db, other.id, goodFacts(), {}, NOW)

    expect(reevaluateCompany(db, company.id, {}, NOW)).toEqual({ changed: 0, wouldDiscard: 0 })
    updateCompany(db, company.id, { reputationRating: 2.5 })
    expect(reevaluateCompany(db, company.id, {}, LATER)).toEqual({ changed: 1, wouldDiscard: 1 })

    expect(get(db, opp.id)).toMatchObject({ status: 'active', stage: 'qualified' })
    expect(openBlockers(db, opp.id)).toEqual([expect.objectContaining({ kind: 'approval', ruleId: expect.any(String) })])
    expect(openBlockers(db, preparing.id)).toEqual([])
    expect(openBlockers(db, other.id)).toEqual([])
  })
})

describe('closeOpportunity feedback fields', () => {
  it('null clears the stored feedback and hypotheses; leaving them out keeps them', () => {
    const { db } = setup()
    const opp = create(db)
    closeOpportunity(db, opp.id, 'rejected', { companyFeedback: 'Buscan más experiencia', ourHypotheses: 'CV corto' }, NOW)
    reactivateOpportunity(db, opp.id, {}, NOW)
    closeOpportunity(db, opp.id, 'rejected', { note: 'Otra vez' }, NOW)
    expect(get(db, opp.id)).toMatchObject({ companyFeedback: 'Buscan más experiencia', ourHypotheses: 'CV corto', closeNote: 'Otra vez' })
    reactivateOpportunity(db, opp.id, {}, LATER)
    closeOpportunity(db, opp.id, 'rejected', { note: null, companyFeedback: null, ourHypotheses: null }, LATER)
    expect(get(db, opp.id)).toMatchObject({ companyFeedback: null, ourHypotheses: null, closeNote: null })
  })
})

describe('"Por validar" only on active leads', () => {
  it('a won or closed lead with blockers left open is not flagged nor listed as "Por validar"', () => {
    const { db } = setup()
    const won = create(db, { title: 'Ganada', stage: 'offer' })
    addBlocker(db, won.id, 'Falta el contrato firmado')
    moveStage(db, won.id, 'hired', {}, NOW)
    const closed = create(db, { title: 'Cerrada' })
    addBlocker(db, closed.id, 'Falta la banda')
    closeOpportunity(db, closed.id, 'paused', {}, NOW)
    const active = create(db, { title: 'Activa' })
    addBlocker(db, active.id, 'Falta la zona horaria')

    const board = listPipeline(db, { archived: false })
    const flag = (cards: typeof board, id: number) => cards.find((c) => c.id === id)!.flags.needsValidation
    expect(flag(board, won.id)).toBe(false)
    expect(flag(board, active.id)).toBe(true)
    expect(flag(listPipeline(db, { archived: true }), closed.id)).toBe(false)
    expect(listPipeline(db, { archived: false, onlyNeedsValidation: true }).map((c) => c.id)).toEqual([active.id])
    expect(listPipeline(db, { archived: true, onlyNeedsValidation: true })).toEqual([])
  })
})

describe('lead-visible activity of a re-evaluation', () => {
  const causeEntries = (db: DB, id: number) => activitiesOf(db, id, 'reevaluated')

  it('reevaluateStrategy logs one entry on each lead it changed, naming the strategy', () => {
    const { db, general } = setup()
    const opp = create(db, { title: 'Afectada' })
    updateFacts(db, opp.id, goodFacts(), {}, NOW)
    const rich = create(db, { title: 'Rica' })
    updateFacts(db, rich.id, { ...goodFacts(), salaryMin: 6000 }, {}, NOW)
    addRule(db, general.id, discardRule('salary_usd_month', 'lt', 5000))

    reevaluateStrategy(db, general.id, { author: 'agent' }, LATER)
    expect(causeEntries(db, opp.id)).toEqual([expect.objectContaining({
      opportunityId: opp.id, companyId: opp.companyId, author: 'agent', at: LATER,
      summary: 'Reevaluada por un cambio en la estrategia «Búsqueda general»',
      data: expect.objectContaining({ strategyId: general.id, qualificationChanged: true }),
    })])
    expect(causeEntries(db, rich.id)).toEqual([])
    // Nothing changed the second time: no new entry.
    reevaluateStrategy(db, general.id, {}, addDays(LATER, 1))
    expect(causeEntries(db, opp.id)).toHaveLength(1)
  })

  it('reevaluateCompany logs one entry on each lead it changed, naming the company', () => {
    const { db, general } = setup()
    const company = findOrCreateCompany(db, 'Nimbus Labs', { reputationRating: 4.5 })
    addRule(db, general.id, {
      conditions: [{ field: 'reputation_rating', operator: 'lt', value: 3 }], effect: 'discard', enabled: true, onMissing: 'skip',
    })
    const opp = create(db)
    updateFacts(db, opp.id, goodFacts(), {}, NOW)
    updateCompany(db, company.id, { reputationRating: 2.5 })
    reevaluateCompany(db, company.id, {}, LATER)
    expect(causeEntries(db, opp.id)).toEqual([expect.objectContaining({
      opportunityId: opp.id, summary: 'Reevaluada por un cambio en la empresa «Nimbus Labs»',
      data: expect.objectContaining({ companyId: company.id, blockersOpened: [expect.stringContaining('la descartaría')] }),
    })])
  })
})

describe('setScores', () => {
  it('stores sub-scores, adds rule points to the score and discards below the threshold', () => {
    const { db, general } = setup()
    addRule(db, general.id, {
      conditions: [{ field: 'seniority', operator: 'eq', value: 'Senior' }], effect: 'points', points: 10, enabled: true, onMissing: 'skip',
    })
    const opp = create(db)
    updateFacts(db, opp.id, { ...goodFacts(), seniority: 'Senior' }, {}, NOW)
    const r = setScores(db, opp.id, subs(55), {}, NOW)
    expect(r.qualification).toEqual({ kind: 'ready', score: 65, readyWithoutAsking: false })
    expect(r.opportunity).toMatchObject({ score: 65, subScores: subs(55), status: 'active' })
    expect(activitiesOf(db, opp.id, 'scores_updated')).toHaveLength(1)

    const low = setScores(db, opp.id, subs(40), {}, LATER)
    expect(low.opportunity).toMatchObject({ status: 'closed', closeReason: 'discarded', closeNote: 'Puntaje 50 < umbral 60' })
  })
})

describe('reevaluateStrategy', () => {
  it('a stricter rule does not close leads: wouldDiscard 1 and a confirmation blocker', () => {
    const { db, general } = setup()
    const opp = create(db, { title: 'Afectada' })
    updateFacts(db, opp.id, goodFacts(), {}, NOW)
    const rich = create(db, { title: 'Rica' })
    updateFacts(db, rich.id, { ...goodFacts(), salaryMin: 6000 }, {}, NOW)
    const preparing = create(db, { title: 'En preparación' })
    updateFacts(db, preparing.id, goodFacts(), {}, NOW)
    moveStage(db, preparing.id, 'preparing', {}, NOW)

    const rule = addRule(db, general.id, {
      conditions: [{ field: 'salary_usd_month', operator: 'lt', value: 5000 }], effect: 'discard', enabled: true, onMissing: 'block',
    })
    expect(reevaluateStrategy(db, general.id, {}, LATER)).toEqual({ changed: 1, wouldDiscard: 1 })

    expect(get(db, opp.id)).toMatchObject({ status: 'active', stage: 'qualified' })
    expect(openBlockers(db, opp.id)).toEqual([expect.objectContaining({
      kind: 'approval', ruleId: rule.id, resolver: 'me', nextStep: 'Aprueba o descarta',
      description: 'La regla «Si Salario USD/mes < 5000 → Descartar» la descartaría — confirma',
    })])
    expect(openTitles(db, opp.id)).toEqual(['Preparar candidatura', 'Resolver bloqueos'])
    expect(openBlockers(db, rich.id)).toEqual([])
    expect(get(db, preparing.id).qualification!.kind).toBe('ready')
    expect(openBlockers(db, preparing.id)).toEqual([])
  })

  it('a raised threshold yields a "threshold" confirmation blocker', () => {
    const { db, general } = setup()
    const opp = create(db)
    updateFacts(db, opp.id, goodFacts(), {}, NOW)
    setScores(db, opp.id, subs(65), {}, NOW)
    updateStrategy(db, general.id, { threshold: 70 })
    expect(reevaluateStrategy(db, general.id, {}, NOW)).toEqual({ changed: 1, wouldDiscard: 1 })
    expect(get(db, opp.id).status).toBe('active')
    expect(openBlockers(db, opp.id)).toEqual([expect.objectContaining({
      kind: 'approval', ruleId: 'threshold', description: 'El puntaje la descartaría (Puntaje 65 < umbral 70) — confirma',
    })])
  })

  it('two discarding rules get one confirm blocker each; keeping it for one leaves the other pending', () => {
    const { db, general } = setup()
    const opp = create(db)
    updateFacts(db, opp.id, { ...goodFacts(), seniority: 'Junior' }, {}, NOW)
    const a = addRule(db, general.id, discardRule('salary_usd_month', 'lt', 5000))
    const b = addRule(db, general.id, discardRule('seniority', 'eq', 'Junior'))
    expect(reevaluateStrategy(db, general.id, {}, NOW)).toEqual({ changed: 1, wouldDiscard: 1 })
    expect(confirmRuleIds(db, opp.id)).toEqual([a.id, b.id].sort())
    expect(openBlockers(db, opp.id).find((x) => x.ruleId === b.id)!.description)
      .toBe('La regla «Si Seniority = Junior → Descartar» la descartaría — confirma')

    const pendingB = openBlockers(db, opp.id).find((x) => x.ruleId === b.id)!
    expect(keepDespite(db, openBlockers(db, opp.id).find((x) => x.ruleId === a.id)!, LATER).kind).toBe('discard')
    expect(get(db, opp.id)).toMatchObject({ status: 'active', stage: 'qualified' })
    expect(openBlockers(db, opp.id).map((x) => x.id)).toEqual([pendingB.id])

    expect(keepDespite(db, pendingB, LATER).kind).toBe('ready')
    expect(get(db, opp.id).status).toBe('active')
    expect(openBlockers(db, opp.id)).toEqual([])
    expect(openTitles(db, opp.id)).toEqual(['Preparar candidatura'])
  })

  it('a fact update that adds a second culprit to a pending confirmation keeps the lead and adds its blocker', () => {
    const { db, general } = setup()
    const opp = create(db)
    updateFacts(db, opp.id, goodFacts(), {}, NOW)
    const a = addRule(db, general.id, discardRule('salary_usd_month', 'lt', 5000))
    const b = addRule(db, general.id, discardRule('seniority', 'eq', 'Junior'))
    reevaluateStrategy(db, general.id, {}, NOW)
    expect(confirmRuleIds(db, opp.id)).toEqual([a.id])

    const { opportunity } = updateFacts(db, opp.id, { seniority: 'Junior' }, {}, LATER)
    expect(opportunity.status).toBe('active')
    expect(confirmRuleIds(db, opp.id)).toEqual([a.id, b.id].sort())

    updateFacts(db, opp.id, { seniority: 'Senior' }, {}, LATER)
    expect(confirmRuleIds(db, opp.id)).toEqual([a.id])
    expect(db.select().from(blockers).where(eq(blockers.ruleId, b.id)).get())
      .toMatchObject({ resolvedAt: LATER, resolutionNote: 'Ya no aplica' })
  })

  it('a score below the threshold alongside a discarding rule is a culprit too', () => {
    const { db, general } = setup()
    updateStrategy(db, general.id, { threshold: 40 })
    const opp = create(db)
    updateFacts(db, opp.id, goodFacts(), {}, NOW)
    setScores(db, opp.id, subs(50), {}, NOW)
    const a = addRule(db, general.id, discardRule('salary_usd_month', 'lt', 5000))
    updateStrategy(db, general.id, { threshold: 70 })
    reevaluateStrategy(db, general.id, {}, NOW)
    expect(confirmRuleIds(db, opp.id)).toEqual([a.id, 'threshold'].sort())
    expect(openBlockers(db, opp.id).find((x) => x.ruleId === 'threshold')!.description)
      .toBe('El puntaje la descartaría (Puntaje 50 < umbral 70) — confirma')

    keepDespite(db, openBlockers(db, opp.id).find((x) => x.ruleId === a.id)!, LATER)
    expect(get(db, opp.id).status).toBe('active')
    expect(confirmRuleIds(db, opp.id)).toEqual(['threshold'])
  })

  describe('a pending threshold confirmation behind a validation blocker', () => {
    /** Qualified lead, score 65, threshold raised to 70 ⇒ open "threshold" confirm; then verified = false. */
    function maskedThreshold() {
      const { db, general } = setup()
      const opp = create(db)
      updateFacts(db, opp.id, goodFacts(), {}, NOW)
      setScores(db, opp.id, subs(65), {}, NOW)
      updateStrategy(db, general.id, { threshold: 70 })
      reevaluateStrategy(db, general.id, {}, NOW)
      const [confirm] = openBlockers(db, opp.id)
      expect(confirm).toMatchObject({ kind: 'approval', ruleId: 'threshold' })
      const { opportunity, qualification } = updateFacts(db, opp.id, { verified: false }, {}, addDays(NOW, 1))
      expect(qualification.kind).toBe('needs_validation')
      expect(opportunity.status).toBe('active')
      expect(openBlockers(db, opp.id).map((b) => b.kind).sort()).toEqual(['approval', 'validation'])
      expect(openBlockers(db, opp.id).find((b) => b.kind === 'approval')!.id).toBe(confirm.id)
      return { db, opp, confirm }
    }

    it('stays open while hidden, so clearing the validation by facts does not close the lead', () => {
      const { db, opp, confirm } = maskedThreshold()
      const { opportunity, qualification } = updateFacts(db, opp.id, { verified: true }, {}, LATER)
      expect(qualification).toMatchObject({ kind: 'discard', reason: 'Puntaje 65 < umbral 70' })
      expect(opportunity).toMatchObject({ status: 'active', stage: 'qualified' })
      expect(openBlockers(db, opp.id).map((b) => b.id)).toEqual([confirm.id])
    })

    it('stays open when the validation blocker is resolved the Task 10 way', () => {
      const { db, opp, confirm } = maskedThreshold()
      const validation = openBlockers(db, opp.id).find((b) => b.kind === 'validation')!
      expect(keepDespite(db, validation, LATER).kind).toBe('discard')
      expect(get(db, opp.id)).toMatchObject({ status: 'active', stage: 'qualified' })
      expect(openBlockers(db, opp.id).map((b) => b.id)).toEqual([confirm.id])
    })

    it('is resolved as "Ya no aplica" once the score no longer falls below the threshold', () => {
      const { db, opp, confirm } = maskedThreshold()
      setScores(db, opp.id, subs(80), {}, LATER)
      expect(db.select().from(blockers).where(eq(blockers.id, confirm.id)).get())
        .toMatchObject({ resolvedAt: LATER, resolutionNote: 'Ya no aplica' })
      expect(get(db, opp.id).status).toBe('active')
    })
  })

  it('re-evaluating unchanged leads logs no new qualification activity', () => {
    const { db, general } = setup()
    const a = create(db, { title: 'A' })
    const b = create(db, { title: 'B' })
    updateFacts(db, a.id, goodFacts(), {}, NOW)
    updateFacts(db, b.id, { postedAt: subDays(NOW, 1) }, {}, NOW)
    const count = () => db.select().from(activities).where(eq(activities.type, 'qualification')).all().length
    const before = count()
    expect(reevaluateStrategy(db, general.id, {}, LATER)).toEqual({ changed: 0, wouldDiscard: 0 })
    expect(count()).toBe(before)
  })
})

describe('moveStage', () => {
  it('cancels the previous default tasks, keeps "other" tasks and creates the new default task', () => {
    const { db } = setup()
    const opp = create(db)
    const other = addOtherTask(db, opp.id)
    const moved = moveStage(db, opp.id, 'qualified', {}, LATER)
    expect(moved).toMatchObject({ stage: 'qualified', substate: null, stageChangedAt: LATER })
    expect(allTasks(db, opp.id).find((t) => t.title === 'Calificar')!.status).toBe('cancelled')
    expect(openTitles(db, opp.id)).toEqual(['Llamar a Ana', 'Preparar candidatura'])
    expect(openTasks(db, opp.id).find((t) => t.id === other.id)).toBeDefined()
    expect(activitiesOf(db, opp.id, 'stage_change').at(-1)).toMatchObject({
      data: { from: 'discovered', to: 'qualified' }, at: LATER, author: 'me',
    })

    moveStage(db, opp.id, 'applied', {}, LATER)
    expect(get(db, opp.id).substate).toBe('sent')
    expect(openTasks(db, opp.id).find((t) => t.kind === 'follow_up'))
      .toMatchObject({ title: 'Hacer seguimiento #1', dueAt: addDays(LATER, 5) })

    const custom = { title: 'Enviar prueba', kind: 'other' as const, assignee: 'me' as const, dueAt: addDays(LATER, 3) }
    moveStage(db, opp.id, 'interviewing', { substate: 'technical_test', task: custom, author: 'agent' }, LATER)
    expect(get(db, opp.id)).toMatchObject({ stage: 'interviewing', substate: 'technical_test' })
    expect(openTitles(db, opp.id)).toEqual(['Enviar prueba', 'Llamar a Ana'])
    expect(activitiesOf(db, opp.id, 'stage_change').at(-1)!.author).toBe('agent')

    moveStage(db, opp.id, 'screening', {}, LATER)
    expect(get(db, opp.id)).toMatchObject({ stage: 'screening', substate: null })
  })

  it('rejects the same stage, a substate of another stage and non-active leads', () => {
    const { db } = setup()
    const opp = create(db)
    expect(() => moveStage(db, opp.id, 'discovered', {}, NOW)).toThrow()
    expect(() => moveStage(db, opp.id, 'applied', { substate: 'onboarding' }, NOW)).toThrow()
    expect(() => moveStage(db, opp.id, 'qualified', { substate: 'sent' }, NOW)).toThrow()
    expect(get(db, opp.id).stage).toBe('discovered')
    closeOpportunity(db, opp.id, 'paused', {}, NOW)
    expect(() => moveStage(db, opp.id, 'qualified', {}, NOW)).toThrow()
  })

  it('task: null with no remaining open task throws "Define la siguiente tarea" and changes nothing', () => {
    const { db } = setup()
    const opp = create(db)
    expect(() => moveStage(db, opp.id, 'qualified', { task: null }, NOW)).toThrow('Define la siguiente tarea')
    expect(get(db, opp.id).stage).toBe('discovered')
    expect(openTitles(db, opp.id)).toEqual(['Calificar'])

    addOtherTask(db, opp.id)
    moveStage(db, opp.id, 'qualified', { task: null }, NOW)
    expect(openTitles(db, opp.id)).toEqual(['Llamar a Ana'])
  })

  it('Contratado ⇒ won with no new task', () => {
    const { db } = setup()
    const opp = create(db)
    moveStage(db, opp.id, 'offer', {}, NOW)
    const won = moveStage(db, opp.id, 'hired', {}, LATER)
    expect(won).toMatchObject({ stage: 'hired', status: 'won', substate: 'signed', closedAt: LATER })
    expect(openTasks(db, opp.id)).toEqual([])
    expect(() => moveStage(db, opp.id, 'offer', {}, LATER)).toThrow()
  })
})

describe('setSubstate', () => {
  it('sets a substate of the current stage with evidence, on active and won leads', () => {
    const { db } = setup()
    const opp = create(db, { stage: 'applied' })
    const r = setSubstate(db, opp.id, 'ack_role', { evidence: 'Correo de Ana: "revisando tu perfil"' }, LATER)
    expect(r.substate).toBe('ack_role')
    expect(activitiesOf(db, opp.id, 'substate_change')[0]).toMatchObject({
      evidence: 'Correo de Ana: "revisando tu perfil"', data: { from: 'sent', to: 'ack_role' }, at: LATER,
    })
    expect(() => setSubstate(db, opp.id, 'onboarding', {}, NOW)).toThrow()

    moveStage(db, opp.id, 'hired', {}, NOW)
    expect(setSubstate(db, opp.id, 'onboarding', {}, NOW).substate).toBe('onboarding')

    const closed = create(db, { title: 'Cerrada', stage: 'applied' })
    closeOpportunity(db, closed.id, 'rejected', {}, NOW)
    expect(() => setSubstate(db, closed.id, 'ack_generic', {}, NOW)).toThrow()
  })
})

describe('closeOpportunity and reactivateOpportunity', () => {
  it('closing cancels every open task and moves the lead to the archive', () => {
    const { db } = setup()
    const opp = create(db)
    addOtherTask(db, opp.id)
    const reactivateAt = addDays(NOW, 90)
    const closed = closeOpportunity(db, opp.id, 'rejected', {
      note: 'No pasó el filtro', companyFeedback: 'Buscan más experiencia en Go', ourHypotheses: 'CV genérico',
      doNotReapply: true, reactivateAt,
    }, NOW)
    expect(closed).toMatchObject({
      status: 'closed', closeReason: 'rejected', closeNote: 'No pasó el filtro', companyFeedback: 'Buscan más experiencia en Go',
      ourHypotheses: 'CV genérico', doNotReapply: true, reactivateAt, closedAt: NOW,
    })
    expect(openTasks(db, opp.id)).toEqual([])
    expect(allTasks(db, opp.id).every((t) => t.status === 'cancelled')).toBe(true)
    expect(listPipeline(db, { archived: true }).map((c) => c.id)).toEqual([opp.id])
    expect(listPipeline(db, { archived: false })).toEqual([])
    expect(activitiesOf(db, opp.id, 'closed')[0].data).toEqual({ reason: 'rejected', stage: 'discovered' })
    expect(() => closeOpportunity(db, opp.id, 'paused', {}, NOW)).toThrow()
  })

  it('reactivating returns to its stage with the default task, keeping feedback', () => {
    const { db } = setup()
    const opp = create(db)
    moveStage(db, opp.id, 'qualified', {}, NOW)
    closeOpportunity(db, opp.id, 'paused', { note: 'Pausa', companyFeedback: 'f', doNotReapply: true, reactivateAt: LATER }, NOW)
    const r = reactivateOpportunity(db, opp.id, {}, LATER)
    expect(r).toMatchObject({
      status: 'active', stage: 'qualified', closeReason: null, closeNote: null, closedAt: null, reactivateAt: null,
      companyFeedback: 'f', doNotReapply: true, stageChangedAt: LATER, approvedRuleIds: [],
    })
    expect(openTasks(db, opp.id)).toEqual([expect.objectContaining({ title: 'Preparar candidatura', dueAt: LATER })])
    expect(activitiesOf(db, opp.id, 'reactivated')).toHaveLength(1)
    expect(listPipeline(db, { archived: false }).map((c) => c.id)).toEqual([opp.id])
    expect(() => reactivateOpportunity(db, opp.id, {}, LATER)).toThrow()
  })

  it('reactivating a rule-discarded lead approves the rule so the next updateFacts keeps it', () => {
    const { db, general } = setup()
    const opp = create(db)
    updateFacts(db, opp.id, { ...goodFacts(), postedAt: subDays(NOW, 30) }, {}, NOW)
    expect(get(db, opp.id).status).toBe('closed')
    const r = reactivateOpportunity(db, opp.id, {}, NOW)
    expect(r.approvedRuleIds).toEqual([firstRuleId(db, general.id)])
    expect(openTitles(db, opp.id)).toEqual(['Calificar'])
    const { opportunity, qualification } = updateFacts(db, opp.id, { remoteNote: 'LatAm' }, {}, LATER)
    expect(qualification.kind).toBe('ready')
    expect(opportunity).toMatchObject({ status: 'active', stage: 'qualified' })
  })

  it('reactivating a rule-discarded lead whose score is also below the threshold approves both', () => {
    const { db, general } = setup()
    const opp = create(db)
    setScores(db, opp.id, subs(50), {}, NOW)
    updateFacts(db, opp.id, { ...goodFacts(), postedAt: subDays(NOW, 30) }, {}, NOW)
    expect(get(db, opp.id)).toMatchObject({
      status: 'closed', closeReason: 'discarded', closeNote: 'Si Días desde publicación > 21 → Descartar', score: 50,
    })
    expect(reactivateOpportunity(db, opp.id, {}, NOW).approvedRuleIds).toEqual([firstRuleId(db, general.id), 'threshold'])
    const { opportunity, qualification } = updateFacts(db, opp.id, { remoteNote: 'LatAm' }, {}, LATER)
    expect(opportunity.status).toBe('active')
    expect(qualification).toEqual({ kind: 'ready', score: 50, readyWithoutAsking: false })
  })

  it('reactivating a lead discarded by the threshold approves "threshold"', () => {
    const { db } = setup()
    const opp = create(db)
    updateFacts(db, opp.id, goodFacts(), {}, NOW)
    setScores(db, opp.id, subs(40), {}, NOW)
    expect(get(db, opp.id).closeReason).toBe('discarded')
    expect(reactivateOpportunity(db, opp.id, {}, NOW).approvedRuleIds).toEqual(['threshold'])
    const r = setScores(db, opp.id, subs(30), {}, LATER)
    expect(r.opportunity).toMatchObject({ status: 'active', score: 30 })
    expect(r.qualification).toEqual({ kind: 'ready', score: 30, readyWithoutAsking: false })
  })
})

describe('listPipeline', () => {
  it('lists the board (active + won) or the archive, with filters and the earliest open task', () => {
    const { db, nubank } = setup()
    const a = create(db, { title: 'A' })
    addOtherTask(db, a.id, subDays(NOW, 1))
    const b = create(db, { title: 'B' })
    updateFacts(db, b.id, { ...goodFacts(), priority: 'high' }, {}, NOW)
    const c = create(db, { title: 'C' })
    closeOpportunity(db, c.id, 'rejected', { companyFeedback: 'f' }, NOW)
    create(db, { title: 'D', stage: 'hired' })
    const e = create(db, { title: 'E', strategyId: nubank.id, kind: 'project' })
    updateFacts(db, e.id, { postedAt: subDays(NOW, 1) }, {}, NOW)

    const board = listPipeline(db, { archived: false })
    expect(board.map((x) => x.title)).toEqual(['B', 'A', 'E', 'D'])
    const [cardB, cardA, cardE, cardD] = board
    expect(cardA.nextTask).toEqual({ id: expect.any(Number), title: 'Llamar a Ana', dueAt: subDays(NOW, 1), assignee: 'agent' })
    expect(cardB).toMatchObject({
      companyName: 'Nimbus Labs', stage: 'qualified', status: 'active', priority: 'high', strategyName: 'Búsqueda general',
      salaryUsdMonth: 4000, score: null, openBlockers: 0, kind: 'job',
      nextTask: expect.objectContaining({ title: 'Preparar candidatura' }),
      flags: { verified: true, needsValidation: false, readyToApply: true, readyWithoutAsking: false, planB: false, fraud: false },
    })
    expect(cardE).toMatchObject({ strategyName: 'Nubank', openBlockers: 4, flags: expect.objectContaining({ needsValidation: true, readyToApply: false }) })
    expect(cardD).toMatchObject({ status: 'won', stage: 'hired', nextTask: null })

    const archive = listPipeline(db, { archived: true })
    expect(archive).toEqual([expect.objectContaining({ id: c.id, closeReason: 'rejected', companyFeedback: 'f', closedAt: NOW })])
    expect(listPipeline(db, { archived: false, strategyId: nubank.id }).map((x) => x.title)).toEqual(['E'])
    expect(listPipeline(db, { archived: false, priority: 'high' }).map((x) => x.title)).toEqual(['B'])
    expect(listPipeline(db, { archived: false, onlyNeedsValidation: true }).map((x) => x.title)).toEqual(['E'])
    expect(listPipeline(db, { archived: false, kind: 'project' }).map((x) => x.title)).toEqual(['E'])
  })
})

describe('getOpportunityDetail', () => {
  it('returns null for a missing id', () => {
    const { db } = setup()
    expect(getOpportunityDetail(db, 9999)).toBeNull()
  })

  it('gathers company, list, strategy, rules, blockers, tasks, contacts and the log (newest first)', () => {
    const { db, general } = setup()
    const company = findOrCreateCompany(db, 'Orbital Pay')
    setCompanyList(db, general.id, company.id, 'included')
    const opp = create(db, { companyName: 'Orbital Pay' })
    updateFacts(db, opp.id, { postedAt: subDays(NOW, 2) }, {}, NOW)
    updateFacts(db, opp.id, { remoteFromCountry: 'yes' }, {}, LATER)
    const contact = db.insert(contacts).values({ companyId: company.id, name: 'Ana' }).returning().get()
    db.insert(opportunityContacts).values({ opportunityId: opp.id, contactId: contact.id }).run()

    const d = getOpportunityDetail(db, opp.id)!
    expect(d.opportunity.id).toBe(opp.id)
    expect(d.company.name).toBe('Orbital Pay')
    expect(d.companyList).toMatchObject({ list: 'included', status: 'accepted' })
    expect(d.strategy).toMatchObject({ id: general.id, name: 'Búsqueda general' })
    expect(d.strategy!.rules).toHaveLength(11)
    expect(d.firedRules).toEqual([expect.objectContaining({ effect: 'needs_validation' })])
    expect(d.blockers.map((b) => [b.description, b.resolvedAt])).toEqual([
      ['Verificar en sitio oficial o ATS', null],
      ['Falta dato: Modalidades', null],
      ['Falta dato: Salario USD/mes', null],
      ['Falta dato: Remoto desde tu país', LATER],
    ])
    expect(d.tasks.map((t) => [t.title, t.status])).toEqual([['Calificar', 'open'], ['Resolver bloqueos', 'open']])
    expect(d.contacts.map((c) => c.name)).toEqual(['Ana'])
    expect(d.applications).toEqual([])
    expect(d.offer).toBeNull()
    expect(d.documents).toEqual([])
    expect(d.activities.slice(0, 2).map((a) => [a.type, a.at])).toEqual([['qualification', LATER], ['facts_updated', LATER]])
    expect(d.activities.at(-1)).toMatchObject({ type: 'stage_change', data: { from: null, to: 'discovered' } })
    expect(d.activities.map((a) => a.at.getTime())).toEqual([...d.activities.map((a) => a.at.getTime())].sort((x, y) => y - x))
  })
})

describe('invariants', () => {
  it('every active lead keeps an open task after a mixed sequence', () => {
    const { db, general } = setup()
    const [a, b, c, d, e, f] = ['A', 'B', 'C', 'D', 'E', 'F'].map((title) => create(db, { title }).id)
    updateFacts(db, a, goodFacts(), {}, NOW)
    updateFacts(db, b, { postedAt: subDays(NOW, 2) }, {}, NOW)
    updateFacts(db, c, { ...goodFacts(), postedAt: subDays(NOW, 40) }, {}, NOW)
    moveStage(db, a, 'preparing', {}, NOW)
    moveStage(db, a, 'applied', {}, NOW)
    moveStage(db, d, 'screening', {}, NOW)
    moveStage(db, d, 'qualified', {}, NOW)
    closeOpportunity(db, e, 'paused', {}, NOW)
    reactivateOpportunity(db, e, {}, LATER)
    reactivateOpportunity(db, c, {}, LATER)
    updateFacts(db, b, goodFacts(), {}, LATER)
    setScores(db, f, subs(90), {}, LATER)
    addRule(db, general.id, {
      conditions: [{ field: 'salary_usd_month', operator: 'lt', value: 10000 }], effect: 'discard', enabled: true, onMissing: 'block',
    })
    reevaluateStrategy(db, general.id, {}, LATER)
    updateFacts(db, b, { remoteNote: 'LatAm' }, {}, LATER)
    updateFacts(db, d, goodFacts(), {}, LATER)
    moveStage(db, f, 'hired', {}, LATER)

    const active = db.select().from(opportunities).where(eq(opportunities.status, 'active')).all()
    expect(active.length).toBeGreaterThanOrEqual(4)
    for (const o of active) expect(openTasks(db, o.id).length, o.title).toBeGreaterThan(0)
  })

  it('exports nothing that deletes or removes (the module and its sibling helpers)', () => {
    const names = [repo, taskHelpers, views].flatMap((m) => Object.keys(m))
    expect(names).toContain('createOpportunity')
    expect(names.filter((k) => /delete|remove/i.test(k))).toEqual([])
  })
})
