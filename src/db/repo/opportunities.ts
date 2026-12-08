import { and, asc, eq, inArray, or, type SQL } from 'drizzle-orm'
import { opportunityKey } from '../../domain/key'
import { toUsdMonth } from '../../domain/money'
import {
  CLOSE_REASON_LABELS, STAGE_LABELS, SUBSTATES, SUBSTATE_LABELS,
  type CloseReason, type OpportunityKind, type Stage, type Substate, type TaskDraft,
} from '../../domain/pipeline'
import { DEFAULT_THRESHOLD, type Qualification, type SubScores } from '../../domain/qualification'
import { ruleOutcomeMode } from '../../domain/rule-scope'
import type { RuleBlocker, RuleResult } from '../../domain/rules'
import { normalizeUrl } from '../../domain/url'
import type { DB } from '../client'
import { blockers, companies, offers, opportunities, strategies } from '../schema'
import type { Blocker, NewOpportunity, Opportunity } from '../schema'
import { leadRefs, logActivity, type ActivityAuthor, type AuthorOpts } from './activities'
import { findOrCreateCompany } from './companies'
import {
  atomically, completeResolveTasks, insertTask, loadOpportunity, openBlockersOf, openTasksOf, setTaskStatus,
  stageTask, syncBlockerTasks,
} from './opportunity-tasks'
import { THRESHOLD, evaluateOpportunity, usdMonthOf } from './opportunity-evaluation'
import { getSettings } from './settings'

export { ensureStageTask, hasOpenTask, syncBlockerTasks } from './opportunity-tasks'
export { buildLeadFacts } from './opportunity-evaluation'
export { getOpportunityDetail, listPipeline } from './opportunity-views'
export type { ActivityAuthor } from './activities'
export type { OpportunityDetail, PipelineCard, PipelineFilter } from './opportunity-views'

function substatesOf(stage: Stage): readonly Substate[] {
  return stage in SUBSTATES ? SUBSTATES[stage as keyof typeof SUBSTATES] : []
}

// ---------------------------------------------------------------- creation

export type CreateOpportunityInput = {
  companyName: string
  title: string
  url?: string
  source?: string
  externalId?: string
  description?: string
  strategyId?: number
  kind?: OpportunityKind
  stage?: Stage
}

export type CreateOpportunityResult =
  | { ok: true; opportunity: Opportunity }
  | { ok: false; duplicateOfId: number }

function firstActiveStrategyId(db: DB): number | null {
  return db.select({ id: strategies.id }).from(strategies)
    .where(eq(strategies.active, true)).orderBy(asc(strategies.id)).get()?.id ?? null
}

/**
 * Creates a lead with its stage default task, or reports the existing lead (any status) with the
 * same key or normalized URL without writing anything. Rules are not evaluated until updateFacts.
 */
export function createOpportunity(
  db: DB,
  input: CreateOpportunityInput,
  opts: AuthorOpts = {},
  now = new Date(),
): CreateOpportunityResult {
  const source = input.source ?? 'manual'
  const url = input.url?.trim() || null
  const normalizedUrl = url ? normalizeUrl(url) : null
  const key = opportunityKey({
    source, externalId: input.externalId, url, companyName: input.companyName, title: input.title,
  })
  return atomically<CreateOpportunityResult>(db, () => {
    const sameKey = eq(opportunities.key, key)
    const duplicate = db.select({ id: opportunities.id }).from(opportunities)
      .where(normalizedUrl ? or(sameKey, eq(opportunities.normalizedUrl, normalizedUrl)) : sameKey)
      .orderBy(asc(opportunities.id)).get()
    if (duplicate) return { ok: false, duplicateOfId: duplicate.id }

    const company = findOrCreateCompany(db, input.companyName)
    const stage = input.stage ?? 'discovered'
    const won = stage === 'hired'
    const opportunity = db.insert(opportunities).values({
      companyId: company.id,
      strategyId: input.strategyId ?? firstActiveStrategyId(db),
      title: input.title.trim(),
      kind: input.kind ?? 'job',
      url,
      normalizedUrl,
      key,
      source,
      externalId: input.externalId ?? null,
      description: input.description ?? null,
      stage,
      substate: substatesOf(stage).at(0) ?? null,
      status: won ? 'won' : 'active',
      stageChangedAt: now,
      closedAt: won ? now : null,
      createdAt: now,
      updatedAt: now,
    }).returning().get()
    logActivity(db, {
      ...leadRefs(opportunity),
      type: 'stage_change',
      author: opts.author ?? 'me',
      summary: `Creada en ${STAGE_LABELS[stage]}`,
      data: { from: null, to: stage },
    }, now)
    const draft = won ? null : stageTask(getSettings(db), stage, now)
    if (draft) insertTask(db, opportunity.id, draft, now)
    return { ok: true, opportunity }
  })
}

