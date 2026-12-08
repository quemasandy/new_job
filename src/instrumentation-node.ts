import { getDb } from './db/client'
import { backupDirFor, backupNow, isBackupDue } from './db/repo/backup'
import { getSettings } from './db/repo/settings'

const HOUR_MS = 3600_000

async function backupIfDue(): Promise<void> {
  try {
    const db = getDb()
    const settings = getSettings(db)
    if (isBackupDue(settings, new Date())) await backupNow(db, backupDirFor(settings))
  } catch (e) {
    console.error('Respaldo automático fallido:', e)
  }
}

/** Backs up now if due, then checks hourly so a server left running for days still backs up daily. */
export function startBackupSchedule(): void {
  void backupIfDue()
  setInterval(() => void backupIfDue(), HOUR_MS).unref()
}
