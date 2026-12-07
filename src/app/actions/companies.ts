'use server'

import { z } from 'zod'
import { getDb } from '@/db/client'
import { DuplicateCompanyError, createCompany, updateCompany } from '@/db/repo/companies'
import { reevaluateCompany, type Reevaluation } from '@/db/repo/opportunities'
import { companies } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { companyFormSchema, type CompanyFormInput } from '@/lib/company-schema'
import { failure, type ActionError } from './local-date'
import { refreshStrategies } from './refresh'


const idSchema = z.number().int().positive()

/** Same message for a new name and for a rename onto another company. */
function companyFailure(e: unknown): ActionError {
  return e instanceof DuplicateCompanyError ? { ok: false, error: 'Esa empresa ya existe' } : failure(e)
}

export async function createCompanyAction(input: CompanyFormInput): Promise<{ ok: true } | ActionError> {
  try {
    createCompany(getDb(), { ...companyFormSchema.parse(input), source: 'manual' })
    refreshStrategies()
    return { ok: true }
  } catch (e) {
    return companyFailure(e)
  }
}

/** Saves the company; changed reputation, industry or consultancy re-evaluate its active leads. */
export async function updateCompanyAction(
  id: number,
  input: CompanyFormInput,
): Promise<{ ok: true; reevaluation: Reevaluation | null } | ActionError> {
  try {
    const companyId = idSchema.parse(id)
    const data = companyFormSchema.parse(input)
    const db = getDb()
    const before = db.select().from(companies).where(eq(companies.id, companyId)).get()
    if (!before) throw new Error('La empresa no existe')
    updateCompany(db, companyId, data)
    const affectsRules = before.reputationRating !== data.reputationRating
      || before.reputationReviews !== data.reputationReviews
      || before.industry !== data.industry
      || before.isConsultancy !== data.isConsultancy
    const reevaluation = affectsRules ? reevaluateCompany(db, companyId) : null
    refreshStrategies()
    return { ok: true, reevaluation }
  } catch (e) {
    return companyFailure(e)
  }
}
