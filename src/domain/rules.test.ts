import { describe, expect, it } from 'vitest'
import {
  EFFECTS,
  EFFECT_LABELS,
  FIELD_DEFAULT_ON_MISSING,
  FIELD_KINDS,
  FIELD_LABELS,
  OPERATORS,
  OPERATOR_LABELS,
  RULE_FIELDS,
  VALUE_LABELS,
  describeRule,
  operatorsFor,
  evaluateRules,
  missingFieldMarker,
  type Condition,
  type Effect,
  type LeadFacts,
  type Rule,
  type RuleField,
} from './rules'
import { STRATEGY_TEMPLATES } from './strategy-templates'

const general = STRATEGY_TEMPLATES.find((t) => t.name === 'Búsqueda general')
if (!general) throw new Error('Missing "Búsqueda general" template')
const RULES = general.rules

/** Every fact known; passes every "Búsqueda general" rule without side effects. */
const COMPLETE: LeadFacts = {
  days_since_posted: 5,
  remote_from_country: 'yes',
  contract_modes: ['contractor'],
  salary_usd_month: 3500,
  reputation_rating: 3.9,
  reputation_reviews: 120,
  verified_official: true,
  company_list: 'none',
  company_is_consultancy: false,
  industry: 'SaaS B2B',
  role_type: 'backend',
  seniority: 'senior',
  opportunity_kind: 'job',
}

function withFacts(overrides: LeadFacts): LeadFacts {
  return { ...COMPLETE, ...overrides }
}

function without(...fields: RuleField[]): LeadFacts {
  const facts: LeadFacts = { ...COMPLETE }
  for (const field of fields) delete facts[field]
  return facts
}

function customRule(conditions: Condition[], effect: Effect, extra: Partial<Rule> = {}): Rule {
  return { id: 'custom', conditions, effect, enabled: true, onMissing: 'skip', ...extra }
}

function fires(facts: LeadFacts, condition: Condition): boolean {
  return evaluateRules(facts, [customRule([condition], 'alert')]).fired.length === 1
}

describe('rule vocabulary', () => {
  it('labels every field in Spanish', () => {
    expect(RULE_FIELDS.map((f) => FIELD_LABELS[f])).toEqual([
      'Días desde publicación',
      'Remoto desde tu país',
      'Modalidades',
      'Salario USD/mes',
      'Reputación (nota)',
      'Reputación (reseñas)',
      'Verificada en sitio oficial',
      'Lista de la empresa',
      'Es consultora',
      'Industria',
      'Tipo de rol',
      'Seniority',
      'Tipo de oportunidad',
    ])
  })

  it('labels every operator', () => {
    expect(OPERATORS.map((o) => OPERATOR_LABELS[o])).toEqual([
      '<', '≤', '>', '≥', '=', '≠',
      'está en', 'no está en', 'incluye alguna de', 'no incluye ninguna de', 'es sí', 'es no',
    ])
  })

  it('labels every effect', () => {
    expect(EFFECTS.map((e) => EFFECT_LABELS[e])).toEqual([
      'Descartar',
      'Por validar',
      'Requiere tu aprobación',
      'Alerta',
      'Sumar puntos',
      'Prioridad baja',
      'Plan B',
      'Lista sin consultar',
    ])
  })

  it('blocks on missing data only for posting age, remote, contract modes and salary', () => {
    expect(RULE_FIELDS.filter((f) => FIELD_DEFAULT_ON_MISSING[f] === 'block')).toEqual([
      'days_since_posted',
      'remote_from_country',
      'contract_modes',
      'salary_usd_month',
    ])
    expect(RULE_FIELDS.filter((f) => FIELD_DEFAULT_ON_MISSING[f] === 'skip')).toHaveLength(9)
  })
})

