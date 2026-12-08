import { describe, expect, it } from 'vitest'
import { contactSchema } from './contact-schema'
import { createOpportunitySchema } from './opportunity-schema'
import { httpUrl } from './url-schema'

const issue = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.success ? null : r.error!.issues[0].message

describe('httpUrl', () => {
  const url = httpUrl('El enlace')
  it('keeps http(s) links, blank ⇒ null, anything else ⇒ Spanish error', () => {
    expect(url.parse(' https://acme.example/empleos ')).toBe('https://acme.example/empleos')
    expect(url.parse('http://acme.example')).toBe('http://acme.example')
    expect(url.parse('')).toBeNull()
    expect(url.parse(undefined)).toBeNull()
    for (const bad of ['javascript:alert(1)', 'acme.example', 'mailto:ana@acme.example', 'ftp://acme.example']) {
      expect(issue(url.safeParse(bad))).toBe('El enlace debe ser un enlace (https://…)')
    }
  })
})

describe('contactSchema', () => {
  const base = { name: 'Ana Torres', kind: 'recruiter' as const }
  it('accepts http(s) sources and a valid email', () => {
    expect(contactSchema.parse({
      ...base, sourceUrl: 'https://acme.example/equipo', email: 'ana@acme.example', emailSourceUrl: 'https://acme.example/empleos',
    })).toMatchObject({ sourceUrl: 'https://acme.example/equipo', email: 'ana@acme.example', emailSourceUrl: 'https://acme.example/empleos' })
    expect(contactSchema.parse({ ...base, sourceUrl: '', email: '', emailSourceUrl: '' }))
      .toMatchObject({ sourceUrl: null, email: null, emailSourceUrl: null })
  })

  it('rejects a source that is not a link and an invalid email, in Spanish', () => {
    expect(issue(contactSchema.safeParse({ ...base, sourceUrl: 'javascript:alert(1)' })))
      .toBe('La fuente del contacto debe ser un enlace (https://…)')
    expect(issue(contactSchema.safeParse({ ...base, email: 'ana@acme.example', emailSourceUrl: 'la web' })))
      .toBe('La fuente del correo debe ser un enlace (https://…)')
    expect(issue(contactSchema.safeParse({ ...base, email: 'ana-en-acme', emailSourceUrl: 'https://acme.example' })))
      .toBe('El correo no es válido')
  })
})

describe('createOpportunitySchema', () => {
  it('accepts an http(s) lead link or none, and rejects anything else', () => {
    const base = { companyName: 'Acme', title: 'Backend' }
    expect(createOpportunitySchema.parse({ ...base, url: 'https://acme.example/empleos/1' }).url).toBe('https://acme.example/empleos/1')
    expect(createOpportunitySchema.parse({ ...base, url: ' ' }).url).toBeNull()
    expect(issue(createOpportunitySchema.safeParse({ ...base, url: 'javascript:alert(1)' })))
      .toBe('El enlace de la oportunidad debe ser un enlace (https://…)')
  })
})