// ---------------------------------------------------------------- facts, rules and qualification

/** Editable lead facts, with the Spanish labels used in the log. */
export const FACT_LABELS = {
  postedAt: 'Fecha de publicación',
  verified: 'Verificada',
  verifiedUrl: 'URL de verificación',
  remoteFromCountry: 'Remoto desde tu país',
  remoteNote: 'Nota sobre remoto',
  contractModes: 'Modalidades',
  salaryMin: 'Salario mínimo',
  salaryMax: 'Salario máximo',
  salaryCurrency: 'Moneda',
  salaryPeriod: 'Periodo del salario',
  salaryType: 'Tipo de salario',
  seniority: 'Seniority',
  roleType: 'Tipo de rol',
  requiredSkills: 'Habilidades requeridas',
  kind: 'Tipo de oportunidad',
  description: 'Descripción',
  priority: 'Prioridad',
  fraudFlag: 'Posible fraude',
} satisfies Partial<Record<keyof Opportunity, string>>

export type FactKey = keyof typeof FACT_LABELS
export type OpportunityFacts = Partial<Pick<Opportunity, FactKey>>

const FACT_KEYS = Object.keys(FACT_LABELS) as FactKey[]
const SALARY_KEYS: readonly FactKey[] = ['salaryMin', 'salaryMax', 'salaryCurrency', 'salaryPeriod', 'salaryType']

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export type QualifiedOpportunity = { opportunity: Opportunity; qualification: Qualification }

/**
 * Patches the given facts (USD/month recomputed when a salary field changes), logs them and
 * requalifies the lead. On closed or won leads only the evaluation is stored.
 */
export function updateFacts(
  db: DB,
  id: number,
  facts: OpportunityFacts,
  opts: AuthorOpts = {},
  now = new Date(),
): QualifiedOpportunity {
  const author = opts.author ?? 'me'
  return atomically(db, () => {
    const opp = loadOpportunity(db, id)
    const given = FACT_KEYS.filter((k) => facts[k] !== undefined)
    const patch = Object.fromEntries(given.map((k) => [k, facts[k]])) as OpportunityFacts
    const changed = given.filter((k) => !sameValue(opp[k], facts[k]))

    const set: Partial<NewOpportunity> = { ...patch, updatedAt: now }
    if (given.some((k) => SALARY_KEYS.includes(k))) {
      set.salaryUsdMonth = usdMonthOf(getSettings(db), { ...opp, ...patch })
    }
    db.update(opportunities).set(set).where(eq(opportunities.id, id)).run()
    logActivity(db, {
      ...leadRefs(opp),
      type: 'facts_updated',
      author,
      summary: changed.length > 0
        ? `Datos actualizados: ${changed.map((k) => FACT_LABELS[k]).join(', ')}`
        : 'Datos revisados sin cambios',
      data: { changed },
    }, now)

    const { qualification } = runRequalify(db, id, { author }, now)
    return { opportunity: loadOpportunity(db, id), qualification }
  })
}

export type FactsPreview = { salaryUsdMonth: number | null; ruleResult: RuleResult; qualification: Qualification }

