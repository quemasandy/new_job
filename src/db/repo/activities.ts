import { eq } from 'drizzle-orm'
import type { DB } from '../client'
import { activities, contacts } from '../schema'
import type { Activity, Opportunity } from '../schema'
import { atomically, loadOpportunity } from './opportunity-tasks'

// The activity log ("bitácora"): the one place activities are written.

export type ActivityAuthor = Activity['author']
/** Options of every mutating repo function: who did it (default 'me'). */
export type AuthorOpts = { author?: ActivityAuthor }

export type ActivityEntry = {
  type: string
  author: ActivityAuthor
  /** Spanish, shown in the log. */
  summary: string
  opportunityId?: number | null
  companyId?: number | null
  contactId?: number | null
  evidence?: string | null
  data?: Record<string, unknown>
}

/** Files an entry under a lead and its company. */
export function leadRefs(opp: Pick<Opportunity, 'id' | 'companyId'>): { opportunityId: number; companyId: number } {
  return { opportunityId: opp.id, companyId: opp.companyId }
}

/** Inserts one log entry that happened at `now`. */
export function logActivity(db: DB, entry: ActivityEntry, now: Date): Activity {
  return db.insert(activities).values({
    opportunityId: entry.opportunityId ?? null,
    companyId: entry.companyId ?? null,
    contactId: entry.contactId ?? null,
    type: entry.type,
    author: entry.author,
    at: now,
    summary: entry.summary,
    evidence: entry.evidence ?? null,
    data: entry.data ?? {},
    createdAt: now,
    updatedAt: now,
  }).returning().get()
}

export type NoteInput = {
  opportunityId?: number
  companyId?: number
  contactId?: number
  summary: string
  evidence?: string
  author: ActivityAuthor
}

/**
 * Adds a free-text note to the log of a lead, company or contact (or none). Without a companyId
 * the note is filed under the company of its lead, else of its contact.
 */
export function addNote(db: DB, input: NoteInput, now = new Date()): Activity {
  const summary = input.summary.trim()
  if (summary === '') throw new Error('La nota no puede estar vacía')
  return atomically(db, () => {
    const opp = input.opportunityId !== undefined ? loadOpportunity(db, input.opportunityId) : null
    const contact = input.contactId !== undefined
      ? db.select({ companyId: contacts.companyId }).from(contacts).where(eq(contacts.id, input.contactId)).get()
      : undefined
    if (input.contactId !== undefined && !contact) throw new Error(`El contacto ${input.contactId} no existe`)
    return logActivity(db, {
      type: 'note',
      author: input.author,
      summary,
      opportunityId: opp?.id ?? null,
      companyId: input.companyId ?? opp?.companyId ?? contact?.companyId ?? null,
      contactId: input.contactId ?? null,
      evidence: input.evidence?.trim() || null,
    }, now)
  })
}