describe('describeRule', () => {
  it('reads a single-condition rule as "Si … → …"', () => {
    expect(
      describeRule(customRule([{ field: 'days_since_posted', operator: 'gt', value: 21 }], 'discard')),
    ).toBe('Si Días desde publicación > 21 → Descartar')
  })

  it('joins several conditions with " y " and shows Spanish value labels', () => {
    expect(
      describeRule(
        customRule(
          [
            { field: 'industry', operator: 'eq', value: 'Pagos' },
            { field: 'company_list', operator: 'neq', value: 'exception' },
          ],
          'discard',
        ),
      ),
    ).toBe('Si Industria = Pagos y Lista de la empresa ≠ Excepción → Descartar')
  })

  it('formats lists, decimals and boolean operators', () => {
    expect(
      describeRule(
        customRule(
          [{ field: 'contract_modes', operator: 'none_in', value: ['direct', 'contractor', 'eor'] }],
          'discard',
        ),
      ),
    ).toBe('Si Modalidades no incluye ninguna de Directo, Contratista, EOR → Descartar')
    expect(
      describeRule(customRule([{ field: 'reputation_rating', operator: 'lt', value: 3.75 }], 'alert')),
    ).toBe('Si Reputación (nota) < 3.75 → Alerta')
    expect(
      describeRule(customRule([{ field: 'company_is_consultancy', operator: 'is_true' }], 'plan_b')),
    ).toBe('Si Es consultora es sí → Plan B')
    expect(
      describeRule(customRule([{ field: 'seniority', operator: 'in', value: ['junior', 'semi senior'] }], 'low_priority')),
    ).toBe('Si Seniority está en junior, semi senior → Prioridad baja')
  })

  it('shows the points of a points rule with its sign', () => {
    const condition: Condition = { field: 'industry', operator: 'eq', value: 'IA' }
    expect(describeRule(customRule([condition], 'points', { points: 5 }))).toBe(
      'Si Industria = IA → Sumar puntos (+5)',
    )
    expect(describeRule(customRule([condition], 'points', { points: -3 }))).toBe(
      'Si Industria = IA → Sumar puntos (−3)',
    )
  })
})

