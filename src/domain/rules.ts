import { KIND_LABELS } from './pipeline'

export const RULE_FIELDS = [
  'days_since_posted', 'remote_from_country', 'contract_modes', 'salary_usd_month',
  'reputation_rating', 'reputation_reviews', 'verified_official', 'company_list',
  'company_is_consultancy', 'industry', 'role_type', 'seniority', 'opportunity_kind',
] as const
export type RuleField = (typeof RULE_FIELDS)[number]

export const FIELD_LABELS: Record<RuleField, string> = {
  days_since_posted: 'Días desde publicación',
  remote_from_country: 'Remoto desde tu país',
  contract_modes: 'Modalidades',
  salary_usd_month: 'Salario USD/mes',
  reputation_rating: 'Reputación (nota)',
  reputation_reviews: 'Reputación (reseñas)',
  verified_official: 'Verificada en sitio oficial',
  company_list: 'Lista de la empresa',
  company_is_consultancy: 'Es consultora',
  industry: 'Industria',
  role_type: 'Tipo de rol',
  seniority: 'Seniority',
  opportunity_kind: 'Tipo de oportunidad',
}

/** Spanish labels for the coded values of enumerated fields (used by describeRule). */
export const VALUE_LABELS: Partial<Record<RuleField, Record<string, string>>> = {
  remote_from_country: { yes: 'sí', no: 'no' },
  contract_modes: { direct: 'Directo', contractor: 'Contratista', eor: 'EOR' },
  company_list: {
    included: 'Incluida',
    excluded: 'Excluida',
    exception: 'Excepción',
    plan_b: 'Plan B',
    none: 'Ninguna',
  },
  opportunity_kind: KIND_LABELS,
}

export type FieldKind = 'number' | 'boolean' | 'enum' | 'text' | 'list'

/** How the rule editor types each field's value. */
export const FIELD_KINDS: Record<RuleField, FieldKind> = {
  days_since_posted: 'number',
  salary_usd_month: 'number',
  reputation_rating: 'number',
  reputation_reviews: 'number',
  verified_official: 'boolean',
  company_is_consultancy: 'boolean',
  remote_from_country: 'enum',
  company_list: 'enum',
  opportunity_kind: 'enum',
  industry: 'text',
  role_type: 'text',
  seniority: 'text',
  contract_modes: 'list',
}

export const OPERATORS = [
  'lt', 'lte', 'gt', 'gte', 'eq', 'neq', 'in', 'not_in', 'any_in', 'none_in', 'is_true', 'is_false',
] as const
export type Operator = (typeof OPERATORS)[number]

export const OPERATOR_LABELS: Record<Operator, string> = {
  lt: '<',
  lte: '≤',
  gt: '>',
  gte: '≥',
  eq: '=',
  neq: '≠',
  in: 'está en',
  not_in: 'no está en',
  any_in: 'incluye alguna de',
  none_in: 'no incluye ninguna de',
  is_true: 'es sí',
  is_false: 'es no',
}

const OPERATORS_BY_KIND: Record<FieldKind, readonly Operator[]> = {
  number: ['lt', 'lte', 'gt', 'gte', 'eq', 'neq'],
  boolean: ['is_true', 'is_false'],
  enum: ['eq', 'neq', 'in', 'not_in'],
  text: ['eq', 'neq', 'in', 'not_in'],
  list: ['any_in', 'none_in'],
}

/** The operators the editor offers for a field. */
export function operatorsFor(field: RuleField): Operator[] {
  return [...OPERATORS_BY_KIND[FIELD_KINDS[field]]]
}

export const EFFECTS = [
  'discard', 'needs_validation', 'requires_approval', 'alert',
  'points', 'low_priority', 'plan_b', 'ready_without_asking',
] as const
export type Effect = (typeof EFFECTS)[number]

export const EFFECT_LABELS: Record<Effect, string> = {
  discard: 'Descartar',
  needs_validation: 'Por validar',
  requires_approval: 'Requiere tu aprobación',
  alert: 'Alerta',
  points: 'Sumar puntos',
  low_priority: 'Prioridad baja',
  plan_b: 'Plan B',
  ready_without_asking: 'Lista sin consultar',
}

export type OnMissing = 'block' | 'skip'

export type Condition = { field: RuleField; operator: Operator; value?: number | string | string[] }

/** A rule fires when all its conditions hold (AND). */
export type Rule = {
  id: string
  conditions: Condition[]
  effect: Effect
  points?: number
  note?: string
  enabled: boolean
  onMissing: OnMissing
}