/** What updateFacts would conclude, evaluated on the loaded row in memory: nothing is written. */
export function previewFacts(db: DB, id: number, facts: OpportunityFacts, now = new Date()): FactsPreview {
  const opp = loadOpportunity(db, id)
  const given = FACT_KEYS.filter((k) => facts[k] !== undefined)
  const patched: Opportunity = { ...opp, ...Object.fromEntries(given.map((k) => [k, facts[k]])) }
  if (given.some((k) => SALARY_KEYS.includes(k))) patched.salaryUsdMonth = usdMonthOf(getSettings(db), patched)
  const { result, qualification } = evaluateOpportunity(db, patched, now)
  return { salaryUsdMonth: patched.salaryUsdMonth, ruleResult: result, qualification }
}

/** Stores the sub-scores and requalifies (the score itself is computed with the rule points). */
export function setScores(
  db: DB,
  id: number,
  subScores: SubScores,
  opts: AuthorOpts = {},
  now = new Date(),
): QualifiedOpportunity {
  const author = opts.author ?? 'me'
  return atomically(db, () => {
    const opp = loadOpportunity(db, id)
    db.update(opportunities).set({ subScores, updatedAt: now }).where(eq(opportunities.id, id)).run()
    logActivity(db, {
      ...leadRefs(opp), type: 'scores_updated', author, summary: 'Subpuntajes actualizados', data: { subScores },
    }, now)
    const { qualification } = runRequalify(db, id, { author }, now)
    return { opportunity: loadOpportunity(db, id), qualification }
  })
}

export type RequalifyOptions = AuthorOpts & { fromReevaluation?: boolean }

/**
 * Evaluates the strategy rules and score, stores the result and applies it: blockers synced,
 * Descubierta → Calificada when ready, "Resolver bloqueos" kept in step, and a discard either
 * closes the lead or — on re-evaluation, or while any of its culprits awaits confirmation —
 * becomes one approval blocker per culprit. Shared by updateFacts, setScores, reevaluateStrategy
 * and resolveBlocker.
 */
export function requalify(db: DB, id: number, opts: RequalifyOptions = {}, now = new Date()): Qualification {
  return runRequalify(db, id, opts, now).qualification
}

/** Equal keys ⇔ unchanged qualification: same kind, discard reason or set of blocker descriptions. */
function qualificationKey(q: Qualification | null): string {
  if (q === null) return ''
  if (q.kind === 'discard') return `discard:${q.reason}`
  if (q.kind === 'ready') return 'ready'
  return `needs_validation:${[...new Set(q.blockers.map((b) => b.description))].sort().join('\n')}`
}

function qualificationSummary(q: Qualification): string {
  if (q.kind === 'ready') return 'Calificación: cumple las reglas'
  if (q.kind === 'discard') return `Calificación: descartable — ${q.reason}`
  const n = q.blockers.length
  return `Calificación: por validar (${n} ${n === 1 ? 'bloqueo' : 'bloqueos'})`
}

function runRequalify(
  db: DB,
  id: number,
  opts: RequalifyOptions,
  now: Date,
): { qualification: Qualification; changed: boolean } {
  const author = opts.author ?? 'me'
  return atomically(db, () => {
    const opp = loadOpportunity(db, id)
    const { result, score, qualification, scoreForQualify, threshold } = evaluateOpportunity(db, opp, now)
    const changed = qualificationKey(opp.qualification) !== qualificationKey(qualification)
    // Lowered when the low-priority rule starts firing; a priority the user raised later is kept.
    const lowerPriority = result.lowPriority && !opp.ruleResult?.lowPriority

    db.update(opportunities).set({
      ruleResult: result,
      qualification,
      score,
      planB: result.planB,
      readyWithoutAsking: qualification.kind === 'ready' && qualification.readyWithoutAsking,
      ...(lowerPriority ? { priority: 'low' as const } : {}),
      updatedAt: now,
    }).where(eq(opportunities.id, id)).run()
    if (changed) {
      logActivity(db, {
        ...leadRefs(opp),
        type: 'qualification', author, summary: qualificationSummary(qualification), data: { ...qualification },
      }, now)
    }

    if (opp.status === 'active') {
      // Computed whatever the kind: a validation blocker hides a score below the threshold from qualify().
      const culprits = confirmBlockers(result, scoreForQualify, threshold)
      applyQualification(db, opp, result, qualification, culprits, {
        author, fromReevaluation: opts.fromReevaluation ?? false,
      }, now)
    }
    return { qualification, changed }
  })
}