describe('evaluateRules with "Búsqueda general"', () => {
  it('passes a complete, healthy lead', () => {
    const r = evaluateRules(COMPLETE, RULES)
    expect(r).toEqual({
      outcome: 'ok',
      fired: [],
      blockers: [],
      alerts: [],
      points: 0,
      lowPriority: false,
      planB: false,
      readyWithoutAsking: false,
      discardReason: null,
    })
  })

  it('discards a posting older than 21 days with the rule as reason', () => {
    const r = evaluateRules(withFacts({ days_since_posted: 30 }), RULES)
    expect(r.outcome).toBe('discard')
    expect(r.discardReason).toBe('Si Días desde publicación > 21 → Descartar')
    expect(r.fired).toEqual([
      { ruleId: 'general-max-age', effect: 'discard', label: 'Si Días desde publicación > 21 → Descartar' },
    ])
  })

  it('blocks with missing data when remote-from-country is unknown', () => {
    for (const facts of [without('remote_from_country'), withFacts({ remote_from_country: null })]) {
      const r = evaluateRules(facts, RULES)
      expect(r.outcome).toBe('needs_validation')
      expect(r.blockers).toEqual([
        {
          ruleId: 'general-remote-country',
          kind: 'missing_data',
          description: 'Falta dato: Remoto desde tu país',
          field: 'remote_from_country',
        },
      ])
      expect(r.fired).toEqual([])
    }
  })

  it('discards when the role is not remote from your country', () => {
    const r = evaluateRules(withFacts({ remote_from_country: 'no' }), RULES)
    expect(r.outcome).toBe('discard')
    expect(r.discardReason).toBe('Si Remoto desde tu país = no → Descartar')
  })

  it('asks for approval when salary is between floor and target, unless approved', () => {
    const r = evaluateRules(withFacts({ salary_usd_month: 2800 }), RULES)
    expect(r.outcome).toBe('needs_validation')
    expect(r.blockers).toEqual([
      { ruleId: 'general-salary-target', kind: 'approval', description: 'Salario entre piso y meta' },
    ])

    const approved = evaluateRules(withFacts({ salary_usd_month: 2800 }), RULES, ['general-salary-target'])
    expect(approved.outcome).toBe('ok')
    expect(approved.blockers).toEqual([])
    expect(approved.fired).toEqual([])
  })

  it('discards a salary below the floor', () => {
    const r = evaluateRules(withFacts({ salary_usd_month: 2400 }), RULES)
    expect(r.outcome).toBe('discard')
    expect(r.discardReason).toBe('Si Salario USD/mes < 2500 → Descartar')
  })

  it('does not discard when the discard rule was approved for this lead', () => {
    const r = evaluateRules(withFacts({ days_since_posted: 30 }), RULES, ['general-max-age'])
    expect(r.outcome).toBe('ok')
    expect(r.discardReason).toBeNull()
    expect(r.fired).toEqual([])
  })

  it('asks to validate an unverified posting with the rule note', () => {
    const r = evaluateRules(withFacts({ verified_official: false }), RULES)
    expect(r.outcome).toBe('needs_validation')
    expect(r.blockers).toEqual([
      { ruleId: 'general-verified', kind: 'validation', description: 'Verificar en sitio oficial o ATS' },
    ])
  })

  it('compares industry ignoring case, accents and surrounding spaces', () => {
    for (const industry of ['PAGOS', '  págos ', 'pagos']) {
      const r = evaluateRules(withFacts({ industry }), RULES)
      expect(r.outcome).toBe('discard')
      expect(r.discardReason).toBe('Si Industria = Pagos y Lista de la empresa ≠ Excepción → Descartar')
    }
  })

  it('keeps a payments company listed as an exception', () => {
    const r = evaluateRules(withFacts({ industry: 'Pagos', company_list: 'exception' }), RULES)
    expect(r.outcome).toBe('ok')
  })

  it('discards a payments company that is in no list', () => {
    expect(evaluateRules(withFacts({ industry: 'Pagos', company_list: 'none' }), RULES).outcome).toBe('discard')
    // company_list is never missing: absent means 'none'
    expect(evaluateRules({ ...without('company_list'), industry: 'Pagos' }, RULES).outcome).toBe('discard')
  })

  it('discards a company in the excluded list', () => {
    const r = evaluateRules(withFacts({ company_list: 'excluded' }), RULES)
    expect(r.outcome).toBe('discard')
    expect(r.discardReason).toBe('Si Lista de la empresa = Excluida → Descartar')
  })

  it('does not block when the industry is unknown (skip)', () => {
    for (const facts of [without('industry'), withFacts({ industry: null })]) {
      const r = evaluateRules(facts, RULES)
      expect(r.outcome).toBe('ok')
      expect(r.blockers).toEqual([])
    }
  })

  it('marks consultancies as plan B', () => {
    const r = evaluateRules(withFacts({ company_is_consultancy: true }), RULES)
    expect(r.outcome).toBe('ok')
    expect(r.planB).toBe(true)
    expect(r.fired).toEqual([
      { ruleId: 'general-consultancy', effect: 'plan_b', label: 'Si Es consultora es sí → Plan B' },
    ])
  })

  it('alerts on low reputation', () => {
    const r = evaluateRules(withFacts({ reputation_rating: 3.5 }), RULES)
    expect(r.outcome).toBe('ok')
    expect(r.alerts).toEqual(['Si Reputación (nota) < 3.75 → Alerta'])
  })

  it('is ready without asking when everything passes and reputation is 4.2', () => {
    const r = evaluateRules(withFacts({ reputation_rating: 4.2, salary_usd_month: 3500 }), RULES)
    expect(r.outcome).toBe('ok')
    expect(r.readyWithoutAsking).toBe(true)
  })

  it('is not ready without asking while salary is unknown', () => {
    const r = evaluateRules({ ...without('salary_usd_month'), reputation_rating: 4.2 }, RULES)
    expect(r.outcome).toBe('needs_validation')
    expect(r.readyWithoutAsking).toBe(false)
    // one blocker per field even though two rules need the salary
    expect(r.blockers).toEqual([
      {
        ruleId: 'general-salary-floor',
        kind: 'missing_data',
        description: 'Falta dato: Salario USD/mes',
        field: 'salary_usd_month',
      },
    ])
  })

  it('is not ready without asking when the lead is discarded', () => {
    const r = evaluateRules(withFacts({ reputation_rating: 4.2, days_since_posted: 30 }), RULES)
    expect(r.outcome).toBe('discard')
    expect(r.readyWithoutAsking).toBe(false)
  })

  it('lets discard win over blockers and keeps the first discard reason', () => {
    const r = evaluateRules(
      withFacts({ days_since_posted: 30, remote_from_country: 'no', salary_usd_month: 2800 }),
      RULES,
    )
    expect(r.outcome).toBe('discard')
    expect(r.discardReason).toBe('Si Días desde publicación > 21 → Descartar')
    expect(r.blockers.map((b) => b.kind)).toEqual(['approval'])
  })

  it('ignores disabled rules', () => {
    const rules = RULES.map((rule) => (rule.id === 'general-max-age' ? { ...rule, enabled: false } : rule))
    const r = evaluateRules(withFacts({ days_since_posted: 30 }), rules)
    expect(r.outcome).toBe('ok')
    expect(r.fired).toEqual([])
  })

  it('discards when contract modes include none of direct, contractor, eor (none_in)', () => {
    expect(evaluateRules(withFacts({ contract_modes: ['full_time_local'] }), RULES).outcome).toBe('discard')
    expect(evaluateRules(withFacts({ contract_modes: ['EOR', 'full_time_local'] }), RULES).outcome).toBe('ok')
    const empty = evaluateRules(withFacts({ contract_modes: [] }), RULES)
    expect(empty.outcome).toBe('needs_validation')
    expect(empty.blockers).toEqual([
      { ruleId: 'general-contract-modes', kind: 'missing_data', description: 'Falta dato: Modalidades', field: 'contract_modes' },
    ])
  })

  it('reports one missing-data blocker per field, in rule order', () => {
    const r = evaluateRules({}, RULES)
    expect(r.outcome).toBe('needs_validation')
    expect(r.blockers.map((b) => b.description)).toEqual([
      'Falta dato: Días desde publicación',
      'Falta dato: Remoto desde tu país',
      'Falta dato: Modalidades',
      'Falta dato: Salario USD/mes',
    ])
    expect(r.blockers.map((b) => b.field)).toEqual([
      'days_since_posted',
      'remote_from_country',
      'contract_modes',
      'salary_usd_month',
    ])
  })

  it('drops the missing-data blocker of an approved rule', () => {
    const facts = without('salary_usd_month')
    const one = evaluateRules(facts, RULES, ['general-salary-floor'])
    expect(one.blockers).toEqual([
      {
        ruleId: 'general-salary-target',
        kind: 'missing_data',
        description: 'Falta dato: Salario USD/mes',
        field: 'salary_usd_month',
      },
    ])
    const both = evaluateRules(facts, RULES, ['general-salary-floor', 'general-salary-target'])
    expect(both.outcome).toBe('ok')
    expect(both.blockers).toEqual([])
  })
})

