import { describe, expect, it } from 'vitest'
import { opportunities } from '../schema'
import { createTestDb } from '../testing'
import {
  DuplicateCompanyError, createCompany, findOrCreateCompany, listCompanies, listCompanyLists,
  listAllCompanyLists, removeCompanyFromList, setCompanyList, updateCompany,
} from './companies'
import { listStrategies } from './strategies'

describe('companies', () => {
  it('rejects a duplicate name regardless of case, accents and spacing', () => {
    const db = createTestDb()
    const a = createCompany(db, { name: 'Nubank' })
    let err: unknown
    try { createCompany(db, { name: '  NÚBANK ' }) } catch (e) { err = e }
    expect(err).toBeInstanceOf(DuplicateCompanyError)
    expect((err as DuplicateCompanyError).existingId).toBe(a.id)
  })

  it('findOrCreateCompany returns the existing one or creates', () => {
    const db = createTestDb()
    const a = createCompany(db, { name: 'Nubank' })
    expect(findOrCreateCompany(db, 'nubank').id).toBe(a.id)
    const b = findOrCreateCompany(db, 'Acme', { industry: 'x', source: 'agent' })
    expect(b).toMatchObject({ name: 'Acme', industry: 'x', source: 'agent' })
    expect(listCompanies(db)).toHaveLength(2)
  })

  it('renaming onto another company throws; renaming itself is fine', () => {
    const db = createTestDb()
    const a = createCompany(db, { name: 'Alpha' })
    const b = createCompany(db, { name: 'Beta' })
    expect(() => updateCompany(db, b.id, { name: 'ALPHA' })).toThrow(DuplicateCompanyError)
    expect(updateCompany(db, a.id, { name: 'ALPHA' }).name).toBe('ALPHA')
    expect(updateCompany(db, b.id, { industry: 'fin' }).industry).toBe('fin')
  })

  it('listCompanies sorts by name and counts only active opportunities', () => {
    const db = createTestDb()
    const b = createCompany(db, { name: 'beta' })
    const a = createCompany(db, { name: 'Alpha' })
    const base = { stageChangedAt: new Date(), title: 't' }
    db.insert(opportunities).values([
      { ...base, companyId: a.id, key: '1' },
      { ...base, companyId: a.id, key: '2' },
      { ...base, companyId: a.id, key: '3', status: 'closed' },
      { ...base, companyId: b.id, key: '4', status: 'won' },
    ]).run()
    const list = listCompanies(db)
    expect(list.map((c) => [c.name, c.activeOpportunities])).toEqual([['Alpha', 2], ['beta', 0]])
  })

  it('setCompanyList replaces the previous list', () => {
    const db = createTestDb()
    const s = listStrategies(db)[0].id
    const c = createCompany(db, { name: 'Acme' })
    setCompanyList(db, s, c.id, 'included')
    setCompanyList(db, s, c.id, 'excluded', 'suggested')
    const lists = listCompanyLists(db, s)
    expect(lists).toHaveLength(1)
    expect(lists[0]).toMatchObject({ list: 'excluded', status: 'suggested', companyName: 'Acme' })
    setCompanyList(db, s, c.id, 'plan_b')
    expect(listCompanyLists(db, s)[0]).toMatchObject({ list: 'plan_b', status: 'accepted' })
  })

  it('removeCompanyFromList deletes only the list entry', () => {
    const db = createTestDb()
    const s = listStrategies(db)[0].id
    const c = createCompany(db, { name: 'Acme' })
    setCompanyList(db, s, c.id, 'included')
    removeCompanyFromList(db, s, c.id)
    expect(listCompanyLists(db, s)).toEqual([])
    expect(listCompanies(db).map((x) => x.name)).toEqual(['Acme'])
    removeCompanyFromList(db, s, c.id)
  })

  it('listAllCompanyLists names the strategy of each entry', () => {
    const db = createTestDb()
    const [a, b] = listStrategies(db)
    const c = createCompany(db, { name: 'Acme' })
    setCompanyList(db, a.id, c.id, 'included')
    setCompanyList(db, b.id, c.id, 'excluded', 'suggested')
    expect(listAllCompanyLists(db)).toEqual([
      { companyId: c.id, strategyId: a.id, strategyName: a.name, list: 'included', status: 'accepted' },
      { companyId: c.id, strategyId: b.id, strategyName: b.name, list: 'excluded', status: 'suggested' },
    ])
  })
})