type DesiredBlocker = Pick<RuleBlocker, 'ruleId' | 'kind' | 'description'>

const NEXT_STEPS: Record<DesiredBlocker['kind'], string> = {
  missing_data: 'Completa el dato en la ficha',
  validation: 'Verifica y resuelve',
  approval: 'Aprueba o descarta',
}

/**
 * One "would discard — confirm" blocker per culprit: every fired discard rule, plus the threshold
 * whenever the (unapproved) score is below it — even alongside discarding rules or behind
 * validation blockers, so confirming or resolving those can't let the score close the lead unasked.
 */
function confirmBlockers(result: RuleResult, score: number | null, threshold: number): DesiredBlocker[] {
  const rules: DesiredBlocker[] = result.fired.filter((f) => f.effect === 'discard').map((f) => ({
    kind: 'approval', ruleId: f.ruleId, description: `La regla «${f.label}» la descartaría — confirma`,
  }))
  if (score === null || score >= threshold) return rules
  // Same reason text as qualify() gives a score-based discard.
  const reason = `Puntaje ${score} < umbral ${threshold}`
  return [...rules, { kind: 'approval', ruleId: THRESHOLD, description: `El puntaje la descartaría (${reason}) — confirma` }]
}

/**
 * Resolves open rule blockers that no longer apply and, unless `create` is false, opens the missing
 * ones; manual ones are untouched.
 */
function syncRuleBlockers(
  db: DB,
  opportunityId: number,
  desired: DesiredBlocker[],
  now: Date,
  { create = true }: { create?: boolean } = {},
): void {
  const existing = openBlockersOf(db, opportunityId).filter((b) => b.kind !== 'manual' && b.ruleId !== null)
  const same = (b: Blocker, d: DesiredBlocker) =>
    b.kind === d.kind && (d.kind === 'missing_data' ? b.description === d.description : b.ruleId === d.ruleId)

  const stale = existing.filter((b) => !desired.some((d) => same(b, d))).map((b) => b.id)
  if (stale.length > 0) {
    db.update(blockers).set({ resolvedAt: now, resolutionNote: 'Ya no aplica', updatedAt: now })
      .where(inArray(blockers.id, stale)).run()
  }
  const missing = create ? desired.filter((d) => !existing.some((b) => same(b, d))) : []
  if (missing.length > 0) {
    db.insert(blockers).values(missing.map((d) => ({
      opportunityId,
      description: d.description,
      kind: d.kind,
      ruleId: d.ruleId,
      resolver: 'me' as const,
      nextStep: NEXT_STEPS[d.kind],
      createdAt: now,
      updatedAt: now,
    }))).run()
  }
}

