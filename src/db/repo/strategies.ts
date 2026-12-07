import { asc, count, eq, sql } from 'drizzle-orm'
import { companyLists, opportunities, strategies, strategyRules } from '../schema'
import type { Strategy, StrategyRuleRow } from '../schema'
import type { DB } from '../client'
import type { Rule } from '../../domain/rules'
import { STRATEGY_TEMPLATES } from '../../domain/strategy-templates'
import type { StrategyConfig } from '../../domain/strategy-templates'

export type StrategyPatch = Partial<Omit<StrategyConfig, 'rules'>>
export type StrategyWithRules = Strategy & { rules: Rule[] }

const NO_CONDITIONS = 'Una regla necesita al menos una condición'
const NO_POINTS = 'Indica los puntos de la regla'

function assertValidRule(rule: Pick<Rule, 'conditions' | 'effect' | 'points'>): void {
  if (rule.conditions.length === 0) throw new Error(NO_CONDITIONS)
  if (rule.effect === 'points' && !(Number.isInteger(rule.points) && rule.points !== 0)) throw new Error(NO_POINTS)
}

function toRule(row: StrategyRuleRow): Rule {
  return {
    id: String(row.id),
    conditions: row.conditions,
    effect: row.effect,
    ...(row.points !== null ? { points: row.points } : {}),
    ...(row.note !== null ? { note: row.note } : {}),
    enabled: row.enabled,
    onMissing: row.onMissing,
  }
}

function ruleValues(rule: Omit<Rule, 'id'>) {
  return {
    conditions: rule.conditions,
    effect: rule.effect,
    points: rule.points ?? null,
    note: rule.note ?? null,
    enabled: rule.enabled,
    onMissing: rule.onMissing,
  }
}

function loadRules(db: DB, strategyId: number): Rule[] {
  return db.select().from(strategyRules)
    .where(eq(strategyRules.strategyId, strategyId))
    .orderBy(asc(strategyRules.position), asc(strategyRules.id))
    .all().map(toRule)
}

export function createStrategy(db: DB, config: StrategyConfig): StrategyWithRules {
  const { rules, ...fields } = config
  const id = db.transaction((tx) => {
    const row = tx.insert(strategies).values(fields).returning().get()
    rules.forEach((rule, position) => {
      tx.insert(strategyRules).values({ strategyId: row.id, position, ...ruleValues(rule) }).run()
    })
    return row.id
  })
  return getStrategy(db, id)!
}

/** Seeds the built-in templates, only when there are no strategies at all. */
export function ensureDefaultStrategies(db: DB): void {
  const [{ n }] = db.select({ n: count() }).from(strategies).all()
  if (n > 0) return
  for (const template of STRATEGY_TEMPLATES) createStrategy(db, template)
}

export function listStrategies(
  db: DB,
): (Strategy & { ruleCount: number; activeOpportunities: number })[] {
  const ruleCounts = new Map(
    db.select({ id: strategyRules.strategyId, n: count() }).from(strategyRules)
      .groupBy(strategyRules.strategyId).all().map((r) => [r.id, r.n]),
  )
  const oppCounts = new Map(
    db.select({ id: opportunities.strategyId, n: count() }).from(opportunities)
      .where(eq(opportunities.status, 'active')).groupBy(opportunities.strategyId).all()
      .map((r) => [r.id, r.n]),
  )
  return db.select().from(strategies).orderBy(asc(strategies.id)).all().map((s) => ({
    ...s,
    ruleCount: ruleCounts.get(s.id) ?? 0,
    activeOpportunities: oppCounts.get(s.id) ?? 0,
  }))
}

export function getStrategy(db: DB, id: number): StrategyWithRules | null {
  const row = db.select().from(strategies).where(eq(strategies.id, id)).get()
  return row ? { ...row, rules: loadRules(db, id) } : null
}

