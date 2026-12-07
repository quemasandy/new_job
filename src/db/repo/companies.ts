import { and, asc, count, eq, ne } from 'drizzle-orm'
import { companies, companyLists, opportunities, strategies } from '../schema'
import type { Company, CompanyList, NewCompany } from '../schema'
import type { DB } from '../client'

export class DuplicateCompanyError extends Error {
  constructor(public readonly existingId: number, name: string) {
    super(`Ya existe una empresa llamada "${name}"`)
    this.name = 'DuplicateCompanyError'
  }
}

/** Trimmed, whitespace-collapsed, lowercase, accent-free name used for uniqueness. */
export function companyNameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export type CompanyInput = Omit<NewCompany, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'nameKey'>

function findByKey(db: DB, nameKey: string): Company | undefined {
  return db.select().from(companies).where(eq(companies.nameKey, nameKey)).get()
}

export function createCompany(db: DB, input: CompanyInput): Company {
  const name = input.name.trim()
  const nameKey = companyNameKey(name)
  const existing = findByKey(db, nameKey)
  if (existing) throw new DuplicateCompanyError(existing.id, name)
  return db.insert(companies).values({ ...input, name, nameKey }).returning().get()
}

export function findOrCreateCompany(
  db: DB,
  name: string,
  extras: Omit<CompanyInput, 'name'> = {},
): Company {
  return findByKey(db, companyNameKey(name)) ?? createCompany(db, { ...extras, name })
}

export function updateCompany(db: DB, id: number, patch: Partial<CompanyInput>): Company {
  const set: Partial<NewCompany> = { ...patch }
  if (patch.name !== undefined) {
    const name = patch.name.trim()
    const nameKey = companyNameKey(name)
    const clash = db.select().from(companies)
      .where(and(eq(companies.nameKey, nameKey), ne(companies.id, id))).get()
    if (clash) throw new DuplicateCompanyError(clash.id, name)
    set.name = name
    set.nameKey = nameKey
  }
  return db.update(companies).set(set).where(eq(companies.id, id)).returning().get()
}

export function listCompanies(db: DB): (Company & { activeOpportunities: number })[] {
  const counts = new Map(
    db.select({ companyId: opportunities.companyId, n: count() })
      .from(opportunities)
      .where(eq(opportunities.status, 'active'))
      .groupBy(opportunities.companyId)
      .all()
      .map((r) => [r.companyId, r.n]),
  )
  return db.select().from(companies).orderBy(asc(companies.nameKey)).all()
    .map((c) => ({ ...c, activeOpportunities: counts.get(c.id) ?? 0 }))
}

export function setCompanyList(
  db: DB,
  strategyId: number,
  companyId: number,
  list: CompanyList['list'],
  status: CompanyList['status'] = 'accepted',
): CompanyList {
  return db.insert(companyLists).values({ strategyId, companyId, list, status })
    .onConflictDoUpdate({
      target: [companyLists.strategyId, companyLists.companyId],
      set: { list, status, updatedAt: new Date() },
    })
    .returning().get()
}

export function listCompanyLists(db: DB, strategyId: number): (CompanyList & { companyName: string })[] {
  return db.select({ list: companyLists, companyName: companies.name })
    .from(companyLists)
    .innerJoin(companies, eq(companyLists.companyId, companies.id))
    .where(eq(companyLists.strategyId, strategyId))
    .orderBy(asc(companies.nameKey))
    .all()
    .map((r) => ({ ...r.list, companyName: r.companyName }))
}

/** Removes a company from a strategy's list: only the list entry goes, never the company or its leads. */
export function removeCompanyFromList(db: DB, strategyId: number, companyId: number): void {
  db.delete(companyLists)
    .where(and(eq(companyLists.strategyId, strategyId), eq(companyLists.companyId, companyId))).run()
}

/** Every company list entry of every strategy, for the Empresas table. */
export function listAllCompanyLists(
  db: DB,
): { companyId: number; strategyId: number; strategyName: string; list: CompanyList['list']; status: CompanyList['status'] }[] {
  return db.select({
    companyId: companyLists.companyId,
    strategyId: companyLists.strategyId,
    strategyName: strategies.name,
    list: companyLists.list,
    status: companyLists.status,
  }).from(companyLists).innerJoin(strategies, eq(companyLists.strategyId, strategies.id))
    .orderBy(asc(strategies.id)).all()
}
