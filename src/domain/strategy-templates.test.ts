import { describe, expect, it } from 'vitest'
import { FIELD_DEFAULT_ON_MISSING, describeRule, evaluateRules } from './rules'
import { DEFAULT_THRESHOLD, DEFAULT_WEIGHTS } from './score-criteria'
import { STRATEGY_TEMPLATES, type StrategyConfig } from './strategy-templates'

const GENERAL_RULES = [
  'Si Días desde publicación > 21 → Descartar',
  'Si Remoto desde tu país = no → Descartar',
  'Si Verificada en sitio oficial es no → Por validar',
  'Si Modalidades no incluye ninguna de Directo, Contratista, EOR → Descartar',
  'Si Salario USD/mes < 2500 → Descartar',
  'Si Salario USD/mes < 3000 → Requiere tu aprobación',
  'Si Lista de la empresa = Excluida → Descartar',
  'Si Industria = Pagos y Lista de la empresa ≠ Excepción → Descartar',
  'Si Es consultora es sí → Plan B',
  'Si Reputación (nota) < 3.75 → Alerta',
  'Si Reputación (nota) ≥ 4 → Lista sin consultar',
]
const PAYMENTS_RULE = 'Si Industria = Pagos y Lista de la empresa ≠ Excepción → Descartar'

function template(name: string): StrategyConfig {
  const found = STRATEGY_TEMPLATES.find((t) => t.name === name)
  if (!found) throw new Error(`Missing template ${name}`)
  return found
}

const describeAll = (t: StrategyConfig) => t.rules.map(describeRule)

describe('STRATEGY_TEMPLATES', () => {
  it('has the three default strategies in order', () => {
    expect(STRATEGY_TEMPLATES.map((t) => t.name)).toEqual([
      'Búsqueda general',
      'Nubank',
      'Socios Anthropic (plan B)',
    ])
  })

  it('"Búsqueda general" runs Wed/Sat 10:00 with its goal and 11 rules', () => {
    const t = template('Búsqueda general')
    expect(t.schedule).toEqual({ days: [3, 6], time: '10:00' })
    expect(t.goal.roles).toEqual([
      { name: 'IA aplicada/FDE', priority: 'high' },
      { name: 'Backend senior/plataforma/integraciones', priority: 'high' },
    ])
    expect(t.goal.industries).toEqual(['IA', 'SaaS B2B', 'Devtools', 'E-commerce', 'MarTech'])
    expect(t.goal.avoidIndustries).toEqual(['Pagos'])
    expect(describeAll(t)).toEqual(GENERAL_RULES)
    expect(t.rules.find((r) => r.effect === 'needs_validation')?.note).toBe('Verificar en sitio oficial o ATS')
    expect(t.rules.find((r) => r.effect === 'requires_approval')?.note).toBe('Salario entre piso y meta')
  })

  it('"Búsqueda general" carries red flags and the three finalist questions for the agent', () => {
    const { freeCriteria } = template('Búsqueda general')
    for (const text of [
      'guardias nocturnas',
      'mantenimiento legado',
      'rol demasiado comercial',
      '¿Qué hace la empresa?',
      '¿Qué parte puedes demostrar con un caso real?',
      '¿Qué requisito te deja fuera?',
    ]) {
      expect(freeCriteria).toContain(text)
    }
  })

  it('"Nubank" runs Mon/Thu 10:00 with the same rules except payments', () => {
    const t = template('Nubank')
    expect(t.schedule).toEqual({ days: [1, 4], time: '10:00' })
    expect(describeAll(t)).toEqual(GENERAL_RULES.filter((d) => d !== PAYMENTS_RULE))
    expect(evaluateRules({ industry: 'Pagos', company_list: 'none' }, t.rules).outcome).not.toBe('discard')
  })

  it('"Socios Anthropic (plan B)" keeps the same rules and flags its plan B list', () => {
    const t = template('Socios Anthropic (plan B)')
    expect(describeAll(t)).toEqual([...GENERAL_RULES, 'Si Lista de la empresa = Plan B → Plan B'])
    expect(evaluateRules({ company_list: 'plan_b' }, t.rules).planB).toBe(true)
  })

  it('every template is complete and uses default weights and threshold', () => {
    for (const t of STRATEGY_TEMPLATES) {
      expect(t.description).not.toBe('')
      expect(t.freeCriteria).not.toBe('')
      expect(t.sources.length).toBeGreaterThan(0)
      expect(t.schedule.time).toMatch(/^\d{2}:\d{2}$/)
      expect(t.goal.roles.length).toBeGreaterThan(0)
      expect(t.weights).toEqual(DEFAULT_WEIGHTS)
      expect(t.threshold).toBe(DEFAULT_THRESHOLD)
      expect(t.autonomy).toEqual({ autoPrepare: true, maxPerRun: 5 })
      expect(t.companySuggestions).toBe('suggest')
    }
  })

  it('every rule is enabled with onMissing from its first condition field', () => {
    for (const t of STRATEGY_TEMPLATES) {
      for (const rule of t.rules) {
        expect(rule.enabled).toBe(true)
        expect(rule.onMissing).toBe(FIELD_DEFAULT_ON_MISSING[rule.conditions[0].field])
      }
    }
    const ready = template('Búsqueda general').rules.find((r) => r.effect === 'ready_without_asking')
    expect(ready?.onMissing).toBe('skip')
  })

  it('uses stable, unique rule ids and does not share objects between templates', () => {
    const ids = STRATEGY_TEMPLATES.flatMap((t) => t.rules.map((r) => r.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(template('Búsqueda general').rules.map((r) => r.id)).toEqual([
      'general-max-age',
      'general-remote-country',
      'general-verified',
      'general-contract-modes',
      'general-salary-floor',
      'general-salary-target',
      'general-excluded-company',
      'general-payments',
      'general-consultancy',
      'general-low-reputation',
      'general-good-reputation',
    ])
    const [general, nubank] = STRATEGY_TEMPLATES
    expect(general.rules[0]).not.toBe(nubank.rules[0])
    expect(general.rules[0].conditions).not.toBe(nubank.rules[0].conditions)
    expect(general.weights).not.toBe(nubank.weights)
  })
})
