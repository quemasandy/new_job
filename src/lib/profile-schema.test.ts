import { describe, expect, it } from 'vitest'
import { basicSchema, caseSchema, modesSchema, roleTypesSchema, salarySchema, skillSchema } from './profile-schema'

const msg = (s: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }, v: unknown) => {
  const r = s.safeParse(v)
  return r.success ? null : r.error!.issues[0].message
}

describe('profile schemas', () => {
  it('basic trims', () => {
    expect(basicSchema.parse({ fullName: ' Ana ', location: ' Quito ', country: 'Ecuador ', englishLevel: ' B2' }))
      .toEqual({ fullName: 'Ana', location: 'Quito', country: 'Ecuador', englishLevel: 'B2' })
  })

  it('salary: integers above 0 and floor not above target', () => {
    expect(salarySchema.parse({ target: '3000', floor: '2600' })).toEqual({ targetSalaryUsdMonth: 3000, floorSalaryUsdMonth: 2600 })
    expect(msg(salarySchema, { target: '2000', floor: '2600' })).toBe('El piso no puede superar la meta')
    expect(msg(salarySchema, { target: '3000', floor: '0' })).toBe('El piso debe ser un entero mayor que 0')
    expect(msg(salarySchema, { target: 'x', floor: '1' })).toBe('La meta debe ser un entero mayor que 0')
  })

  it('modes keep only known values', () => {
    expect(modesSchema.parse({ contractModes: ['eor', 'direct', 'eor'] })).toEqual({ contractModes: ['direct', 'eor'] })
    expect(msg(modesSchema, { contractModes: ['x'] })).not.toBeNull()
  })

  it('case: comma-separated skills, empty url ⇒ null', () => {
    const r = caseSchema.parse({ title: ' T ', context: '', actions: '', result: '', skills: 'sql, go, sql', evidenceUrl: ' ' })
    expect(r).toMatchObject({ title: 'T', skills: ['sql', 'go'], evidenceUrl: null })
    expect(msg(caseSchema, { title: ' ', context: '', actions: '', result: '', skills: '', evidenceUrl: '' })).toBe('Escribe el título del caso')
    expect(msg(caseSchema, { title: 'T', context: '', actions: '', result: '', skills: '', evidenceUrl: 'nope' })).toBe('La evidencia debe ser una URL http o https')
  })

  it('skill: name, level and optional years', () => {
    expect(skillSchema.parse({ name: ' Go ', level: 'learning', years: '' })).toEqual({ name: 'Go', level: 'learning', years: null })
    expect(skillSchema.parse({ name: 'Go', level: 'have', years: '4' }).years).toBe(4)
    expect(msg(skillSchema, { name: 'Go', level: 'have', years: '70' })).toBe('Los años van de 0 a 60')
    expect(msg(skillSchema, { name: ' ', level: 'have', years: '' })).toBe('Escribe la habilidad')
  })

  it('role types drop empties and repeats', () => {
    expect(roleTypesSchema.parse({ roleTypes: ['Backend', ' ', 'Backend', 'Data '] })).toEqual({ roleTypes: ['Backend', 'Data'] })
  })
})
