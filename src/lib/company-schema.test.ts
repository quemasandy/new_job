import { describe, expect, it } from 'vitest'
import { companyFormSchema } from './company-schema'

const base = { name: ' Acme ' }
const msg = (v: unknown) => {
  const r = companyFormSchema.safeParse(v)
  return r.success ? null : r.error.issues[0].message
}

describe('companyFormSchema', () => {
  it('trims, nulls empty text and defaults the flags', () => {
    expect(companyFormSchema.parse({ ...base, website: ' ', industry: 'Pagos' })).toMatchObject({
      name: 'Acme', website: null, industry: 'Pagos', isConsultancy: false, reputationRating: null, reputationReviews: null,
    })
  })

  it('needs a name', () => {
    expect(msg({ name: '  ' })).toBe('La empresa necesita un nombre')
  })

  it('accepts a rating with comma or dot, one decimal, 0 to 5', () => {
    const rate = (r: string) => companyFormSchema.parse({ ...base, reputationRating: r, reputationOrigin: 'manual' }).reputationRating
    expect(rate('4,2')).toBe(4.2)
    expect(rate('4.2')).toBe(4.2)
    expect(rate('3.75')).toBe(3.8)
    expect(msg({ ...base, reputationRating: '5,5', reputationOrigin: 'manual' })).toBe('La nota va de 0 a 5')
    expect(msg({ ...base, reputationRating: 'x', reputationOrigin: 'manual' })).toBe('La nota va de 0 a 5')
  })

  it('requires an origin with a rating, and a source URL for origin "search"', () => {
    expect(msg({ ...base, reputationRating: '4' })).toBe('Indica el origen de la reputación')
    expect(msg({ ...base, reputationRating: '4', reputationOrigin: 'search' })).toBe('El origen "Búsqueda" necesita el enlace de la fuente')
    expect(companyFormSchema.parse({
      ...base, reputationRating: '4', reputationOrigin: 'search', reputationSourceUrl: 'https://x.test/a',
    }).reputationSourceUrl).toBe('https://x.test/a')
  })

  it('origin "search" always needs its source, with or without a rating', () => {
    expect(msg({ ...base, reputationReviews: '10', reputationOrigin: 'search' })).toBe('El origen "Búsqueda" necesita el enlace de la fuente')
    expect(msg({ ...base, reputationOrigin: 'search' })).toBe('El origen "Búsqueda" necesita el enlace de la fuente')
  })

  it('reviews need an origin too', () => {
    expect(msg({ ...base, reputationReviews: '10' })).toBe('Indica el origen de la reputación')
  })

  it('origin "manual" needs no source for a rating or reviews', () => {
    expect(msg({ ...base, reputationRating: '4', reputationOrigin: 'manual' })).toBeNull()
    expect(msg({ ...base, reputationReviews: '10', reputationOrigin: 'manual' })).toBeNull()
  })

  it('reviews are integers from 0', () => {
    expect(companyFormSchema.parse({ ...base, reputationReviews: '310', reputationOrigin: 'manual' }).reputationReviews).toBe(310)
    expect(msg({ ...base, reputationReviews: '-1' })).toBe('Las reseñas son un entero desde 0')
    expect(msg({ ...base, reputationReviews: '2,5' })).toBe('Las reseñas son un entero desde 0')
  })

  it('checks URLs', () => {
    expect(msg({ ...base, website: 'acme' })).toBe('El sitio web debe ser un enlace (https://…)')
  })
})
