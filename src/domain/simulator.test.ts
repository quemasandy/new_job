import { describe, expect, it } from 'vitest'
import { initialRates, simulate } from './simulator'
import { REFERENCE_RATES } from './bottleneck'
import { transitions, type FunnelCounts } from './funnel'

const rates = { toScreening: 0.2, toInterview: 0.5, toOffer: 0.2, toHire: 0.33 }

describe('simulate', () => {
  it('chains rates', () => {
    const r = simulate(150, rates)
    expect(r.screening).toBeCloseTo(30)
    expect(r.interviews).toBeCloseTo(15)
    expect(r.offers).toBeCloseTo(3)
    expect(r.hires).toBeCloseTo(0.99)
  })
  it('zero applications gives zeros', () => {
    expect(simulate(0, rates)).toEqual({ screening: 0, interviews: 0, offers: 0, hires: 0 })
  })
})

describe('initialRates', () => {
  const counts: FunnelCounts = {
    discovered: 100, verified: 80, qualified: 60, preparing: 50, applied: 40,
    screening: 10, interviewing: 4, offer: 1, hired: 0,
  }
  it('uses real rate with enough sample, else reference', () => {
    const r = initialRates(transitions(counts))
    expect(r.toScreening).toBeCloseTo(0.25) // applied 40
    expect(r.toInterview).toBeCloseTo(0.4) // screening 10 >= MIN_SAMPLE
    expect(r.toOffer).toBe(REFERENCE_RATES.interviewing) // 4 < 10
    expect(r.toHire).toBe(REFERENCE_RATES.offer)
  })
  it('custom reference is honoured', () => {
    const ref = { ...REFERENCE_RATES, offer: 0.9 }
    expect(initialRates(transitions(counts), ref).toHire).toBe(0.9)
  })
})
