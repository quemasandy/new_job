import { eq } from 'drizzle-orm'
import { profile } from '../schema'
import type { Profile } from '../schema'
import type { DB } from '../client'

export type ProfilePatch = Partial<Omit<Profile, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>

/** The single profile row; created with defaults on first access. */
export function getProfile(db: DB): Profile {
  const row = db.select().from(profile).limit(1).get()
  return row ?? db.insert(profile).values({}).returning().get()
}

export function updateProfile(db: DB, patch: ProfilePatch): Profile {
  const current = getProfile(db)
  return db.update(profile).set(patch).where(eq(profile.id, current.id)).returning().get()
}
