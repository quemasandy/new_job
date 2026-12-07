import { describe, expect, it } from 'vitest'
import { subDays } from 'date-fns'
import {
  FUNNEL_STEPS,
  FUNNEL_STEP_LABELS,
  channelAttribution,
  countLastNDays,
  funnelCounts,
  keyRates,
  sourceAttribution,
  transitions,
  type FunnelCounts,
  type FunnelLead,
} from './funnel'
import type { Stage } from './pipeline'

const now = new Date(2026, 11, 7, 10, 0)

const doc: FunnelCounts = {
  discovered: 1000, verified: 700, qualified: 300, preparing: 150, applied: 150,
  screening: 30, interviewing: 15, offer: 3, hired: 1,
}

const lead = (maxStage: Stage, o: Partial<FunnelLead> = {}): FunnelLead => ({
  maxStage, verified: false, source: 'x', ...o,
})

describe('funnel steps', () => {
  it('has 9 steps with labels', () => {
    expect(FUNNEL_STEPS).toHaveLength(9)
    expect(FUNNEL_STEP_LABELS.preparing).toBe('En preparación')
    expect(FUNNEL_STEP_LABELS.hired).toBe('Contrataciones')
  })
})

describe('funnelCounts', () => {
  it('is cumulative per maxStage', () => {
    const c = funnelCounts([lead('discovered'), lead('applied'), lead('hired')])
    expect(c.discovered).toBe(3)
    expect(c.qualified).toBe(2)
    expect(c.applied).toBe(2)
    expect(c.screening).toBe(1)
    expect(c.hired).toBe(1)
  })
  it('counts verified flag or reaching qualified', () => {
    const c = funnelCounts([
      lead('discovered', { verified: true }),
      lead('discovered'),
      lead('qualified'),
    ])
    expect(c.verified).toBe(2)
    expect(c.qualified).toBe(1)
  })
  it('empty gives zeros', () => {
    expect(Object.values(funnelCounts([]))).toEqual(Array(9).fill(0))
  })
})

describe('transitions and keyRates', () => {
  it('returns 8 pairs with rates', () => {
    const t = transitions(doc)
    expect(t).toHaveLength(8)
    expect(t[0]).toEqual({ from: 'discovered', to: 'verified', fromCount: 1000, toCount: 700, rate: 0.7 })
    expect(t[7].to).toBe('hired')
  })
  it('null rates for empty counts', () => {
    const t = transitions(funnelCounts([]))
    expect(t).toHaveLength(8)
    expect(t.every((x) => x.rate === null)).toBe(true)
  })
  it('keyRates from the document funnel', () => {
    const k = keyRates(doc)
    expect(k.appliedToScreening).toBeCloseTo(0.2)
    expect(k.appliedToOffer).toBeCloseTo(0.02)
    expect(k.appliedToHired).toBeCloseTo(1 / 150)
  })
  it('keyRates null when no applications', () => {
    expect(keyRates(funnelCounts([]))).toEqual({
      appliedToScreening: null, appliedToOffer: null, appliedToHired: null,
    })
  })
})

describe('sourceAttribution', () => {
  it('aggregates and sorts by leads desc then source asc', () => {
    const rows = sourceAttribution([
      lead('screening', { source: 'b' }),
      lead('applied', { source: 'b' }),
      lead('discovered', { source: 'a' }),
      lead('discovered', { source: 'c' }),
    ])
    expect(rows).toEqual([
      { source: 'b', leads: 2, applied: 2, screening: 1, rate: 0.5 },
      { source: 'a', leads: 1, applied: 0, screening: 0, rate: null },
      { source: 'c', leads: 1, applied: 0, screening: 0, rate: null },
    ])
  })
})

describe('channelAttribution', () => {
  it('one row per channel in order', () => {
    const rows = channelAttribution([
      { channel: 'referral', respondedAt: now },
      { channel: 'referral', respondedAt: null },
      { channel: 'ats', respondedAt: null },
    ])
    expect(rows.map((r) => r.channel)).toEqual(['ats', 'direct_message', 'referral', 'recruiter'])
    expect(rows[2]).toEqual({ channel: 'referral', applications: 2, responses: 1, rate: 0.5 })
    expect(rows[0].rate).toBe(0)
    expect(rows[1].rate).toBeNull()
  })
})

describe('countLastNDays', () => {
  it('counts within window, excluding future and older', () => {
    const dates = [
      now,
      subDays(now, 6),
      new Date(2026, 11, 1, 0, 0),
      new Date(2026, 11, 7, 11, 0),
      subDays(now, 7),
    ]
    expect(countLastNDays(dates, now)).toBe(3)
    expect(countLastNDays(dates, now, 14)).toBe(4)
  })
})

describe('empty case', () => {
  it('has no NaN/Infinity', () => {
    const c = funnelCounts([])
    const all = [
      ...Object.values(c),
      ...transitions(c).flatMap((t) => [t.fromCount, t.toCount, t.rate]),
      ...Object.values(keyRates(c)),
      ...sourceAttribution([]).flatMap((r) => [r.leads, r.rate]),
      ...channelAttribution([]).flatMap((r) => [r.applications, r.responses, r.rate]),
    ]
    for (const v of all) {
      expect(v === null || Number.isFinite(v)).toBe(true)
    }
  })
})
