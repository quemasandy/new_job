import type { Priority } from './pipeline'
import { FIELD_DEFAULT_ON_MISSING, type Condition, type Effect, type Rule } from './rules'
import { DEFAULT_THRESHOLD, DEFAULT_WEIGHTS, type Weights } from './score-criteria'

export type StrategyConfig = {
  name: string
  description: string
  goal: {
    roles: { name: string; priority: Priority }[]
    industries: string[]
    avoidIndustries: string[]
    planBNote: string
  }
  /** Free-text criteria for the agent. */
  freeCriteria: string
  sources: string[]
  /** Days of the week (0 = Sunday … 6 = Saturday) and local time HH:mm. */
  schedule: { days: number[]; time: string }
  autonomy: { autoPrepare: boolean; maxPerRun: number }
  companySuggestions: 'suggest' | 'auto'
  weights: Weights
  threshold: number
  rules: Rule[]
}

function rule(
  id: string,
  conditions: Condition[],
  effect: Effect,
  extra: Pick<Rule, 'note' | 'points'> = {},
): Rule {
  return {
    id,
    conditions,
    effect,
    ...extra,
    enabled: true,
    onMissing: FIELD_DEFAULT_ON_MISSING[conditions[0].field],
  }
}

/** Rules from dot's guide; ids are `${prefix}-<name>`. */
function baseRules(prefix: string, { payments }: { payments: boolean }): Rule[] {
  const id = (name: string) => `${prefix}-${name}`
  return [
    rule(id('max-age'), [{ field: 'days_since_posted', operator: 'gt', value: 21 }], 'discard'),
    rule(id('remote-country'), [{ field: 'remote_from_country', operator: 'eq', value: 'no' }], 'discard'),
    rule(id('verified'), [{ field: 'verified_official', operator: 'is_false' }], 'needs_validation', {
      note: 'Verificar en sitio oficial o ATS',
    }),
    rule(
      id('contract-modes'),
      [{ field: 'contract_modes', operator: 'none_in', value: ['direct', 'contractor', 'eor'] }],
      'discard',
    ),
    rule(id('salary-floor'), [{ field: 'salary_usd_month', operator: 'lt', value: 2500 }], 'discard'),
    rule(id('salary-target'), [{ field: 'salary_usd_month', operator: 'lt', value: 3000 }], 'requires_approval', {
      note: 'Salario entre piso y meta',
    }),
    rule(id('excluded-company'), [{ field: 'company_list', operator: 'eq', value: 'excluded' }], 'discard'),
    ...(payments
      ? [
          rule(
            id('payments'),
            [
              { field: 'industry', operator: 'eq', value: 'Pagos' },
              { field: 'company_list', operator: 'neq', value: 'exception' },
            ],
            'discard',
          ),
        ]
      : []),
    rule(id('consultancy'), [{ field: 'company_is_consultancy', operator: 'is_true' }], 'plan_b'),
    rule(id('low-reputation'), [{ field: 'reputation_rating', operator: 'lt', value: 3.75 }], 'alert'),
    rule(id('good-reputation'), [{ field: 'reputation_rating', operator: 'gte', value: 4.0 }], 'ready_without_asking'),
  ]
}

const FREE_CRITERIA = [
  'Señales rojas: guardias nocturnas, mantenimiento legado, rol demasiado comercial.',
  'Para cada finalista responde:',
  '1. ¿Qué hace la empresa?',
  '2. ¿Qué parte puedes demostrar con un caso real?',
  '3. ¿Qué requisito te deja fuera?',
].join('\n')

function targetRoles(): StrategyConfig['goal']['roles'] {
  return [
    { name: 'IA aplicada/FDE', priority: 'high' },
    { name: 'Backend senior/plataforma/integraciones', priority: 'high' },
  ]
}

const COMMON = {
  freeCriteria: FREE_CRITERIA,
  companySuggestions: 'suggest',
  threshold: DEFAULT_THRESHOLD,
} as const

export const STRATEGY_TEMPLATES: StrategyConfig[] = [
  {
    ...COMMON,
    name: 'Búsqueda general',
    description: 'Empleo remoto internacional en IA aplicada y backend senior.',
    goal: {
      roles: targetRoles(),
      industries: ['IA', 'SaaS B2B', 'Devtools', 'E-commerce', 'MarTech'],
      avoidIndustries: ['Pagos'],
      planBNote: 'Consultoras y socios de Anthropic, solo como plan B.',
    },
    sources: ['Greenhouse', 'Lever', 'Ashby', 'Sitios de empleo de las empresas'],
    schedule: { days: [3, 6], time: '10:00' },
    autonomy: { autoPrepare: false, maxPerRun: 5 },
    weights: { ...DEFAULT_WEIGHTS },
    rules: baseRules('general', { payments: true }),
  },
  {
    ...COMMON,
    name: 'Nubank',
    description: 'Vacantes de Nubank, revisadas dos veces por semana.',
    goal: {
      roles: targetRoles(),
      industries: ['Fintech'],
      avoidIndustries: [],
      planBNote: '',
    },
    sources: ['Sitio de empleo de Nubank'],
    schedule: { days: [1, 4], time: '10:00' },
    autonomy: { autoPrepare: false, maxPerRun: 5 },
    weights: { ...DEFAULT_WEIGHTS },
    rules: baseRules('nubank', { payments: false }),
  },
  {
    ...COMMON,
    name: 'Socios Anthropic (plan B)',
    description: 'Empresas socias de Anthropic, como plan B.',
    goal: {
      roles: targetRoles(),
      industries: ['IA', 'Consultoría tecnológica'],
      avoidIndustries: ['Pagos'],
      planBNote: 'Todas sus empresas van en la lista Plan B.',
    },
    sources: ['Sitios de empleo de los socios de Anthropic'],
    schedule: { days: [5], time: '10:00' },
    autonomy: { autoPrepare: false, maxPerRun: 5 },
    weights: { ...DEFAULT_WEIGHTS },
    rules: [
      ...baseRules('anthropic-partners', { payments: true }),
      rule('anthropic-partners-plan-b-list', [{ field: 'company_list', operator: 'eq', value: 'plan_b' }], 'plan_b'),
    ],
  },
]
