'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { addContact, linkContact } from '@/db/repo/contacts'
import { loadOpportunity } from '@/db/repo/opportunity-tasks'
import { failure, type ActionError } from './local-date'
import { refreshLead } from './refresh'

const idSchema = z.number().int().positive()
const optionalText = z.string().trim().optional().transform((v) => v || null)

const contactSchema = z.object({
  name: z.string().trim().min(1, 'El contacto necesita un nombre'),
  role: optionalText,
  kind: z.enum(['recruiter', 'hiring_manager', 'employee', 'referral']),
  sourceUrl: optionalText,
  email: optionalText,
  emailSourceUrl: optionalText,
  notes: optionalText,
})

/** Creates a contact of the lead's company and links it to the lead, in one transaction. */
export async function addContactAction(
  opportunityId: number,
  input: z.input<typeof contactSchema>,
): Promise<{ ok: true } | ActionError> {
  try {
    const id = idSchema.parse(opportunityId)
    const data = contactSchema.parse(input)
    const db = getDb()
    db.transaction(() => {
      const contact = addContact(db, { ...data, companyId: loadOpportunity(db, id).companyId })
      linkContact(db, id, contact.id)
    })
    refreshLead(id, { broad: false, extra: ['/contactos'] })
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

export async function linkContactAction(opportunityId: number, contactId: number): Promise<{ ok: true } | ActionError> {
  try {
    const id = idSchema.parse(opportunityId)
    linkContact(getDb(), id, idSchema.parse(contactId))
    refreshLead(id, { broad: false, extra: ['/contactos'] })
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

const newContactSchema = contactSchema.extend({ companyId: idSchema })

/** Creates a contact of any company from the Contactos page. */
export async function createContactAction(input: z.input<typeof newContactSchema>): Promise<{ ok: true } | ActionError> {
  try {
    addContact(getDb(), newContactSchema.parse(input))
    revalidatePath('/contactos')
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}
