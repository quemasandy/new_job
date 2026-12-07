import { and, asc, eq, notInArray } from 'drizzle-orm'
import { computeStageDefaults, type StageDefaults } from '../../lib/stage-defaults'
import type { DB } from '../client'
import { contacts, cvVersions } from '../schema'
import type { Contact } from '../schema'
import { getOpportunityDetail, type OpportunityDetail } from './opportunity-views'
import { getSettings } from './settings'

export type OpportunityPage = {
  detail: OpportunityDetail
  /** CVs an application may use (never the forbidden ones). */
  cvVersions: { id: number; label: string }[]
  /** Every CV label, to name the CV of past applications. */
  cvLabels: Record<number, string>
  /** Contacts of the lead's company not linked to it yet. */
  companyContacts: Contact[]
  currencies: string[]
  moveDefaults: StageDefaults
}

/** Everything the lead page needs, or null when the lead does not exist. */
export function loadOpportunityPage(db: DB, id: number, now = new Date()): OpportunityPage | null {
  const detail = getOpportunityDetail(db, id)
  if (!detail) return null
  const settings = getSettings(db)
  const versions = db.select().from(cvVersions).orderBy(asc(cvVersions.label), asc(cvVersions.id)).all()
  const linked = detail.contacts.map((c) => c.id)
  const currency = detail.opportunity.salaryCurrency
  const currencies = ['USD', ...Object.keys(settings.fxRates).filter((c) => c !== 'USD')]
  if (currency && !currencies.includes(currency)) currencies.push(currency)
  return {
    detail,
    cvVersions: versions.filter((v) => v.status === 'allowed').map((v) => ({ id: v.id, label: v.label })),
    cvLabels: Object.fromEntries(versions.map((v) => [v.id, v.label])),
    companyContacts: db.select().from(contacts)
      .where(and(eq(contacts.companyId, detail.company.id), notInArray(contacts.id, linked)))
      .orderBy(asc(contacts.name), asc(contacts.id)).all(),
    currencies,
    moveDefaults: computeStageDefaults(settings, now),
  }
}
