import { existsSync, renameSync, rmSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { format } from 'date-fns'
import { closeDb, getDb, resolveDbPath } from '../client'
import type { DB } from '../client'
import type { Settings } from '../schema'
import { logActivity } from './activities'
import { getSettings, updateSettings } from './settings'

const DAILY = /^jas-\d{4}-\d{2}-\d{2}\.db$/
const RESTORABLE = /^jas-[\w-]+\.db$/
const DAY_MS = 24 * 3600_000
export const INVALID_BACKUP = 'Ese archivo no es un respaldo válido'

/** iCloud Drive's folder when this Mac has iCloud Drive, else `data/respaldos` under the working directory. */
export function defaultBackupDir(): string {
  const icloud = path.join(os.homedir(), 'Library', 'Mobile Documents', 'com~apple~CloudDocs')
  return existsSync(icloud)
    ? path.join(icloud, 'JobAcquisitionSystem', 'respaldos')
    : path.join(process.cwd(), 'data', 'respaldos')
}

export function backupDirFor(settings: Pick<Settings, 'backupDir'>): string {
  return settings.backupDir ?? defaultBackupDir()
}

/** Due when there is no backup yet or the last one is more than 24 h old. */
export function isBackupDue(settings: Pick<Settings, 'lastBackupAt'>, now: Date): boolean {
  return settings.lastBackupAt === null || now.getTime() - settings.lastBackupAt.getTime() > DAY_MS
}

/**
 * Copies the database to `<dir>/jas-YYYY-MM-DD.db` (local date; the same day replaces it), keeps the
 * newest `backupKeep` daily files and records `lastBackupAt`. Returns the path.
 */
export async function backupNow(db: DB, dir: string, now = new Date()): Promise<string> {
  await fs.mkdir(dir, { recursive: true })
  const file = path.join(dir, `jas-${format(now, 'yyyy-MM-dd')}.db`)
  await db.$client.backup(file)

  const keep = Math.max(1, getSettings(db).backupKeep)
  const daily = (await fs.readdir(dir)).filter((f) => DAILY.test(f)).sort().reverse()
  for (const old of daily.slice(keep)) await fs.rm(path.join(dir, old), { force: true })

  updateSettings(db, { lastBackupAt: now })
  return file
}

export type BackupFile = { file: string; size: number; modifiedAt: Date }

/** Every `jas-*.db` in the folder, newest first; a missing folder has none. */
export async function listBackups(dir: string): Promise<BackupFile[]> {
  let names: string[]
  try {
    names = await fs.readdir(dir)
  } catch {
    return []
  }
  const files: BackupFile[] = []
  for (const file of names.filter((n) => /^jas-.*\.db$/.test(n))) {
    const stat = await fs.stat(path.join(dir, file))
    if (stat.isFile()) files.push({ file, size: stat.size, modifiedAt: stat.mtime })
  }
  return files.sort((a, b) => b.modifiedAt.getTime() - a.modifiedAt.getTime() || b.file.localeCompare(a.file))
}

function assertValidBackup(file: string): void {
  let ok = false
  const copy = new Database(file, { readonly: true })
  try {
    ok = copy.pragma('integrity_check', { simple: true }) === 'ok'
      && copy.prepare("select 1 from sqlite_master where type = 'table' and name = 'opportunities'").get() !== undefined
  } finally {
    copy.close()
  }
  if (!ok) throw new Error(INVALID_BACKUP)
}

const removeSidecars = (file: string) => Promise.all(['-wal', '-shm'].map((x) => fs.rm(file + x, { force: true })))

/**
 * Replaces the live database with a backup of the folder. Order: the current data is first copied
 * to `jas-antes-de-restaurar-<YYYYMMDD-HHmmss>.db` in the same folder (never pruned); the backup is
 * copied next to the live file and validated there; only then, in one synchronous step with no
 * await (so nothing can reopen the database halfway), the handle is closed, the file renamed over
 * the live one and reopened. Any failure before the rename leaves the live database untouched.
 * Migrations run on reopening, so an older backup is upgraded. The backup settings stay the current
 * ones (folder and kept count; the last backup is the safety copy), and the restore is logged.
 */
export async function restoreBackup(
  dir: string,
  file: string,
  { dbPath = resolveDbPath(), now = new Date() }: { dbPath?: string; now?: Date } = {},
): Promise<{ safetyCopy: string }> {
  if (!RESTORABLE.test(file)) throw new Error(INVALID_BACKUP)
  const source = path.join(dir, file)
  if (!(await fs.stat(source).then((s) => s.isFile(), () => false))) throw new Error(INVALID_BACKUP)

  const safetyCopy = path.join(dir, `jas-antes-de-restaurar-${format(now, 'yyyyMMdd-HHmmss')}.db`)
  const staged = `${dbPath}.restoring`
  try {
    await getDb().$client.backup(safetyCopy)
    await fs.copyFile(source, staged)
    try {
      assertValidBackup(staged)
    } catch {
      throw new Error(INVALID_BACKUP)
    } finally {
      await removeSidecars(staged)
    }
  } catch (e) {
    await fs.rm(staged, { force: true })
    await removeSidecars(staged)
    await fs.rm(safetyCopy, { force: true }) // a failed restore leaves nothing behind
    throw e instanceof Error && e.message === INVALID_BACKUP ? e : new Error('No se pudo restaurar el respaldo; tus datos siguen intactos')
  }

  const { backupDir, backupKeep } = getSettings(getDb())

  // Critical section: synchronous on purpose.
  closeDb()
  try {
    for (const suffix of ['-wal', '-shm']) rmSync(dbPath + suffix, { force: true })
    renameSync(staged, dbPath)
  } finally {
    getDb() // reopens (and migrates) whatever is in place: the restored file, or the untouched live one
  }
  const db = getDb()
  db.transaction(() => {
    updateSettings(db, { backupDir, backupKeep, lastBackupAt: now })
    logActivity(db, {
      type: 'backup_restored',
      author: 'me',
      summary: `Datos restaurados desde ${file}; copia previa ${path.basename(safetyCopy)}`,
      data: { file, safetyCopy: path.basename(safetyCopy) },
    }, now)
  })
  return { safetyCopy }
}