function applyQualification(
  db: DB,
  opp: Opportunity,
  result: RuleResult,
  q: Qualification,
  culprits: DesiredBlocker[],
  { author, fromReevaluation }: { author: ActivityAuthor; fromReevaluation: boolean },
  now: Date,
): void {
  const mode = ruleOutcomeMode(opp.stage)
  if (mode === 'record') {
    // Already applied: nothing new is raised, but rule blockers the evaluation no longer produces
    // (a filled "Falta dato", a confirmation whose rule stopped firing) are retired.
    syncRuleBlockers(db, opp.id, [...result.blockers, ...culprits], now, { create: false })
    syncBlockerTasks(db, opp.id, now)
    return
  }
  // Confirmations still awaiting the user stay open while their culprit holds, even when another
  // blocker currently hides the discard; a discard awaiting confirmation is never applied silently.
  const open = openBlockersOf(db, opp.id)
  const pending = culprits.filter((c) => open.some((b) => b.kind === 'approval' && b.ruleId === c.ruleId))
  let desired: DesiredBlocker[] = [...result.blockers, ...pending]
  if (q.kind === 'discard') {
    if (mode === 'full' && !fromReevaluation && pending.length === 0) {
      closeOpportunity(db, opp.id, 'discarded', { note: q.reason, author }, now)
      return
    }
    desired = [...result.blockers, ...culprits]
  }
  syncRuleBlockers(db, opp.id, desired, now)

  // Done before the move, so the tasks it leaves are already in step.
  if (openBlockersOf(db, opp.id).length === 0) completeResolveTasks(db, opp.id, now)
  if (q.kind === 'ready' && opp.stage === 'discovered') moveStage(db, opp.id, 'qualified', { author }, now)
  syncBlockerTasks(db, opp.id, now)
}

export type Reevaluation = { changed: number; wouldDiscard: number }

/** Why a re-evaluation ran, as logged on each lead it changed. */
type ReevaluationCause = { summary: string; data: Record<string, unknown> }

/**
 * Requalifies the given leads as a re-evaluation (never closing one) and returns the counts. With a
 * cause, each lead whose qualification or open blockers changed gets one `reevaluated` entry naming it.
 */
function requalifyAll(db: DB, ids: number[], author: ActivityAuthor, now: Date, cause?: ReevaluationCause): Reevaluation {
  let changed = 0
  let wouldDiscard = 0
  for (const id of ids) {
    const before = openBlockersOf(db, id)
    const r = runRequalify(db, id, { author, fromReevaluation: true }, now)
    if (r.changed) changed++
    if (r.qualification.kind === 'discard') wouldDiscard++
    if (!cause) continue
    const after = openBlockersOf(db, id)
    const opened = after.filter((b) => !before.some((x) => x.id === b.id)).map((b) => b.description)
    const retired = before.filter((b) => !after.some((x) => x.id === b.id)).map((b) => b.description)
    if (r.changed || opened.length > 0 || retired.length > 0) {
      logActivity(db, {
        ...leadRefs(loadOpportunity(db, id)),
        type: 'reevaluated',
        author,
        summary: cause.summary,
        data: { ...cause.data, qualificationChanged: r.changed, blockersOpened: opened, blockersRetired: retired },
      }, now)
    }
  }
  return { changed, wouldDiscard }
}

/** Ids of the active leads in Descubierta/Calificada that match `where`. */
function reevaluableIds(db: DB, where: SQL): number[] {
  return db.select({ id: opportunities.id }).from(opportunities).where(and(
    where,
    eq(opportunities.status, 'active'),
    inArray(opportunities.stage, ['discovered', 'qualified']),
  )).orderBy(asc(opportunities.id)).all().map((r) => r.id)
}

/**
 * Requalifies the active leads of a strategy in Descubierta/Calificada after its rules changed.
 * Leads that would now be discarded are not closed: they get a confirmation blocker.
 */
export function reevaluateStrategy(
  db: DB,
  strategyId: number,
  opts: AuthorOpts = {},
  now = new Date(),
): Reevaluation {
  const author = opts.author ?? 'me'
  return atomically(db, () => {
    const name = db.select({ name: strategies.name }).from(strategies)
      .where(eq(strategies.id, strategyId)).get()?.name ?? String(strategyId)
    const ids = reevaluableIds(db, eq(opportunities.strategyId, strategyId))
    const { changed, wouldDiscard } = requalifyAll(db, ids, author, now, {
      summary: `Reevaluada por un cambio en la estrategia «${name}»`, data: { strategyId },
    })

    logActivity(db, {
      type: 'strategy_reevaluated',
      author,
      summary: `Estrategia «${name}» reevaluada: ${ids.length} oportunidades, ${changed} con cambios, ${wouldDiscard} por confirmar descarte`,
      data: { strategyId, evaluated: ids.length, changed, wouldDiscard },
    }, now)
    return { changed, wouldDiscard }
  })
}

