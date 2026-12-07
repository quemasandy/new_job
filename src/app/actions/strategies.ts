'use server'

import { z } from 'zod'
import { getDb } from '@/db/client'
import { findOrCreateCompany, removeCompanyFromList, setCompanyList } from '@/db/repo/companies'
import { reevaluateStrategy, type Reevaluation } from '@/db/repo/opportunities'
import {
  addRule, createStrategy, duplicateStrategy, getStrategy, moveRule, removeRule, setStrategyActive, updateRule,
  updateStrategy, type StrategyPatch,
} from '@/db/repo/strategies'
import { STRATEGY_TEMPLATES } from '@/domain/strategy-templates'
import { ruleInputSchema } from '@/lib/rule-schema'
import {
  autonomySchema, criteriaSchema, objectiveSchema, scheduleSchema, scoringSchema, sourcesSchema,
} from '@/lib/strategy-schema'
import { failure, type ActionError } from './local-date'
import { refreshStrategies } from './refresh'

const idSchema = z.number().int().positive()

type Saved = { ok: true; reevaluation: Reevaluation | null }

/** Applies a rule-relevant change and re-evaluates the strategy's active leads in the same call. */
function savedWithReevaluation(strategyId: number): Saved {
  const reevaluation = reevaluateStrategy(getDb(), strategyId)
  refreshStrategies(strategyId)
  return { ok: true, reevaluation }
}

function saved(strategyId: number): Saved {
  refreshStrategies(strategyId)
  return { ok: true, reevaluation: null }
}

export async function createFromTemplateAction(templateName: string): Promise<{ ok: true; id: number } | ActionError> {
  try {
    const template = STRATEGY_TEMPLATES.find((t) => t.name === templateName)
    if (!template) throw new Error('Esa plantilla no existe')
    const created = createStrategy(getDb(), template)
    refreshStrategies()
    return { ok: true, id: created.id }
  } catch (e) {
    return failure(e)
  }
}

export async function duplicateStrategyAction(id: number): Promise<{ ok: true; id: number } | ActionError> {
  try {
    const copy = duplicateStrategy(getDb(), idSchema.parse(id))
    refreshStrategies()
    return { ok: true, id: copy.id }
  } catch (e) {
    return failure(e)
  }
}