describe('evaluateRules with an accepted missing field (missing:<field> in approvedRuleIds)', () => {
  it('builds the marker from the field', () => {
    expect(missingFieldMarker('salary_usd_month')).toBe('missing:salary_usd_month')
  })

  it('a missing field with its marker raises no blocker and fires nothing', () => {
    const r = evaluateRules(without('salary_usd_month'), RULES, ['missing:salary_usd_month'])
    expect(r).toMatchObject({ outcome: 'ok', blockers: [], fired: [] })
  })

  it('once the field is known its rules apply again, marker or not', () => {
    const marker = ['missing:salary_usd_month']
    expect(evaluateRules(withFacts({ salary_usd_month: 2800 }), RULES, marker).blockers).toEqual([
      { ruleId: 'general-salary-target', kind: 'approval', description: 'Salario entre piso y meta' },
    ])
    expect(evaluateRules(withFacts({ salary_usd_month: 1200 }), RULES, marker)).toMatchObject({
      outcome: 'discard', discardReason: 'Si Salario USD/mes < 2500 → Descartar',
    })
    const bonus = customRule([{ field: 'salary_usd_month', operator: 'gte', value: 5000 }], 'points', { points: 10 })
    expect(evaluateRules({}, [bonus], marker)).toMatchObject({ points: 0, fired: [] })
    expect(evaluateRules({ salary_usd_month: 5200 }, [bonus], marker)).toMatchObject({
      points: 10, fired: [expect.objectContaining({ ruleId: 'custom', effect: 'points' })],
    })
  })

  it('an unmarked missing field of the same rule still blocks, and the rule never fires while a fact is missing', () => {
    const rule = customRule(
      [
        { field: 'remote_from_country', operator: 'eq', value: 'no' },
        { field: 'salary_usd_month', operator: 'lt', value: 2500 },
      ],
      'discard',
      { onMissing: 'block' },
    )
    expect(evaluateRules({}, [rule], ['missing:salary_usd_month'])).toMatchObject({
      outcome: 'needs_validation',
      fired: [],
      blockers: [{ ruleId: 'custom', kind: 'missing_data', description: 'Falta dato: Remoto desde tu país', field: 'remote_from_country' }],
    })
    expect(evaluateRules({ remote_from_country: 'no' }, [rule], ['missing:salary_usd_month']))
      .toMatchObject({ outcome: 'ok', blockers: [], fired: [] })
  })
})

