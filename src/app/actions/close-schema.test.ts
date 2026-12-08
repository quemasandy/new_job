import { describe, expect, it } from 'vitest'
import { closeSchema } from './close-schema'

describe('closeSchema', () => {
  it('an emptied note, feedback or hypotheses clears the stored value (null)', () => {
    expect(closeSchema.parse({ note: '', companyFeedback: '  ', ourHypotheses: '' })).toMatchObject({
      note: null, companyFeedback: null, ourHypotheses: null,
    })
  })

  it('a field not sent stays undefined (keep the stored value); text is trimmed', () => {
    const r = closeSchema.parse({ companyFeedback: ' Buscan más experiencia ' })
    expect(r.companyFeedback).toBe('Buscan más experiencia')
    expect(r.ourHypotheses).toBeUndefined()
    expect(r.note).toBeUndefined()
  })

  it('parses the reactivation date as a local 09:00 and rejects impossible dates', () => {
    expect(closeSchema.parse({ reactivateAt: '2026-12-20' }).reactivateAt).toEqual(new Date(2026, 11, 20, 9, 0))
    expect(closeSchema.parse({ reactivateAt: '' }).reactivateAt).toBeUndefined()
    expect(() => closeSchema.parse({ reactivateAt: '2026-02-30' })).toThrow('Fecha inválida')
  })
})
