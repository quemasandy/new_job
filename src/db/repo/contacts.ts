import { and, asc, count, eq } from 'drizzle-orm'
import type { Assignee } from '../../domain/pipeline'
import type { DB } from '../client'
import { companies, contacts, opportunities, opportunityContacts, tasks } from '../schema'
import type { Contact, OpportunityContact } from '../schema'
import { leadRefs, logActivity, type AuthorOpts } from './activities'
import { atomically, loadOpportunity } from './opportunity-tasks'

// People at companies: recruiters, hiring managers, employees and referrals.

export type ContactInput = {
  companyId: number
  name: string
  role?: string | null
  kind?: Contact['kind']
  /** Where the person was found (profile, team page…). */
  sourceUrl?: string | null
  email?: string | null
  /** Page where the email is published; required with an email. */
  emailSourceUrl?: string | null
  notes?: string | null
}

const textOrNull = (s: string | null | undefined) => s?.trim() || null

export function loadContact(db: DB, id: number): Contact {
  const contact = db.select().from(contacts).where(eq(contacts.id, id)).get()
  if (!contact) throw new Error(`El contacto ${id} no existe`)
  return contact
}

/** Adds a contact of an existing company. Only published emails are stored, with their source. */
export function addContact(db: DB, input: ContactInput, opts: AuthorOpts = {}, now = new Date()): Contact {
  const email = textOrNull(input.email)
  const emailSourceUrl = textOrNull(input.emailSourceUrl)
  if (email && !emailSourceUrl) throw new Error('Solo se guardan correos publicados: agrega la fuente')
  return atomically(db, () => {
    const company = db.select({ id: companies.id }).from(companies).where(eq(companies.id, input.companyId)).get()
    if (!company) throw new Error(`La empresa ${input.companyId} no existe`)
    const name = input.name.trim()
    if (name === '') throw new Error('El contacto necesita un nombre')
    const contact = db.insert(contacts).values({
      companyId: company.id,
      name,
      role: textOrNull(input.role),
      kind: input.kind ?? 'recruiter',
      sourceUrl: textOrNull(input.sourceUrl),
      email,
      emailSourceUrl,
      notes: textOrNull(input.notes),
      createdAt: now,
      updatedAt: now,
    }).returning().get()
    logActivity(db, {
      companyId: company.id,
      contactId: contact.id,
      type: 'contact_added',
      author: opts.author ?? 'me',
      summary: `Contacto agregado: ${name}`,
    }, now)
    return contact
  })
}

/** Links a contact to a lead (any status); linking an already linked pair changes nothing. */
export function linkContact(
  db: DB,
  opportunityId: number,
  contactId: number,
  opts: AuthorOpts = {},
  now = new Date(),
): OpportunityContact {
  return atomically(db, () => {
    const opp = loadOpportunity(db, opportunityId)
    const contact = loadContact(db, contactId)
    const existing = db.select().from(opportunityContacts).where(and(
      eq(opportunityContacts.opportunityId, opportunityId),
      eq(opportunityContacts.contactId, contactId),
    )).get()
    if (existing) return existing
    const link = db.insert(opportunityContacts)
      .values({ opportunityId, contactId, createdAt: now, updatedAt: now }).returning().get()
    logActivity(db, {
      ...leadRefs(opp),
      contactId,
      type: 'contact_linked',
      author: opts.author ?? 'me',
      summary: `Contacto vinculado: ${contact.name}`,
    }, now)
    return link
  })
}

export type ContactListItem = Contact & {
  companyName: string
  /** Linked leads, whatever their status. */
  opportunities: number
  /** The earliest open task among the linked active leads. */
  nextTask: { title: string; dueAt: Date; assignee: Assignee } | null
}

/** Every contact, by name, with its company, linked leads and next task. */
export function listContacts(db: DB): ContactListItem[] {
  const rows = db.select({ contact: contacts, companyName: companies.name })
    .from(contacts).innerJoin(companies, eq(contacts.companyId, companies.id)).all()
  const linked = new Map(
    db.select({ contactId: opportunityContacts.contactId, n: count() }).from(opportunityContacts)
      .groupBy(opportunityContacts.contactId).all().map((r) => [r.contactId, r.n]),
  )
  const nextTasks = new Map<number, ContactListItem['nextTask']>()
  const open = db.select({
    contactId: opportunityContacts.contactId, title: tasks.title, dueAt: tasks.dueAt, assignee: tasks.assignee,
  })
    .from(opportunityContacts)
    .innerJoin(opportunities, eq(opportunityContacts.opportunityId, opportunities.id))
    .innerJoin(tasks, eq(tasks.opportunityId, opportunities.id))
    .where(and(eq(opportunities.status, 'active'), eq(tasks.status, 'open')))
    .orderBy(asc(tasks.dueAt), asc(tasks.id))
    .all()
  for (const { contactId, ...task } of open) {
    if (!nextTasks.has(contactId)) nextTasks.set(contactId, task)
  }

  return rows
    .map(({ contact, companyName }) => ({
      ...contact,
      companyName,
      opportunities: linked.get(contact.id) ?? 0,
      nextTask: nextTasks.get(contact.id) ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }) || a.id - b.id)
}
