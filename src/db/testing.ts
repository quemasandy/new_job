import Database from 'better-sqlite3'
import { subDays } from 'date-fns'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { initDb } from './client'
import type { DB } from './client'
import * as schema from './schema'
import type { Opportunity } from './schema'
import { createOpportunity, type CreateOpportunityInput, type OpportunityFacts } from './repo/opportunities'
import { listStrategies } from './repo/strategies'

/** Fresh in-memory database, migrated and seeded like production. */
export function createTestDb(): DB {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')
  const db = drizzle(sqlite, { schema })
  initDb(db)
  return db
}

// Lead fixtures shared by the repo tests.

/** The seeded "Búsqueda general" strategy (the default strategy of new leads). */
export function generalStrategy(db: DB) {
  return listStrategies(db).find((s) => s.name === 'Búsqueda general')!
}

/** Creates a lead ("Backend Engineer" at Nimbus Labs in Descubierta unless given); throws on a duplicate. */
export function createTestLead(db: DB, input: Partial<CreateOpportunityInput> = {}, now = new Date()): Opportunity {
  const r = createOpportunity(db, { companyName: 'Nimbus Labs', title: 'Backend Engineer', ...input }, {}, now)
  if (!r.ok) throw new Error(`duplicate of ${r.duplicateOfId}`)
  return r.opportunity
}

/** Every fact the "Búsqueda general" rules need except the salary. */
export function noSalaryFacts(now = new Date()): OpportunityFacts {
  return { postedAt: subDays(now, 3), remoteFromCountry: 'yes', contractModes: ['contractor'], verified: true }
}

/** Complete facts that pass every "Búsqueda general" rule: 4000 USD/month. */
export function goodFacts(now = new Date()): OpportunityFacts {
  return { ...noSalaryFacts(now), salaryMin: 4000, salaryCurrency: 'USD', salaryPeriod: 'month', salaryType: 'published' }
}