/**
 * Same as reevaluateStrategy, for the active leads of one company, after its rule-relevant data
 * (reputation, industry, consultancy) changed.
 */
export function reevaluateCompany(
  db: DB,
  companyId: number,
  opts: AuthorOpts = {},
  now = new Date(),
): Reevaluation {
  const author = opts.author ?? 'me'
  return atomically(db, () => {
    const name = db.select({ name: companies.name }).from(companies)
      .where(eq(companies.id, companyId)).get()?.name ?? String(companyId)
    const ids = reevaluableIds(db, eq(opportunities.companyId, companyId))
    const { changed, wouldDiscard } = requalifyAll(db, ids, author, now, {
      summary: `Reevaluada por un cambio en la empresa «${name}»`, data: { companyId },
    })

    logActivity(db, {
      companyId,
      type: 'company_reevaluated',
      author,
      summary: `Empresa «${name}» reevaluada: ${ids.length} oportunidades, ${changed} con cambios, ${wouldDiscard} por confirmar descarte`,
      data: { companyId, evaluated: ids.length, changed, wouldDiscard },
    }, now)
    return { changed, wouldDiscard }
  })
}

export type UsdRecompute = { updated: number; wouldDiscard: number }

const WHOLE_ES = new Intl.NumberFormat('es', { useGrouping: 'always', maximumFractionDigits: 0 })

/**
 * Recomputes the USD/month of every lead with currency and period, and of every offer with an
 * amount, with the current exchange rates and hours per month. Every active lead whose amount
 * changed is requalified as a re-evaluation with its stage's outcome mode (never closing one).
 * Every lead whose amount changed gets one `usd_recomputed` entry with the new amount.
 */
export function recomputeUsdAmounts(db: DB, opts: AuthorOpts = {}, now = new Date()): UsdRecompute {
  const author = opts.author ?? 'me'
  return atomically(db, () => {
    const settings = getSettings(db)
    const changedLeads: number[] = []
    let updated = 0
    for (const opp of db.select().from(opportunities).orderBy(asc(opportunities.id)).all()) {
      if (!opp.salaryCurrency || !opp.salaryPeriod) continue
      const usd = usdMonthOf(settings, opp)
      if (usd === opp.salaryUsdMonth) continue
      db.update(opportunities).set({ salaryUsdMonth: usd, updatedAt: now }).where(eq(opportunities.id, opp.id)).run()
      logActivity(db, {
        ...leadRefs(opp),
        type: 'usd_recomputed',
        author,
        summary: `USD/mes recalculado por un cambio en Ajustes: ${usd === null ? 'sin dato' : WHOLE_ES.format(usd)}`,
        data: { from: opp.salaryUsdMonth, to: usd },
      }, now)
      changedLeads.push(opp.id)
      updated++
    }
    for (const offer of db.select().from(offers).orderBy(asc(offers.id)).all()) {
      if (offer.originalAmount === null) continue
      const usd = toUsdMonth(
        { min: offer.originalAmount, max: null, currency: offer.currency, period: offer.period },
        settings.fxRates,
        settings.hoursPerMonth,
      )
      if (usd === offer.salaryUsdMonth) continue
      db.update(offers).set({ salaryUsdMonth: usd, updatedAt: now }).where(eq(offers.id, offer.id)).run()
      updated++
    }

    const ids = changedLeads.length === 0 ? [] : db.select({ id: opportunities.id }).from(opportunities)
      .where(and(inArray(opportunities.id, changedLeads), eq(opportunities.status, 'active')))
      .orderBy(asc(opportunities.id)).all().map((r) => r.id)
    const { wouldDiscard } = requalifyAll(db, ids, author, now)
    logActivity(db, {
      type: 'usd_recomputed',
      author,
      summary: `Montos en USD/mes recalculados: ${updated} ${updated === 1 ? 'cambio' : 'cambios'}, ${ids.length} oportunidades reevaluadas, ${wouldDiscard} por confirmar descarte`,
      data: { updated, reevaluated: ids.length, wouldDiscard },
    }, now)
    return { updated, wouldDiscard }
  })
}

