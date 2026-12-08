import { describe, expect, it } from 'vitest'
import { CV_SIZE_ERROR, MAX_CV_BYTES, cvSizeError } from './cv-limits'

describe('cvSizeError', () => {
  it('flags only files above 5 MB', () => {
    expect(MAX_CV_BYTES).toBe(5 * 1024 * 1024)
    expect(cvSizeError(MAX_CV_BYTES)).toBeNull()
    expect(cvSizeError(MAX_CV_BYTES + 1)).toBe(CV_SIZE_ERROR)
    expect(CV_SIZE_ERROR).toBe('El archivo supera 5 MB.')
  })
})
