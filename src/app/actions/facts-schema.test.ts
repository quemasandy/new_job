import { describe, expect, it } from 'vitest'
import { factsSchema, type FactsFormValues } from './facts-schema'

const base = (): FactsFormValues => ({
  postedAt: '', verified: false, verifiedUrl: '', remoteFromCountry: '', remoteNote: '', contractModes: [],
  salaryMin: '', salaryMax: '', salaryCurrency: '', salaryPeriod: '', salaryType: '', seniority: '', roleType: '',
  requiredSkills: '', kind: 'job', description: '', priority: 'medium', fraudFlag: false,
})

describe('factsSchema', () => {
  it('turns every empty field into null and no contract modes into null, never []', () => {
    const f = factsSchema.parse(base())
    expect(f).toMatchObject({
      postedAt: null, verifiedUrl: null, remoteFromCountry: null, remoteNote: null, contractModes: null,
      salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salaryType: null,
      seniority: null, roleType: null, requiredSkills: null, description: null, verified: false, fraudFlag: false,
    })
  })

  it('parses filled values: numbers, uppercase currency, local date, modes and skills', () => {
    const f = factsSchema.parse({
      ...base(), postedAt: '2026-12-01', remoteFromCountry: 'yes', contractModes: ['direct', 'eor'],
      salaryMin: ' 4000 ', salaryMax: '5000', salaryCurrency: 'eur', salaryPeriod: 'month', salaryType: 'published',
      requiredSkills: ' TypeScript, , Node ,', description: '  Rol remoto ', priority: 'high',
    })
    expect(f.postedAt).toEqual(new Date(2026, 11, 1))
    expect(f).toMatchObject({
      remoteFromCountry: 'yes', contractModes: ['direct', 'eor'], salaryMin: 4000, salaryMax: 5000,
      salaryCurrency: 'EUR', salaryPeriod: 'month', requiredSkills: ['TypeScript', 'Node'],
      description: 'Rol remoto', priority: 'high',
    })
  })

  it('keeps an http(s) verification link and rejects anything else', () => {
    expect(factsSchema.parse({ ...base(), verifiedUrl: 'https://acme.example/empleos/1' }).verifiedUrl).toBe('https://acme.example/empleos/1')
    expect(() => factsSchema.parse({ ...base(), verifiedUrl: 'javascript:alert(1)' }))
      .toThrow('La URL de verificación debe ser un enlace (https://…)')
  })

  it('rejects bad salaries, dates and unknown modes with a Spanish message', () => {
    expect(() => factsSchema.parse({ ...base(), salaryMin: '12,5' })).toThrow('entero')
    expect(() => factsSchema.parse({ ...base(), postedAt: '2026-02-30' })).toThrow('Fecha inválida')
    expect(factsSchema.safeParse({ ...base(), contractModes: ['x'] }).success).toBe(false)
  })
})