// ---------------------------------------------------------------- stages and closing

export type MoveStageOptions = AuthorOpts & {
  substate?: Substate
  /** undefined ⇒ the stage default task; null ⇒ none (only if another open task remains). */
  task?: TaskDraft | null
}

/**
 * Moves an active lead (backwards too), replacing its default tasks; Contratado ⇒ won, without task.
 * "Resolver bloqueos" stays while blockers are open (syncBlockerTasks runs last).
 */
export function moveStage(
  db: DB,
  id: number,
  to: Stage,
  opts: MoveStageOptions = {},
  now = new Date(),
): Opportunity {
  return atomically(db, () => {
    const opp = loadOpportunity(db, id)
    if (opp.status !== 'active') throw new Error('Solo se puede mover una oportunidad activa')
    if (opp.stage === to) throw new Error(`La oportunidad ya está en ${STAGE_LABELS[to]}`)
    const allowed = substatesOf(to)
    if (opts.substate !== undefined && !allowed.includes(opts.substate)) {
      throw new Error(`Ese subestado no corresponde a ${STAGE_LABELS[to]}`)
    }
    const hired = to === 'hired'
    const open = openTasksOf(db, id)
    if (!hired && opts.task === null && !open.some((t) => t.kind === 'other')) {
      throw new Error('Define la siguiente tarea')
    }

    const replaced = open.filter((t) => t.kind !== 'other' && (hired || t.kind !== 'resolve_blockers'))
    setTaskStatus(db, replaced.map((t) => t.id), 'cancelled', now)
    const moved = db.update(opportunities).set({
      stage: to,
      substate: opts.substate ?? allowed.at(0) ?? null,
      stageChangedAt: now,
      updatedAt: now,
      ...(hired ? { status: 'won' as const, closedAt: now } : {}),
    }).where(eq(opportunities.id, id)).returning().get()
    logActivity(db, {
      ...leadRefs(opp),
      type: 'stage_change',
      author: opts.author ?? 'me',
      summary: `Movida de ${STAGE_LABELS[opp.stage]} a ${STAGE_LABELS[to]}`,
      data: { from: opp.stage, to },
    }, now)
    if (!hired) {
      const draft = opts.task === undefined ? stageTask(getSettings(db), to, now) : opts.task
      if (draft) insertTask(db, id, draft, now)
      syncBlockerTasks(db, id, now)
    }
    return moved
  })
}

/** Sets a substate of the current stage on an active or won lead, logging the evidence. */
export function setSubstate(
  db: DB,
  id: number,
  substate: Substate,
  opts: AuthorOpts & { evidence?: string } = {},
  now = new Date(),
): Opportunity {
  return atomically(db, () => {
    const opp = loadOpportunity(db, id)
    if (opp.status === 'closed') throw new Error('No se cambia el subestado de una oportunidad cerrada')
    if (!substatesOf(opp.stage).includes(substate)) {
      throw new Error(`Ese subestado no corresponde a ${STAGE_LABELS[opp.stage]}`)
    }
    const updated = db.update(opportunities).set({ substate, updatedAt: now })
      .where(eq(opportunities.id, id)).returning().get()
    logActivity(db, {
      ...leadRefs(opp),
      type: 'substate_change',
      author: opts.author ?? 'me',
      summary: `Subestado: ${SUBSTATE_LABELS[substate]}`,
      evidence: opts.evidence ?? null,
      data: { from: opp.substate, to: substate },
    }, now)
    return updated
  })
}

/** Feedback and hypotheses: undefined keeps the stored text, null clears it. */
export type CloseOptions = AuthorOpts & {
  note?: string | null
  companyFeedback?: string | null
  ourHypotheses?: string | null
  doNotReapply?: boolean
  reactivateAt?: Date | null
}

