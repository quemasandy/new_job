import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import * as schema from './schema'
import { ensureDefaultStrategies } from './repo/strategies'

export type DB = BetterSQLite3Database<typeof schema> & { $client: Database.Database }

type Handle = { db: DB; sqlite: Database.Database }

const globalForDb = globalThis as unknown as { __jasDb?: Handle }

/** Runs pending migrations and seeds the default strategies. */
export function initDb(db: DB): void {
  migrate(db, { migrationsFolder: path.join(process.cwd(), 'drizzle') })
  ensureDefaultStrategies(db)
}

/** Where the database lives: `JAS_DB_PATH`, else `data/jas.db` under the working directory. */
export function resolveDbPath(): string {
  return process.env.JAS_DB_PATH ?? path.join(process.cwd(), 'data', 'jas.db')
}

export function getDb(): DB {
  if (!globalForDb.__jasDb) {
    const file = resolveDbPath()
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const sqlite = new Database(file)
    sqlite.pragma('journal_mode = WAL')
    sqlite.pragma('foreign_keys = ON')
    const db = drizzle(sqlite, { schema })
    initDb(db)
    globalForDb.__jasDb = { db, sqlite }
  }
  return globalForDb.__jasDb.db
}

export function closeDb(): void {
  globalForDb.__jasDb?.sqlite.close()
  globalForDb.__jasDb = undefined
}
