import { describe, expect, it } from 'vitest'
import { STRATEGY_TEMPLATES } from '../../domain/strategy-templates'
import { opportunities, strategies } from '../schema'
import { createTestDb } from '../testing'
import { createCompany, setCompanyList, listCompanyLists } from './companies'
import {
  addRule, createStrategy, duplicateStrategy, ensureDefaultStrategies, getStrategy,
  listStrategies, moveRule, removeRule, setStrategyActive, updateRule, updateStrategy,
} from './strategies'

const general = STRATEGY_TEMPLATES.find((t) => t.name === 'Búsqueda general')!
const withoutIds = (rules: { id: string }[]) => rules.map((r) => ({ ...r, id: undefined }))

describe('strategies', () => {
  it('seeds the 3 templates once (idempotent)', () => {
    const db = createTestDb()
    ensureDefaultStrategies(db)
    ensureDefaultStrategies(db)
    const list = listStrategies(db)
    expect(list).toHaveLength(3)
    expect(list.find((s) => s.name === 'Búsqueda general')!.ruleCount).toBe(11)
  })

  it('does not seed when a strategy exists', () => {
    const db = createTestDb()
    db.delete(strategies).run()
    createStrategy(db, { ...general, name: 'Mía', rules: [] })
    ensureDefaultStrategies(db)
    expect(listStrategies(db).map((s) => s.name)).toEqual(['Mía'])
  })

  it('loads rules equal to the template except ids, in order', () => {
    const db = createTestDb()
    const s = listStrategies(db).find((x) => x.name === 'Búsqueda general')!
    const loaded = getStrategy(db, s.id)!
    expect(withoutIds(loaded.rules)).toEqual(withoutIds(general.rules))
    expect(loaded.rules.every((r) => /^\d+$/.test(r.id))).toBe(true)
    expect(loaded.goal).toEqual(general.goal)
    expect(loaded.weights).toEqual(general.weights)
    expect(getStrategy(db, 9999)).toBeNull()
  })

  it('duplicates config, rules and company lists, paused', () => {
    const db = createTestDb()
    const src = listStrategies(db)[0]
    const co = createCompany(db, { name: 'Acme' })
    setCompanyList(db, src.id, co.id, 'included')
    const copy = duplicateStrategy(db, src.id)
    expect(copy.name).toBe(`${src.name} (copia)`)
    expect(copy.active).toBe(false)
    expect(copy.id).not.toBe(src.id)
    expect(withoutIds(copy.rules)).toEqual(withoutIds(getStrategy(db, src.id)!.rules))
    expect(listCompanyLists(db, copy.id).map((l) => l.companyName)).toEqual(['Acme'])
    expect(listStrategies(db)).toHaveLength(4)
  })

  it('updates and toggles active', () => {
    const db = createTestDb()
    const id = listStrategies(db)[0].id
    expect(updateStrategy(db, id, { threshold: 55, description: 'x' })).toMatchObject({ threshold: 55, description: 'x' })
    expect(setStrategyActive(db, id, false).active).toBe(false)
  })

  it('updateStrategy validates weights and threshold and stamps updatedAt', () => {
    const db = createTestDb()
    const s = listStrategies(db)[0]
    const zero = { fit: 0, compensation: 0, growth: 0, company_quality: 0, hire_probability: 0 }
    expect(() => updateStrategy(db, s.id, { weights: zero })).toThrow('Al menos un peso debe ser mayor que 0')
    expect(() => updateStrategy(db, s.id, { threshold: 101 })).toThrow('El umbral va de 0 a 100')
    expect(() => updateStrategy(db, s.id, { threshold: -1 })).toThrow('El umbral va de 0 a 100')
    expect(() => updateStrategy(db, s.id, { threshold: 50.5 })).toThrow('El umbral va de 0 a 100')
    expect(updateStrategy(db, s.id, { threshold: 0, weights: { ...zero, fit: 2 } }).threshold).toBe(0)
    const later = new Date(Date.now() + 60_000)
    const u = updateStrategy(db, s.id, { description: 'y' }, later)
    expect(u.updatedAt).toEqual(later)
  })

  it('counts only active opportunities per strategy', () => {
    const db = createTestDb()
    const id = listStrategies(db)[0].id
    const co = createCompany(db, { name: 'Acme' })
    const base = { companyId: co.id, strategyId: id, title: 't', stageChangedAt: new Date() }
    db.insert(opportunities).values([
      { ...base, key: 'a' }, { ...base, key: 'b', status: 'closed' },
    ]).run()
    expect(listStrategies(db).find((s) => s.id === id)!.activeOpportunities).toBe(1)
  })

  describe('rules', () => {
    const cond = [{ field: 'salary_usd_month', operator: 'gte', value: 1 }] as const
    const newRule = { conditions: [...cond], effect: 'alert', enabled: true, onMissing: 'skip' } as const

    it('addRule appends; updateRule patches', () => {
      const db = createTestDb()
      const id = listStrategies(db)[0].id
      const before = getStrategy(db, id)!.rules.length
      const r = addRule(db, id, { ...newRule, conditions: [...cond], note: 'n' })
      const rules = getStrategy(db, id)!.rules
      expect(rules).toHaveLength(before + 1)
      expect(rules.at(-1)!.id).toBe(r.id)
      const u = updateRule(db, Number(r.id), { enabled: false, points: 3 })
      expect(u).toMatchObject({ enabled: false, points: 3, note: 'n', id: r.id })
    })

    it('rejects rules with no conditions', () => {
      const db = createTestDb()
      const id = listStrategies(db)[0].id
      expect(() => addRule(db, id, { ...newRule, conditions: [] })).toThrow('Una regla necesita al menos una condición')
      const r = addRule(db, id, { ...newRule, conditions: [...cond] })
      expect(() => updateRule(db, Number(r.id), { conditions: [] })).toThrow('Una regla necesita al menos una condición')
    })

    it('rejects a points rule without a non-zero integer amount', () => {
      const db = createTestDb()
      const id = listStrategies(db)[0].id
      const points = { ...newRule, conditions: [...cond], effect: 'points' as const }
      for (const bad of [undefined, 0, 1.5, Number.NaN]) {
        expect(() => addRule(db, id, { ...points, points: bad })).toThrow('Indica los puntos de la regla')
      }
      expect(addRule(db, id, { ...points, points: -5 }).points).toBe(-5)
      const r = addRule(db, id, { ...newRule, conditions: [...cond] })
      expect(() => updateRule(db, Number(r.id), { effect: 'points' })).toThrow('Indica los puntos de la regla')
      expect(updateRule(db, Number(r.id), { effect: 'points', points: 4 }).points).toBe(4)
    })

    it('moveRule reorders and renumbers; removeRule closes the gap', () => {
      const db = createTestDb()
      const id = listStrategies(db)[0].id
      const ids = () => getStrategy(db, id)!.rules.map((r) => r.id)
      const [a, b, c] = ids()
      moveRule(db, Number(c), 0)
      expect(ids().slice(0, 3)).toEqual([c, a, b])
      moveRule(db, Number(c), 99)
      expect(ids().at(-1)).toBe(c)
      removeRule(db, Number(a))
      expect(ids()).not.toContain(a)
      expect(ids()[0]).toBe(b)
    })
  })
})
