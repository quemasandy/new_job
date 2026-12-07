import { describe, expect, it } from 'vitest'
import {
  CRITERION_LABELS,
  DEFAULT_THRESHOLD,
  DEFAULT_WEIGHTS,
  SCORE_CRITERIA,
  computeScore,
  qualify,
  type SubScores,
  type Weights,
} from './qualification'
import type { RuleResult } from './rules'

function subs(fit = 80): SubScores {
  const s = (score: number) => ({ score, reason: 'x' })
  return {
    fit: s(fit),
    compensation: s(60),
    growth: s(70),
    company_quality: s(90),
    hire_probability: s(50),
  }
}

function result(over: Partial<RuleResult> = {}): RuleResult {
  return {
    outcome: 'ok',
    fired: [],
    blockers: [],
    alerts: [],
    points: 0,
    lowPriority: false,
    planB: false,
    readyWithoutAsking: false,
    discardReason: null,
    ...over,
  }
}

describe('re-exports', () => {
  it('exposes the score-criteria constants', () => {
    expect(SCORE_CRITERIA).toHaveLength(5)
    expect(CRITERION_LABELS.fit).toBe('Compatibilidad')
    expect(DEFAULT_WEIGHTS.fit).toBe(1)
    expect(DEFAULT_THRESHOLD).toBe(60)
  })
})

describe('computeScore', () => {
  it('averages equal weights', () => {
    expect(computeScore(subs(), DEFAULT_WEIGHTS)).toBe(70)
  })

  it('applies weights', () => {
    expect(computeScore(subs(), { ...DEFAULT_WEIGHTS, fit: 3 })).toBe(73)
  })

  it('adds rule points', () => {
    expect(computeScore(subs(), DEFAULT_WEIGHTS, 10)).toBe(80)
  })

  it('clamps to 0-100', () => {
    expect(computeScore(subs(), DEFAULT_WEIGHTS, 150)).toBe(100)
    expect(computeScore(subs(), DEFAULT_WEIGHTS, -150)).toBe(0)
  })

  it('throws when all weights are 0', () => {
    const zero: Weights = { fit: 0, compensation: 0, growth: 0, company_quality: 0, hire_probability: 0 }
    expect(() => computeScore(subs(), zero)).toThrow('Los pesos deben ser ≥ 0 y al menos uno mayor que 0')
  })

  it('throws on a negative weight', () => {
    expect(() => computeScore(subs(), { ...DEFAULT_WEIGHTS, fit: -1 })).toThrow('Los pesos deben ser ≥ 0')
  })

  it('throws on a non-finite weight', () => {
    expect(() => computeScore(subs(), { ...DEFAULT_WEIGHTS, fit: Number.NaN })).toThrow('Los pesos deben ser ≥ 0')
  })
})

describe('qualify', () => {
  it('discards when rules discard', () => {
    expect(qualify(result({ outcome: 'discard', discardReason: 'Sin remoto' }), 90, 60)).toEqual({
      kind: 'discard',
      score: 90,
      reason: 'Sin remoto',
    })
  })

  it('falls back to a Spanish reason when the discard reason is null', () => {
    const q = qualify(result({ outcome: 'discard' }), null, 60)
    expect(q.kind).toBe('discard')
    expect(q.kind === 'discard' && q.reason.length).toBeGreaterThan(0)
  })

  it('needs validation when blockers are open', () => {
    const blockers = [{ ruleId: 'r1' }] as unknown as RuleResult['blockers']
    expect(qualify(result({ outcome: 'needs_validation', blockers }), 90, 60)).toEqual({
      kind: 'needs_validation',
      score: 90,
      blockers,
    })
  })

  it('discards when the score is below the threshold', () => {
    expect(qualify(result(), 55, 60)).toEqual({ kind: 'discard', score: 55, reason: 'Puntaje 55 < umbral 60' })
  })

  it('is ready when the score meets the threshold', () => {
    expect(qualify(result({ readyWithoutAsking: true }), 60, 60)).toEqual({
      kind: 'ready',
      score: 60,
      readyWithoutAsking: true,
    })
  })

  it('decides by rules alone without a score', () => {
    expect(qualify(result(), null, 60)).toEqual({ kind: 'ready', score: null, readyWithoutAsking: false })
  })
})
