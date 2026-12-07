import { describe, expect, it } from 'vitest'
import { autonomySchema, objectiveSchema, scheduleSchema, scoringSchema } from './strategy-schema'

const msg = (s: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }, v: unknown) => {
  const r = s.safeParse(v)
  return r.success ? null : r.error!.issues[0].message
}

describe('strategy schemas', () => {
  it('objective drops empty roles and repeated industries', () => {
    expect(objectiveSchema.parse({
      name: ' Mi estrategia ', description: '', roles: [{ name: ' ', priority: 'high' }, { name: 'Backend', priority: 'medium' }],
      industries: ['IA', ' IA ', ''], avoidIndustries: [], planBNote: '',
    })).toMatchObject({ name: 'Mi estrategia', roles: [{ name: 'Backend', priority: 'medium' }], industries: ['IA'] })
    expect(msg(objectiveSchema, { name: ' ', description: '', roles: [], industries: [], avoidIndustries: [], planBNote: '' }))
      .toBe('La estrategia necesita un nombre')
  })

  it('schedule validates HH:mm and sorts the days', () => {
    expect(scheduleSchema.parse({ days: [6, 3, 3], time: '10:00' })).toEqual({ days: [3, 6], time: '10:00' })
    expect(msg(scheduleSchema, { days: [1], time: '25:00' })).toBe('La hora va como HH:mm, por ejemplo 10:00')
  })

  it('autonomy caps per run at 0 to 50', () => {
    const ok = { autoPrepare: true, companySuggestions: 'auto' as const }
    expect(autonomySchema.parse({ ...ok, maxPerRun: 50 }).maxPerRun).toBe(50)
    expect(msg(autonomySchema, { ...ok, maxPerRun: 51 })).toBe('El tope por corrida va de 0 a 50')
    expect(msg(autonomySchema, { ...ok, maxPerRun: 2.5 })).toBe('El tope por corrida va de 0 a 50')
  })

  it('scoring needs a positive weight and a threshold from 0 to 100', () => {
    const w = (n: string) => ({ fit: n, compensation: n, growth: n, company_quality: n, hire_probability: n })
    expect(scoringSchema.parse({ weights: { ...w('0'), fit: '1,5' }, threshold: '60' }))
      .toMatchObject({ weights: { fit: 1.5, growth: 0 }, threshold: 60 })
    expect(msg(scoringSchema, { weights: w('0'), threshold: '60' })).toBe('Al menos un peso debe ser mayor que 0')
    expect(msg(scoringSchema, { weights: w('1'), threshold: '101' })).toBe('El umbral va de 0 a 100')
    expect(msg(scoringSchema, { weights: { ...w('1'), fit: '-1' }, threshold: '60' })).toBe('Los pesos son números desde 0')
  })
})