export const FIELD_DEFAULT_ON_MISSING: Record<RuleField, OnMissing> = {
  days_since_posted: 'block',
  remote_from_country: 'block',
  contract_modes: 'block',
  salary_usd_month: 'block',
  reputation_rating: 'skip',
  reputation_reviews: 'skip',
  verified_official: 'skip',
  company_list: 'skip',
  company_is_consultancy: 'skip',
  industry: 'skip',
  role_type: 'skip',
  seniority: 'skip',
  opportunity_kind: 'skip',
}

export type LeadFacts = Partial<Record<RuleField, number | string | string[] | boolean | null>>

export type RuleBlocker = {
  ruleId: string
  kind: 'missing_data' | 'validation' | 'approval'
  description: string
  /** The missing field; set on every `missing_data` blocker. */
  field?: RuleField
}

export type RuleResult = {
  outcome: 'discard' | 'needs_validation' | 'ok'
  fired: { ruleId: string; effect: Effect; label: string }[]
  blockers: RuleBlocker[]
  alerts: string[]
  points: number
  lowPriority: boolean
  planB: boolean
  readyWithoutAsking: boolean
  discardReason: string | null
}

type FactValue = NonNullable<LeadFacts[RuleField]>

const VALUELESS_OPERATORS: ReadonlySet<Operator> = new Set(['is_true', 'is_false'])
const BLOCKING_EFFECTS: ReadonlySet<Effect> = new Set(['discard', 'needs_validation', 'requires_approval'])

function formatValue(field: RuleField, value: number | string | string[]): string {
  const labels = VALUE_LABELS[field]
  const label = (v: string | number) => (typeof v === 'string' ? labels?.[v] ?? v : String(v))
  return Array.isArray(value) ? value.map(label).join(', ') : label(value)
}

function describeCondition(c: Condition): string {
  const parts = [FIELD_LABELS[c.field], OPERATOR_LABELS[c.operator]]
  if (!VALUELESS_OPERATORS.has(c.operator) && c.value !== undefined) {
    const value = formatValue(c.field, c.value)
    if (value !== '') parts.push(value)
  }
  return parts.join(' ')
}

function describeEffect(rule: Pick<Rule, 'effect' | 'points'>): string {
  if (rule.effect !== 'points') return EFFECT_LABELS[rule.effect]
  const n = rule.points ?? 0
  return `${EFFECT_LABELS.points} (${n < 0 ? '−' : '+'}${Math.abs(n)})`
}

/** Description of the blocker raised when a rule needs a missing fact, e.g. 'Falta dato: Salario USD/mes'. */
export function missingDataDescription(field: RuleField): string {
  return `Falta dato: ${FIELD_LABELS[field]}`
}

/**
 * The approvedRuleIds entry by which the user accepts that a field stays unknown for a lead: while
 * missing, that field raises no missing-data blocker (as if every rule skipped it). Once known,
 * the marker has no effect.
 */
export function missingFieldMarker(field: RuleField): string {
  return `missing:${field}`
}

/** Plain-language rule, e.g. 'Si Días desde publicación > 21 → Descartar'. */
export function describeRule(rule: Pick<Rule, 'conditions' | 'effect' | 'points'>): string {
  return `Si ${rule.conditions.map(describeCondition).join(' y ')} → ${describeEffect(rule)}`
}

function isBlank(v: FactValue): boolean {
  if (Array.isArray(v)) return v.length === 0
  if (typeof v === 'string') return v.trim() === ''
  if (typeof v === 'number') return Number.isNaN(v)
  return false
}

/** The fact's value, or null when it is missing (absent, null, NaN, blank text or empty list). */
function knownFact(facts: LeadFacts, field: RuleField): FactValue | null {
  const v = facts[field]
  if (v !== undefined && v !== null && !isBlank(v)) return v
  // A company is always in some list: no list means 'none'.
  return field === 'company_list' ? 'none' : null
}

