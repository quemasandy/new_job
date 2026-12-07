import { describe, expect, it } from 'vitest'
import {
  CRITERION_LABELS,
  DEFAULT_THRESHOLD,
  DEFAULT_WEIGHTS,
  SCORE_CRITERIA,
} from './score-criteria'

describe('score criteria', () => {
  it('lists the five criteria with Spanish labels', () => {
    expect(SCORE_CRITERIA).toEqual(['fit', 'compensation', 'growth', 'company_quality', 'hire_probability'])
    expect(SCORE_CRITERIA.map((c) => CRITERION_LABELS[c])).toEqual([
      'Compatibilidad',
      'Compensación',
      'Crecimiento',
      'Calidad de empresa',
      'Probabilidad de contratación',
    ])
  })

  it('defaults to equal weights and a threshold of 60', () => {
    expect(DEFAULT_WEIGHTS).toEqual({
      fit: 1,
      compensation: 1,
      growth: 1,
      company_quality: 1,
      hire_probability: 1,
    })
    expect(DEFAULT_THRESHOLD).toBe(60)
  })
})
