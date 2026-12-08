import { describe, expect, it } from 'vitest'
import { createTestDb } from '../testing'
import {
  addCase, addCvVersion, addForbiddenPhrase, addSkill, addTruthRule, listCases, listCvVersions,
  listForbiddenPhrases, listSkills, listTruthRules, removeCase, removeForbiddenPhrase, removeSkill,
  removeTruthRule, setCvVersionStatus, updateCase, updateSkill,
} from './profile-extras'

describe('cv versions', () => {
  it('adds trimmed, lists by label and toggles the status', () => {
    const db = createTestDb()
    const b = addCvVersion(db, { label: ' Backend ', text: ' texto ', fileName: 'b.pdf' })
    addCvVersion(db, { label: 'Analista', text: 'x' })
    expect(b.label).toBe('Backend')
    expect(b.status).toBe('allowed')
    expect(listCvVersions(db).map((v) => v.label)).toEqual(['Analista', 'Backend'])
    expect(setCvVersionStatus(db, b.id, 'forbidden').status).toBe('forbidden')
  })

  it('requires a label and text, and the version must exist', () => {
    const db = createTestDb()
    expect(() => addCvVersion(db, { label: ' ', text: 'x' })).toThrow('Escribe la etiqueta de la versión')
    expect(() => addCvVersion(db, { label: 'a', text: '  ' })).toThrow('El CV no tiene texto')
    expect(() => setCvVersionStatus(db, 99, 'forbidden')).toThrow('La versión de CV no existe')
  })
})

describe('truth rules and forbidden phrases', () => {
  it('adds, lists and removes', () => {
    const db = createTestDb()
    const r = addTruthRule(db, ' Soy Software Engineer ')
    expect(r.statement).toBe('Soy Software Engineer')
    expect(listTruthRules(db)).toHaveLength(1)
    expect(() => addTruthRule(db, ' ')).toThrow('Escribe la regla')
    removeTruthRule(db, r.id)
    expect(listTruthRules(db)).toEqual([])

    const p = addForbiddenPhrase(db, ' apasionado ')
    expect(p.phrase).toBe('apasionado')
    expect(() => addForbiddenPhrase(db, '')).toThrow('Escribe la frase')
    removeForbiddenPhrase(db, p.id)
    expect(listForbiddenPhrases(db)).toEqual([])
  })
})

describe('cases', () => {
  it('adds, updates, lists and removes', () => {
    const db = createTestDb()
    const c = addCase(db, { title: ' Migración ', skills: [' sql ', '', 'sql', 'go'], evidenceUrl: ' ' })
    expect(c.title).toBe('Migración')
    expect(c.skills).toEqual(['sql', 'go'])
    expect(c.evidenceUrl).toBeNull()
    const u = updateCase(db, c.id, { title: 'Migración 2', result: 'Ahorro', evidenceUrl: 'https://x.test' })
    expect(u.result).toBe('Ahorro')
    expect(u.evidenceUrl).toBe('https://x.test')
    expect(u.skills).toEqual(['sql', 'go'])
    expect(listCases(db)).toHaveLength(1)
    expect(() => addCase(db, { title: ' ' })).toThrow('Escribe el título del caso')
    expect(() => updateCase(db, 99, { title: 'a' })).toThrow('El caso no existe')
    removeCase(db, c.id)
    expect(listCases(db)).toEqual([])
  })
})

describe('skills', () => {
  it('adds, updates, lists and removes', () => {
    const db = createTestDb()
    const s = addSkill(db, { name: ' TypeScript ', years: 4 })
    expect(s.level).toBe('have')
    const u = updateSkill(db, s.id, { level: 'learning', years: null })
    expect(u.level).toBe('learning')
    expect(u.years).toBeNull()
    expect(u.name).toBe('TypeScript')
    expect(() => addSkill(db, { name: ' ' })).toThrow('Escribe la habilidad')
    expect(listSkills(db)).toHaveLength(1)
    removeSkill(db, s.id)
    expect(listSkills(db)).toEqual([])
    expect(() => updateSkill(db, s.id, { name: 'x' })).toThrow('La habilidad no existe')
  })
})