/** Closes an active lead and cancels all its open tasks; blockers stay as history. */
export function closeOpportunity(
  db: DB,
  id: number,
  reason: CloseReason,
  opts: CloseOptions = {},
  now = new Date(),
): Opportunity {
  return atomically(db, () => {
    const opp = loadOpportunity(db, id)
    if (opp.status !== 'active') throw new Error('Solo se puede cerrar una oportunidad activa')
    const closed = db.update(opportunities).set({
      status: 'closed',
      closeReason: reason,
      closeNote: opts.note ?? null,
      companyFeedback: opts.companyFeedback !== undefined ? opts.companyFeedback : opp.companyFeedback,
      ourHypotheses: opts.ourHypotheses !== undefined ? opts.ourHypotheses : opp.ourHypotheses,
      doNotReapply: opts.doNotReapply ?? opp.doNotReapply,
      reactivateAt: opts.reactivateAt ?? null,
      closedAt: now,
      updatedAt: now,
    }).where(eq(opportunities.id, id)).returning().get()
    setTaskStatus(db, openTasksOf(db, id).map((t) => t.id), 'cancelled', now)
    logActivity(db, {
      ...leadRefs(opp),
      type: 'closed',
      author: opts.author ?? 'me',
      summary: `Cerrada: ${CLOSE_REASON_LABELS[reason]}${opts.note ? ` — ${opts.note}` : ''}`,
      data: { reason, stage: opp.stage },
    }, now)
    return closed
  })
}

/**
 * What would discard the lead again, from its stored evaluation: the fired discard rules, plus the
 * threshold when it was the discard reason or the stored score is below the strategy's threshold.
 */
function discardCulprits(db: DB, opp: Opportunity): string[] {
  const rules = (opp.ruleResult?.fired ?? []).filter((f) => f.effect === 'discard').map((f) => f.ruleId)
  const strategy = opp.strategyId !== null
    ? db.select({ threshold: strategies.threshold }).from(strategies).where(eq(strategies.id, opp.strategyId)).get()
    : undefined
  const threshold = strategy?.threshold ?? DEFAULT_THRESHOLD
  const byThreshold = (opp.qualification?.kind === 'discard' && opp.ruleResult?.outcome !== 'discard')
    || (opp.score !== null && opp.score < threshold)
  return byThreshold ? [...rules, THRESHOLD] : rules
}

/**
 * Reopens a closed lead in its stage with the stage default task. Reactivating a discarded lead
 * overrides what discarded it (rules and/or threshold): they are approved for this lead.
 */
export function reactivateOpportunity(db: DB, id: number, opts: AuthorOpts = {}, now = new Date()): Opportunity {
  return atomically(db, () => {
    const opp = loadOpportunity(db, id)
    if (opp.status !== 'closed') throw new Error('Solo se puede reactivar una oportunidad cerrada')
    const overridden = opp.closeReason === 'discarded' ? discardCulprits(db, opp) : []
    const reactivated = db.update(opportunities).set({
      status: 'active',
      closeReason: null,
      closeNote: null,
      closedAt: null,
      reactivateAt: null,
      approvedRuleIds: [...new Set([...opp.approvedRuleIds, ...overridden])],
      stageChangedAt: now,
      updatedAt: now,
    }).where(eq(opportunities.id, id)).returning().get()
    const draft = stageTask(getSettings(db), opp.stage, now)
    if (draft) insertTask(db, id, draft, now)
    syncBlockerTasks(db, id, now) // blockers left open when it was closed get their task back
    logActivity(db, {
      ...leadRefs(opp),
      type: 'reactivated',
      author: opts.author ?? 'me',
      summary: `Reactivada en ${STAGE_LABELS[opp.stage]}`,
      data: { stage: opp.stage, approvedRuleIds: overridden },
    }, now)
    return reactivated
  })
}
