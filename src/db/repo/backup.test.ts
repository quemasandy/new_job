import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { closeDb, getDb } from '../client'
import { activities, companies } from '../schema'
import { createTestDb } from '../testing'
import { backupDirFor, backupNow, isBackupDue, listBackups, restoreBackup } from './backup'
import { getSettings, updateSettings } from './settings'

let dir: string
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jas-backup-')) })
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }) })

const local = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h, 0, 0)

describe('backupNow', () => {
  it('creates jas-YYYY-MM-DD.db, stores lastBackupAt and replaces a same-day backup', async () => {
    const db = createTestDb()
    const target = path.join(dir, 'nuevo', 'respaldos')
    const now = local(2026, 12, 8)
    const file = await backupNow(db, target, now)
    expect(file).toBe(path.join(target, 'jas-2026-12-08.db'))
    expect(fs.existsSync(file)).toBe(true)
    expect(getSettings(db).lastBackupAt).toEqual(now)
    await backupNow(db, target, local(2026, 12, 8, 18))
    expect(fs.readdirSync(target)).toEqual(['jas-2026-12-08.db'])
    const copy = new Database(file, { readonly: true })
    expect(copy.prepare("select count(*) as n from sqlite_master where name = 'opportunities'").get()).toEqual({ n: 1 })
    copy.close()
  })

  it('prunes to the newest backupKeep daily files and never touches the safety copies', async () => {
    const db = createTestDb()
    updateSettings(db, { backupKeep: 2 })
    fs.writeFileSync(path.join(dir, 'jas-antes-de-restaurar-20260101-000000.db'), 'x')
    fs.writeFileSync(path.join(dir, 'notas.txt'), 'x')
    for (const d of [1, 2, 3, 4]) await backupNow(db, dir, local(2026, 12, d))
    expect(fs.readdirSync(dir).sort()).toEqual([
      'jas-2026-12-03.db', 'jas-2026-12-04.db', 'jas-antes-de-restaurar-20260101-000000.db', 'notas.txt',
    ])
  })
})

describe('isBackupDue', () => {
  const now = local(2026, 12, 8)
  it('is due without a previous backup or after more than 24 h', () => {
    const base = { lastBackupAt: null }
    expect(isBackupDue(base, now)).toBe(true)
    expect(isBackupDue({ lastBackupAt: new Date(now.getTime() - 24 * 3600_000 - 1) }, now)).toBe(true)
    expect(isBackupDue({ lastBackupAt: new Date(now.getTime() - 24 * 3600_000) }, now)).toBe(false)
    expect(isBackupDue({ lastBackupAt: new Date(now.getTime() - 3600_000) }, now)).toBe(false)
  })
})

describe('backupDirFor', () => {
  it('uses the configured folder, else a default', () => {
    expect(backupDirFor({ backupDir: '/x/y' })).toBe('/x/y')
    expect(backupDirFor({ backupDir: null })).toMatch(/respaldos$/)
  })
})

describe('listBackups', () => {
  it('lists every jas-*.db newest first, and [] for a missing folder', async () => {
    expect(await listBackups(path.join(dir, 'no-existe'))).toEqual([])
    fs.writeFileSync(path.join(dir, 'jas-2026-12-01.db'), 'a')
    fs.writeFileSync(path.join(dir, 'jas-2026-12-02.db'), 'bb')
    fs.writeFileSync(path.join(dir, 'otro.db'), 'x')
    fs.utimesSync(path.join(dir, 'jas-2026-12-01.db'), new Date(2026, 11, 1), new Date(2026, 11, 1))
    fs.utimesSync(path.join(dir, 'jas-2026-12-02.db'), new Date(2026, 11, 2), new Date(2026, 11, 2))
    const list = await listBackups(dir)
    expect(list.map((b) => b.file)).toEqual(['jas-2026-12-02.db', 'jas-2026-12-01.db'])
    expect(list[0].size).toBe(2)
    expect(list[0].modifiedAt).toEqual(new Date(2026, 11, 2))
  })
})

