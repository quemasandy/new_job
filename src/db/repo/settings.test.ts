import { describe, expect, it } from 'vitest'
import { DEFAULT_STALL_DAYS } from '../../domain/today'
import { settings } from '../schema'
import { createTestDb } from '../testing'
import { getProfile, updateProfile } from './profile'
import { getSettings, updateSettings } from './settings'

describe('settings', () => {
  it('returns defaults without duplicating the row', () => {
    const db = createTestDb()
    const a = getSettings(db)
    const b = getSettings(db)
    expect(b.id).toBe(a.id)
    expect(db.select().from(settings).all()).toHaveLength(1)
    expect(a.followUpCadence).toEqual([5, 7])
    expect(a.stallDays).toEqual(DEFAULT_STALL_DAYS)
    expect(a.hoursPerMonth).toBe(160)
    expect(a.backupKeep).toBe(30)
    expect(a.userId).toBe('local')
  })

  it('updates and returns the row', () => {
    const db = createTestDb()
    const u = updateSettings(db, { weeklyApplicationsGoal: 4, fxRates: { EUR: 1.1 }, stageAssignees: { applied: 'agent' } })
    expect(u.weeklyApplicationsGoal).toBe(4)
    expect(getSettings(db).fxRates).toEqual({ EUR: 1.1 })
    expect(getSettings(db).stageAssignees).toEqual({ applied: 'agent' })
    expect(db.select().from(settings).all()).toHaveLength(1)
  })
})

describe('profile', () => {
  it('defaults: target 3000, floor 2500, single row', () => {
    const db = createTestDb()
    const p = getProfile(db)
    expect(getProfile(db).id).toBe(p.id)
    expect(p.targetSalaryUsdMonth).toBe(3000)
    expect(p.floorSalaryUsdMonth).toBe(2500)
    expect(p.contractModes).toEqual(['direct', 'contractor', 'eor'])
    expect(p.fullName).toBe('')
    expect(p.roleTypes).toEqual([])
  })

  it('updates', () => {
    const db = createTestDb()
    const p = updateProfile(db, { fullName: 'Ana', roleTypes: ['pm'] })
    expect(p.fullName).toBe('Ana')
    expect(getProfile(db).roleTypes).toEqual(['pm'])
  })
})