export async function setStrategyActiveAction(id: number, active: boolean): Promise<{ ok: true } | ActionError> {
  try {
    const parsed = idSchema.parse(id)
    setStrategyActive(getDb(), parsed, z.boolean().parse(active))
    refreshStrategies(parsed)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

/** Manual re-run of the strategy's rules over its active leads. */
export async function reevaluateStrategyAction(id: number): Promise<Saved | ActionError> {
  try {
    return savedWithReevaluation(idSchema.parse(id))
  } catch (e) {
    return failure(e)
  }
}

// ---------------------------------------------------------------- sections

function applySection<S extends z.ZodType>(
  id: number,
  schema: S,
  input: z.input<S>,
  toPatch: (data: z.output<S>) => StrategyPatch,
): Saved | ActionError {
  try {
    const parsed = idSchema.parse(id)
    updateStrategy(getDb(), parsed, toPatch(schema.parse(input)))
    return saved(parsed)
  } catch (e) {
    return failure(e)
  }
}

export async function saveObjectiveAction(id: number, input: z.input<typeof objectiveSchema>): Promise<Saved | ActionError> {
  return applySection(id, objectiveSchema, input, ({ name, description, ...goal }) => ({ name, description, goal }))
}

export async function saveCriteriaAction(id: number, input: z.input<typeof criteriaSchema>): Promise<Saved | ActionError> {
  return applySection(id, criteriaSchema, input, (d) => d)
}

export async function saveSourcesAction(id: number, input: z.input<typeof sourcesSchema>): Promise<Saved | ActionError> {
  return applySection(id, sourcesSchema, input, (d) => d)
}

export async function saveScheduleAction(id: number, input: z.input<typeof scheduleSchema>): Promise<Saved | ActionError> {
  return applySection(id, scheduleSchema, input, (schedule) => ({ schedule }))
}

export async function saveAutonomyAction(id: number, input: z.input<typeof autonomySchema>): Promise<Saved | ActionError> {
  return applySection(id, autonomySchema, input, ({ companySuggestions, ...autonomy }) => ({ autonomy, companySuggestions }))
}

/** Weights and threshold change who qualifies: the leads are re-evaluated. */
export async function saveScoringAction(id: number, input: z.input<typeof scoringSchema>): Promise<Saved | ActionError> {
  try {
    const parsed = idSchema.parse(id)
    updateStrategy(getDb(), parsed, scoringSchema.parse(input))
    return savedWithReevaluation(parsed)
  } catch (e) {
    return failure(e)
  }
}

// ---------------------------------------------------------------- rules

/** Adds the rule (ruleId null) or edits it, then re-evaluates. */
export async function saveRuleAction(
  strategyId: number,
  ruleId: string | null,
  input: z.input<typeof ruleInputSchema>,
): Promise<Saved | ActionError> {
  try {
    const sid = idSchema.parse(strategyId)
    const rule = ruleInputSchema.parse(input)
    const db = getDb()
    if (ruleId === null) addRule(db, sid, rule)
    else {
      ownedRule(sid, ruleId)
      // updateRule merges: a rule that stops being "Sumar puntos" must lose its points.
      updateRule(db, Number(ruleId), { ...rule, points: rule.points, note: rule.note })
    }
    return savedWithReevaluation(sid)
  } catch (e) {
    return failure(e)
  }
}

function ownedRule(strategyId: number, ruleId: string): number {
  const id = idSchema.parse(Number(ruleId))
  if (!getStrategy(getDb(), strategyId)?.rules.some((r) => r.id === ruleId)) throw new Error('La regla no existe')
  return id
}

export async function setRuleEnabledAction(strategyId: number, ruleId: string, enabled: boolean): Promise<Saved | ActionError> {
  try {
    const sid = idSchema.parse(strategyId)
    updateRule(getDb(), ownedRule(sid, ruleId), { enabled: z.boolean().parse(enabled) })
    return savedWithReevaluation(sid)
  } catch (e) {
    return failure(e)
  }
}

export async function moveRuleAction(strategyId: number, ruleId: string, toIndex: number): Promise<Saved | ActionError> {
  try {
    const sid = idSchema.parse(strategyId)
    moveRule(getDb(), ownedRule(sid, ruleId), z.number().int().min(0).parse(toIndex))
    return savedWithReevaluation(sid)
  } catch (e) {
    return failure(e)
  }
}

export async function removeRuleAction(strategyId: number, ruleId: string): Promise<Saved | ActionError> {
  try {
    const sid = idSchema.parse(strategyId)
    removeRule(getDb(), ownedRule(sid, ruleId))
    return savedWithReevaluation(sid)
  } catch (e) {
    return failure(e)
  }
}

// ---------------------------------------------------------------- company lists

const listSchema = z.enum(['included', 'excluded', 'exception', 'plan_b'])
const targetSchema = z.union([
  z.object({ companyId: idSchema }),
  z.object({ newName: z.string().trim().min(1, 'Escribe el nombre de la empresa') }),
])

/** Puts a company (an existing one, or a new name) in a list of the strategy, accepted. */
export async function setCompanyListAction(
  strategyId: number,
  target: z.input<typeof targetSchema>,
  list: z.infer<typeof listSchema>,
): Promise<Saved | ActionError> {
  try {
    const sid = idSchema.parse(strategyId)
    const t = targetSchema.parse(target)
    const db = getDb()
    const companyId = 'companyId' in t ? t.companyId : findOrCreateCompany(db, t.newName, { source: 'manual' }).id
    setCompanyList(db, sid, companyId, listSchema.parse(list), 'accepted')
    return savedWithReevaluation(sid)
  } catch (e) {
    return failure(e)
  }
}

export async function removeCompanyFromListAction(strategyId: number, companyId: number): Promise<Saved | ActionError> {
  try {
    const sid = idSchema.parse(strategyId)
    removeCompanyFromList(getDb(), sid, idSchema.parse(companyId))
    return savedWithReevaluation(sid)
  } catch (e) {
    return failure(e)
  }
}