describe('restoreBackup', () => {
  const saved = process.env.JAS_DB_PATH
  afterEach(() => {
    closeDb()
    if (saved === undefined) delete process.env.JAS_DB_PATH
    else process.env.JAS_DB_PATH = saved
  })

  it('keeps a safety copy of the current data and reopens with the backup data', async () => {
    const dbPath = path.join(dir, 'live', 'jas.db')
    process.env.JAS_DB_PATH = dbPath
    const backups = path.join(dir, 'respaldos')
    let db = getDb()
    db.insert(companies).values({ name: 'Antes SA', nameKey: 'antes sa' }).run()
    await backupNow(db, backups, local(2026, 12, 8))
    db.insert(companies).values({ name: 'Despues SA', nameKey: 'despues sa' }).run()

    const { safetyCopy } = await restoreBackup(backups, 'jas-2026-12-08.db', { now: new Date(2026, 11, 9, 8, 30, 15) })
    expect(path.basename(safetyCopy)).toBe('jas-antes-de-restaurar-20261209-083015.db')

    db = getDb()
    expect(db.select().from(companies).all().map((c) => c.name)).toEqual(['Antes SA'])
    const safety = new Database(safetyCopy, { readonly: true })
    expect(safety.prepare('select name from companies order by id').all()).toEqual([{ name: 'Antes SA' }, { name: 'Despues SA' }])
    safety.close()
  })

  it('logs the restore in the restored database', async () => {
    process.env.JAS_DB_PATH = path.join(dir, 'live', 'jas.db')
    const backups = path.join(dir, 'respaldos')
    await backupNow(getDb(), backups, local(2026, 12, 8))
    const now = new Date(2026, 11, 9, 8, 30, 15)
    await restoreBackup(backups, 'jas-2026-12-08.db', { now })
    expect(getDb().select().from(activities).all()).toEqual([expect.objectContaining({
      type: 'backup_restored', author: 'me', at: now, opportunityId: null,
      summary: 'Datos restaurados desde jas-2026-12-08.db; copia previa jas-antes-de-restaurar-20261209-083015.db',
    })])
  })

  it('keeps the current backup folder, kept count and last backup (the safety copy) after a restore', async () => {
    process.env.JAS_DB_PATH = path.join(dir, 'live', 'jas.db')
    const backups = path.join(dir, 'respaldos')
    await backupNow(getDb(), backups, local(2026, 12, 8)) // this file holds backupDir null, backupKeep 30
    updateSettings(getDb(), { backupDir: backups, backupKeep: 7 })
    const now = new Date(2026, 11, 9, 8, 30, 15)
    await restoreBackup(backups, 'jas-2026-12-08.db', { now })
    expect(getSettings(getDb())).toMatchObject({ backupDir: backups, backupKeep: 7, lastBackupAt: now })
  })

  it('rejects path traversal, odd names, missing files and non-SQLite files', async () => {
    process.env.JAS_DB_PATH = path.join(dir, 'live', 'jas.db')
    const backups = path.join(dir, 'respaldos')
    fs.mkdirSync(backups)
    fs.writeFileSync(path.join(dir, 'jas-fuera.db'), 'x')
    fs.writeFileSync(path.join(backups, 'jas-basura.db'), 'esto no es sqlite')
    const invalid = 'Ese archivo no es un respaldo válido'
    await expect(restoreBackup(backups, '../jas-fuera.db')).rejects.toThrow(invalid)
    await expect(restoreBackup(backups, 'otro.db')).rejects.toThrow(invalid)
    await expect(restoreBackup(backups, 'jas-no-existe.db')).rejects.toThrow(invalid)
    await expect(restoreBackup(backups, 'jas-basura.db')).rejects.toThrow(invalid)
    expect(fs.readdirSync(backups)).toEqual(['jas-basura.db'])
  })

  it('a corrupted backup leaves the live database intact and usable, with no leftovers', async () => {
    const dbPath = path.join(dir, 'live', 'jas.db')
    process.env.JAS_DB_PATH = dbPath
    const backups = path.join(dir, 'respaldos')
    const db = getDb()
    db.insert(companies).values({ name: 'Viva SA', nameKey: 'viva sa' }).run()
    await backupNow(db, backups, local(2026, 12, 8))
    const good = fs.readFileSync(path.join(backups, 'jas-2026-12-08.db'))
    fs.writeFileSync(path.join(backups, 'jas-2026-12-09.db'), good.subarray(0, 4096)) // truncated
    await expect(restoreBackup(backups, 'jas-2026-12-09.db')).rejects.toThrow('Ese archivo no es un respaldo válido')
    expect(getDb()).toBe(db)
    expect(getDb().select().from(companies).all().map((c) => c.name)).toEqual(['Viva SA'])
    expect(fs.readdirSync(path.join(dir, 'live')).filter((f) => f.endsWith('.restoring'))).toEqual([])
    expect(fs.readdirSync(backups).sort()).toEqual(['jas-2026-12-08.db', 'jas-2026-12-09.db'])
  })

  it('leaves no -wal/-shm in the backup folder, and a handle obtained afterwards sees the restored data', async () => {
    const dbPath = path.join(dir, 'live', 'jas.db')
    process.env.JAS_DB_PATH = dbPath
    const backups = path.join(dir, 'respaldos')
    const db = getDb()
    db.insert(companies).values({ name: 'Antes SA', nameKey: 'antes sa' }).run()
    await backupNow(db, backups, local(2026, 12, 8))
    db.insert(companies).values({ name: 'Despues SA', nameKey: 'despues sa' }).run()
    await restoreBackup(backups, 'jas-2026-12-08.db', { now: new Date(2026, 11, 9, 8, 30, 15) })
    expect(fs.readdirSync(backups).filter((f) => /-(wal|shm)$/.test(f))).toEqual([])
    expect(fs.readdirSync(path.join(dir, 'live')).filter((f) => f.endsWith('.restoring'))).toEqual([])
    expect(getDb().select().from(companies).all().map((c) => c.name)).toEqual(['Antes SA'])
  })
})