describe('evaluateRules mechanics', () => {
  it('blocks on missing data only for discard, validation and approval effects', () => {
    const condition: Condition = { field: 'salary_usd_month', operator: 'lt', value: 3000 }
    for (const effect of ['discard', 'needs_validation', 'requires_approval'] as const) {
      const r = evaluateRules({}, [customRule([condition], effect, { onMissing: 'block' })])
      expect(r.blockers).toHaveLength(1)
    }
    for (const effect of ['alert', 'points', 'low_priority', 'plan_b', 'ready_without_asking'] as const) {
      const r = evaluateRules({}, [customRule([condition], effect, { onMissing: 'block', points: 5 })])
      expect(r).toMatchObject({ outcome: 'ok', blockers: [], fired: [] })
    }
  })

  it('does not block when onMissing is skip', () => {
    const r = evaluateRules({}, [
      customRule([{ field: 'salary_usd_month', operator: 'lt', value: 3000 }], 'discard', { onMissing: 'skip' }),
    ])
    expect(r).toMatchObject({ outcome: 'ok', blockers: [], fired: [] })
  })

  it('treats blank strings as missing data', () => {
    const r = evaluateRules({ remote_from_country: '  ' }, [
      customRule([{ field: 'remote_from_country', operator: 'eq', value: 'no' }], 'discard', { onMissing: 'block' }),
    ])
    expect(r.blockers.map((b) => b.description)).toEqual(['Falta dato: Remoto desde tu país'])
  })

  it('does not ask for missing data when another condition already fails', () => {
    const rule = customRule(
      [
        { field: 'remote_from_country', operator: 'eq', value: 'no' },
        { field: 'salary_usd_month', operator: 'lt', value: 2500 },
      ],
      'discard',
      { onMissing: 'block' },
    )
    expect(evaluateRules({ remote_from_country: 'yes' }, [rule])).toMatchObject({ outcome: 'ok', blockers: [] })
    expect(evaluateRules({ remote_from_country: 'no' }, [rule]).blockers).toEqual([
      { ruleId: 'custom', kind: 'missing_data', description: 'Falta dato: Salario USD/mes', field: 'salary_usd_month' },
    ])
  })

  it('sums points, flags low priority and uses notes for alerts and blockers', () => {
    const industry: Condition = { field: 'industry', operator: 'eq', value: 'IA' }
    const r = evaluateRules({ industry: 'ia' }, [
      customRule([industry], 'points', { id: 'a', points: 10 }),
      customRule([industry], 'points', { id: 'b', points: -3 }),
      customRule([industry], 'low_priority', { id: 'c' }),
      customRule([industry], 'alert', { id: 'd', note: 'Revisar stack' }),
      customRule([industry], 'requires_approval', { id: 'e' }),
    ])
    expect(r.points).toBe(7)
    expect(r.lowPriority).toBe(true)
    expect(r.alerts).toEqual(['Revisar stack'])
    expect(r.blockers).toEqual([
      { ruleId: 'e', kind: 'approval', description: 'Si Industria = IA → Requiere tu aprobación' },
    ])
    expect(r.fired.map((f) => f.ruleId)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('applies every operator', () => {
    expect(fires({ salary_usd_month: 2000 }, { field: 'salary_usd_month', operator: 'lt', value: 2500 })).toBe(true)
    expect(fires({ salary_usd_month: 2500 }, { field: 'salary_usd_month', operator: 'lt', value: 2500 })).toBe(false)
    expect(fires({ salary_usd_month: 2500 }, { field: 'salary_usd_month', operator: 'lte', value: 2500 })).toBe(true)
    expect(fires({ salary_usd_month: 2501 }, { field: 'salary_usd_month', operator: 'lte', value: 2500 })).toBe(false)
    expect(fires({ days_since_posted: 22 }, { field: 'days_since_posted', operator: 'gt', value: 21 })).toBe(true)
    expect(fires({ days_since_posted: 21 }, { field: 'days_since_posted', operator: 'gt', value: 21 })).toBe(false)
    expect(fires({ reputation_rating: 4 }, { field: 'reputation_rating', operator: 'gte', value: 4 })).toBe(true)
    expect(fires({ reputation_rating: 3.99 }, { field: 'reputation_rating', operator: 'gte', value: 4 })).toBe(false)
    expect(fires({ reputation_reviews: 10 }, { field: 'reputation_reviews', operator: 'eq', value: 10 })).toBe(true)
    expect(fires({ seniority: ' SENIOR ' }, { field: 'seniority', operator: 'eq', value: 'senior' })).toBe(true)
    expect(fires({ industry: 'IA' }, { field: 'industry', operator: 'neq', value: 'Pagos' })).toBe(true)
    expect(fires({ industry: 'Pagos' }, { field: 'industry', operator: 'neq', value: 'pagos' })).toBe(false)
    expect(fires({ seniority: 'Señor' }, { field: 'seniority', operator: 'in', value: ['junior', 'senor'] })).toBe(true)
    expect(fires({ seniority: 'Lead' }, { field: 'seniority', operator: 'in', value: ['junior', 'senior'] })).toBe(false)
    expect(fires({ seniority: 'Lead' }, { field: 'seniority', operator: 'not_in', value: ['junior', 'senior'] })).toBe(true)
    expect(fires({ seniority: 'Junior' }, { field: 'seniority', operator: 'not_in', value: ['junior', 'senior'] })).toBe(false)
    expect(fires({ contract_modes: ['EOR', 'full_time'] }, { field: 'contract_modes', operator: 'any_in', value: ['eor'] })).toBe(true)
    expect(fires({ contract_modes: ['full_time'] }, { field: 'contract_modes', operator: 'any_in', value: ['eor'] })).toBe(false)
    expect(fires({ contract_modes: ['Contractor'] }, { field: 'contract_modes', operator: 'none_in', value: ['direct', 'contractor'] })).toBe(false)
    expect(fires({ contract_modes: ['full_time'] }, { field: 'contract_modes', operator: 'none_in', value: ['direct', 'contractor'] })).toBe(true)
    expect(fires({ company_is_consultancy: true }, { field: 'company_is_consultancy', operator: 'is_true' })).toBe(true)
    expect(fires({ company_is_consultancy: false }, { field: 'company_is_consultancy', operator: 'is_true' })).toBe(false)
    expect(fires({ verified_official: false }, { field: 'verified_official', operator: 'is_false' })).toBe(true)
    expect(fires({ verified_official: true }, { field: 'verified_official', operator: 'is_false' })).toBe(false)
    expect(fires({ remote_from_country: 'yes' }, { field: 'remote_from_country', operator: 'is_true' })).toBe(true)
    expect(fires({ remote_from_country: 'no' }, { field: 'remote_from_country', operator: 'is_false' })).toBe(true)
  })
})

describe('field kinds', () => {
  it('types every field, with value labels for enum and list fields', () => {
    expect(Object.keys(FIELD_KINDS).sort()).toEqual([...RULE_FIELDS].sort())
    expect(FIELD_KINDS).toMatchObject({
      days_since_posted: 'number', salary_usd_month: 'number', reputation_rating: 'number', reputation_reviews: 'number',
      verified_official: 'boolean', company_is_consultancy: 'boolean',
      remote_from_country: 'enum', company_list: 'enum', opportunity_kind: 'enum',
      industry: 'text', role_type: 'text', seniority: 'text', contract_modes: 'list',
    })
    for (const f of RULE_FIELDS) {
      if (FIELD_KINDS[f] === 'enum' || FIELD_KINDS[f] === 'list') expect(VALUE_LABELS[f]).toBeDefined()
    }
  })

  it('offers the operators of each kind, all known', () => {
    expect(operatorsFor('salary_usd_month')).toEqual(['lt', 'lte', 'gt', 'gte', 'eq', 'neq'])
    expect(operatorsFor('verified_official')).toEqual(['is_true', 'is_false'])
    expect(operatorsFor('company_list')).toEqual(['eq', 'neq', 'in', 'not_in'])
    expect(operatorsFor('seniority')).toEqual(['eq', 'neq', 'in', 'not_in'])
    expect(operatorsFor('contract_modes')).toEqual(['any_in', 'none_in'])
    for (const f of RULE_FIELDS) for (const o of operatorsFor(f)) expect(OPERATORS).toContain(o)
  })
})
