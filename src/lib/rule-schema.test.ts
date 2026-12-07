import { describe, expect, it } from 'vitest'
import { conditionInputSchema, defaultOnMissing, ruleInputSchema } from './rule-schema'

const parse = (c: unknown) => conditionInputSchema.safeParse(c)
const error = (c: unknown) => {
  const r = parse(c)
  return r.success ? null : r.error.issues[0].message
}

describe('conditionInputSchema', () => {
  it('parses numbers with a comma or a dot', () => {
    expect(parse({ field: 'reputation_rating', operator: 'lt', value: '3,75' }).data)
      .toEqual({ field: 'reputation_rating', operator: 'lt', value: 3.75 })
    expect(parse({ field: 'days_since_posted', operator: 'gt', value: ' 21 ' }).data)
      .toEqual({ field: 'days_since_posted', operator: 'gt', value: 21 })
    expect(error({ field: 'days_since_posted', operator: 'gt', value: '' })).toBe('Escribe un número en Días desde publicación')
    expect(error({ field: 'days_since_posted', operator: 'gt', value: 'abc' })).toBe('Escribe un número en Días desde publicación')
  })

  it('takes no value for booleans', () => {
    expect(parse({ field: 'verified_official', operator: 'is_false', value: 'x' }).data)
      .toEqual({ field: 'verified_official', operator: 'is_false' })
  })

  it('checks enum values against the labelled ones', () => {
    expect(parse({ field: 'remote_from_country', operator: 'eq', value: 'no' }).data)
      .toEqual({ field: 'remote_from_country', operator: 'eq', value: 'no' })
    expect(parse({ field: 'company_list', operator: 'in', value: ['excluded', 'plan_b'] }).data)
      .toEqual({ field: 'company_list', operator: 'in', value: ['excluded', 'plan_b'] })
    expect(error({ field: 'remote_from_country', operator: 'eq', value: 'quizá' })).toBe('Elige un valor válido para Remoto desde tu país')
    expect(error({ field: 'company_list', operator: 'in', value: [] })).toBe('Elige al menos un valor para Lista de la empresa')
  })

  it('splits free text by commas for in / not_in', () => {
    expect(parse({ field: 'seniority', operator: 'eq', value: ' junior ' }).data)
      .toEqual({ field: 'seniority', operator: 'eq', value: 'junior' })
    expect(parse({ field: 'industry', operator: 'in', value: 'Banca, Fintech ,, Seguros' }).data)
      .toEqual({ field: 'industry', operator: 'in', value: ['Banca', 'Fintech', 'Seguros'] })
    expect(error({ field: 'seniority', operator: 'eq', value: '  ' })).toBe('Escribe un valor para Seniority')
    expect(error({ field: 'industry', operator: 'in', value: ' , ' })).toBe('Escribe al menos un valor para Industria')
  })

  it('takes lists of contract modes', () => {
    expect(parse({ field: 'contract_modes', operator: 'any_in', value: ['eor'] }).data)
      .toEqual({ field: 'contract_modes', operator: 'any_in', value: ['eor'] })
    expect(error({ field: 'contract_modes', operator: 'any_in', value: ['xx'] })).toBe('Elige un valor válido para Modalidades')
  })

  it('rejects an operator the field does not offer', () => {
    expect(error({ field: 'seniority', operator: 'lt', value: '3' })).toBe('Ese operador no sirve para Seniority')
    expect(error({ field: 'nope', operator: 'eq', value: '3' })).not.toBeNull()
  })
})

describe('ruleInputSchema', () => {
  const cond = { field: 'seniority', operator: 'eq', value: 'junior' }
  const base = { conditions: [cond], effect: 'discard', note: '', enabled: true, onMissing: 'skip' }

  it('requires at least one condition', () => {
    const r = ruleInputSchema.safeParse({ ...base, conditions: [] })
    expect(r.success ? null : r.error.issues[0].message).toBe('Una regla necesita al menos una condición')
  })

  it('requires non-zero integer points for "Sumar puntos" and drops them otherwise', () => {
    const msg = (v: unknown) => {
      const r = ruleInputSchema.safeParse(v)
      return r.success ? null : r.error.issues[0].message
    }
    expect(msg({ ...base, effect: 'points' })).toBe('Indica los puntos de la regla')
    expect(msg({ ...base, effect: 'points', points: '0' })).toBe('Indica los puntos de la regla')
    expect(msg({ ...base, effect: 'points', points: '2,5' })).toBe('Indica los puntos de la regla')
    expect(ruleInputSchema.parse({ ...base, effect: 'points', points: '-5' }).points).toBe(-5)
    expect(ruleInputSchema.parse({ ...base, points: '7' })).not.toHaveProperty('points')
  })

  it('trims the note and omits it when empty', () => {
    expect(ruleInputSchema.parse(base)).not.toHaveProperty('note')
    expect(ruleInputSchema.parse({ ...base, note: ' ojo ' }).note).toBe('ojo')
  })
})

describe('defaultOnMissing', () => {
  it('blocks when any field blocks by default, else skips', () => {
    expect(defaultOnMissing(['seniority'])).toBe('skip')
    expect(defaultOnMissing(['seniority', 'salary_usd_month'])).toBe('block')
    expect(defaultOnMissing([])).toBe('skip')
  })
})
