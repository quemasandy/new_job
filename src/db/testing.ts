import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { initDb } from './client'
import type { DB } from './client'
import * as schema from './schema'

/** Fresh in-memory database, migrated and seeded like production. */
export function createTestDb(): DB {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')
  const db = drizzle(sqlite, { schema })
  initDb(db)
  return db
}
