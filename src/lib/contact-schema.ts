import { z } from 'zod'
import { httpUrl } from './url-schema'

const optionalText = z.string().trim().optional().transform((v) => v || null)

/** Blank ⇒ null; otherwise a valid email address. */
const email = z.string().trim().optional().transform((v, ctx) => {
  if (!v) return null
  if (!z.email().safeParse(v).success) {
    ctx.addIssue({ code: 'custom', message: 'El correo no es válido' })
    return z.NEVER
  }
  return v
})

/** A contact as typed in the contact forms (the repo still requires the email's source). */
export const contactSchema = z.object({
  name: z.string().trim().min(1, 'El contacto necesita un nombre'),
  role: optionalText,
  kind: z.enum(['recruiter', 'hiring_manager', 'employee', 'referral']),
  sourceUrl: httpUrl('La fuente del contacto'),
  email,
  emailSourceUrl: httpUrl('La fuente del correo'),
  notes: optionalText,
})
