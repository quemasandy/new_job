import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { closeDb, getDb } from './client'
import { listStrategies } from './repo/strategies'

let dir: string

describe('getDb', () => {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jas-'))
  })

  afterEach(() => {
    closeDb()
    delete process.env.JAS_DB_PATH
    fs.rmSync(dir, { recursive: true, force: true })
    expect(fs.existsSync(dir)).toBe(false)
  })

  it('honours JAS_DB_PATH, creates the folder, migrates and seeds; is a singleton', () => {
    const file = path.join(dir, 'nested', 'jas.db')
    process.env.JAS_DB_PATH = file
    const db = getDb()
    expect(fs.existsSync(file)).toBe(true)
    expect(getDb()).toBe(db)
    expect(listStrategies(db)).toHaveLength(3)
    closeDb()
    expect(getDb()).not.toBe(db)
  })
})
