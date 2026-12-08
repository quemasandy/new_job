import { z } from 'zod'

// Shared by the server actions' schemas (kept out of the 'use server' modules, which may only
// export async functions).

/**
 * An optional http(s) link typed by the user: blank ⇒ null; anything else that is not an http(s)
 * URL (javascript:, mailto:, plain text…) ⇒ "<label> debe ser un enlace (https://…)".
 */
export const httpUrl = (label: string) => z.string().trim().optional().transform((v, ctx) => {
  if (!v) return null
  try {
    const u = new URL(v)
    if (u.protocol === 'http:' || u.protocol === 'https:') return v
  } catch { /* falls through */ }
  ctx.addIssue({ code: 'custom', message: `${label} debe ser un enlace (https://…)` })
  return z.NEVER
})
