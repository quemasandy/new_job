import { eq } from 'drizzle-orm'
import { settings } from '../schema'
import type { Settings } from '../schema'
import type { DB } from '../client'

export type SettingsPatch = Partial<Omit<Settings, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>

/** The single settings row; created with defaults on first access. */
export function getSettings(db: DB): Settings {
  const row = db.select().from(settings).limit(1).get()
  return row ?? db.insert(settings).values({}).returning().get()
}

export function updateSettings(db: DB, patch: SettingsPatch): Settings {
  const current = getSettings(db)
  return db.update(settings).set(patch).where(eq(settings.id, current.id)).returning().get()
}