export function updateStrategy(db: DB, id: number, patch: StrategyPatch, now = new Date()): Strategy {
  if (patch.weights && !Object.values(patch.weights).some((w) => w > 0)) {
    throw new Error('Al menos un peso debe ser mayor que 0')
  }
  if (patch.threshold !== undefined && !(Number.isInteger(patch.threshold) && patch.threshold >= 0 && patch.threshold <= 100)) {
    throw new Error('El umbral va de 0 a 100')
  }
  return db.update(strategies).set({ ...patch, updatedAt: now }).where(eq(strategies.id, id)).returning().get()
}

export function setStrategyActive(db: DB, id: number, active: boolean): Strategy {
  return db.update(strategies).set({ active }).where(eq(strategies.id, id)).returning().get()
}

export function duplicateStrategy(db: DB, id: number): StrategyWithRules {
  const source = getStrategy(db, id)
  if (!source) throw new Error(`Estrategia ${id} no existe`)
  const { id: _id, userId: _u, createdAt: _c, updatedAt: _up, rules, ...config } = source
  void [_id, _u, _c, _up]
  const copyId = db.transaction((tx) => {
    const copy = tx.insert(strategies)
      .values({ ...config, name: `${source.name} (copia)`, active: false }).returning().get()
    rules.forEach((rule, position) => {
      tx.insert(strategyRules).values({ strategyId: copy.id, position, ...ruleValues(rule) }).run()
    })
    for (const l of tx.select().from(companyLists).where(eq(companyLists.strategyId, id)).all()) {
      tx.insert(companyLists)
        .values({ strategyId: copy.id, companyId: l.companyId, list: l.list, status: l.status }).run()
    }
    return copy.id
  })
  return getStrategy(db, copyId)!
}

export function addRule(db: DB, strategyId: number, rule: Omit<Rule, 'id'>): Rule {
  assertValidRule(rule)
  const [{ next }] = db.select({ next: sql<number>`coalesce(max(${strategyRules.position}) + 1, 0)` })
    .from(strategyRules).where(eq(strategyRules.strategyId, strategyId)).all()
  const row = db.insert(strategyRules)
    .values({ strategyId, position: next, ...ruleValues(rule) }).returning().get()
  return toRule(row)
}

export function updateRule(db: DB, ruleId: number, patch: Partial<Omit<Rule, 'id'>>): Rule {
  const current = db.select().from(strategyRules).where(eq(strategyRules.id, ruleId)).get()
  if (!current) throw new Error(`Regla ${ruleId} no existe`)
  const merged = { ...toRule(current), ...patch }
  assertValidRule(merged)
  const row = db.update(strategyRules).set(ruleValues(merged)).where(eq(strategyRules.id, ruleId))
    .returning().get()
  return toRule(row)
}

export function moveRule(db: DB, ruleId: number, toIndex: number): void {
  const rule = db.select().from(strategyRules).where(eq(strategyRules.id, ruleId)).get()
  if (!rule) throw new Error(`Regla ${ruleId} no existe`)
  db.transaction((tx) => {
    const ids = tx.select({ id: strategyRules.id }).from(strategyRules)
      .where(eq(strategyRules.strategyId, rule.strategyId))
      .orderBy(asc(strategyRules.position), asc(strategyRules.id)).all().map((r) => r.id)
    ids.splice(ids.indexOf(ruleId), 1)
    ids.splice(Math.max(0, Math.min(toIndex, ids.length)), 0, ruleId)
    ids.forEach((id, position) => {
      tx.update(strategyRules).set({ position }).where(eq(strategyRules.id, id)).run()
    })
  })
}

export function removeRule(db: DB, ruleId: number): void {
  const rule = db.select().from(strategyRules).where(eq(strategyRules.id, ruleId)).get()
  if (!rule) return
  db.transaction((tx) => {
    tx.delete(strategyRules).where(eq(strategyRules.id, ruleId)).run()
    const ids = tx.select({ id: strategyRules.id }).from(strategyRules)
      .where(eq(strategyRules.strategyId, rule.strategyId))
      .orderBy(asc(strategyRules.position), asc(strategyRules.id)).all().map((r) => r.id)
    ids.forEach((id, position) => {
      tx.update(strategyRules).set({ position }).where(eq(strategyRules.id, id)).run()
    })
  })
}