/** Case-, accent- and surrounding-space-insensitive text. */
function normalizeText(v: unknown): string {
  return String(v)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

function toNumber(v: unknown): number {
  if (typeof v === 'number') return v
  if (typeof v === 'string' && v.trim() !== '') return Number(v)
  return NaN
}

function toBoolean(v: FactValue): boolean | null {
  if (typeof v === 'boolean') return v
  if (typeof v === 'number') return v === 1 ? true : v === 0 ? false : null
  if (typeof v === 'string') {
    const t = normalizeText(v)
    if (t === 'yes' || t === 'si' || t === 'true') return true
    if (t === 'no' || t === 'false') return false
  }
  return null
}

function sameValue(fact: string | number | boolean, value: string | number): boolean {
  if (typeof fact === 'number') return fact === toNumber(value)
  return normalizeText(fact) === normalizeText(value)
}

/** Facts and values are compared as lists: a scalar is a one-item list. */
function anyMatch(fact: FactValue, value: Condition['value']): boolean {
  if (value === undefined) return false
  const facts = Array.isArray(fact) ? fact : [fact]
  const values = Array.isArray(value) ? value : [value]
  return facts.some((f) => values.some((v) => sameValue(f, v)))
}

function compare(fact: FactValue, value: Condition['value'], test: (a: number, b: number) => boolean): boolean {
  const a = toNumber(fact)
  const b = toNumber(value)
  return !Number.isNaN(a) && !Number.isNaN(b) && test(a, b)
}

function holds(fact: FactValue, c: Condition): boolean {
  switch (c.operator) {
    case 'lt': return compare(fact, c.value, (a, b) => a < b)
    case 'lte': return compare(fact, c.value, (a, b) => a <= b)
    case 'gt': return compare(fact, c.value, (a, b) => a > b)
    case 'gte': return compare(fact, c.value, (a, b) => a >= b)
    case 'eq':
    case 'in':
    case 'any_in':
      return anyMatch(fact, c.value)
    case 'neq':
    case 'not_in':
    case 'none_in':
      return c.value !== undefined && !anyMatch(fact, c.value)
    case 'is_true': return toBoolean(fact) === true
    case 'is_false': return toBoolean(fact) === false
  }
}

/**
 * Evaluates the rules in order over a lead's facts. Disabled rules and rules
 * approved for this lead (approvedRuleIds) have no effect at all. A missing field
 * accepted with its missingFieldMarker in approvedRuleIds raises no blocker; a
 * rule never fires while any of its facts is missing.
 */
export function evaluateRules(facts: LeadFacts, rules: Rule[], approvedRuleIds: string[] = []): RuleResult {
  const approved = new Set(approvedRuleIds)
  const fired: RuleResult['fired'] = []
  const blockers: RuleBlocker[] = []
  const blockedFields = new Set<RuleField>()
  const alerts: string[] = []
  let points = 0
  let lowPriority = false
  let planB = false
  let readyCandidate = false
  let discardReason: string | null = null

  for (const rule of rules) {
    if (!rule.enabled || approved.has(rule.id)) continue

    const missing: RuleField[] = []
    let possible = true
    for (const c of rule.conditions) {
      const fact = knownFact(facts, c.field)
      if (fact === null) missing.push(c.field)
      else if (!holds(fact, c)) {
        // Already false: the missing data could not make it fire.
        possible = false
        break
      }
    }
    if (!possible) continue

    if (missing.length > 0) {
      if (rule.onMissing === 'block' && BLOCKING_EFFECTS.has(rule.effect)) {
        for (const field of missing) {
          if (blockedFields.has(field) || approved.has(missingFieldMarker(field))) continue
          blockedFields.add(field)
          blockers.push({
            ruleId: rule.id,
            kind: 'missing_data',
            description: missingDataDescription(field),
            field,
          })
        }
      }
      continue
    }

    const label = describeRule(rule)
    const message = rule.note && rule.note.trim() !== '' ? rule.note : label
    fired.push({ ruleId: rule.id, effect: rule.effect, label })
    switch (rule.effect) {
      case 'discard':
        discardReason ??= label
        break
      case 'needs_validation':
        blockers.push({ ruleId: rule.id, kind: 'validation', description: message })
        break
      case 'requires_approval':
        blockers.push({ ruleId: rule.id, kind: 'approval', description: message })
        break
      case 'alert':
        alerts.push(message)
        break
      case 'points':
        if (typeof rule.points === 'number' && Number.isFinite(rule.points)) points += rule.points
        break
      case 'low_priority':
        lowPriority = true
        break
      case 'plan_b':
        planB = true
        break
      case 'ready_without_asking':
        readyCandidate = true
        break
    }
  }

  const outcome: RuleResult['outcome'] =
    discardReason !== null ? 'discard' : blockers.length > 0 ? 'needs_validation' : 'ok'

  return {
    outcome,
    fired,
    blockers,
    alerts,
    points,
    lowPriority,
    planB,
    readyWithoutAsking: readyCandidate && outcome === 'ok',
    discardReason,
  }
}
