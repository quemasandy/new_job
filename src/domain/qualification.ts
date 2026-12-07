import {
  CRITERION_LABELS,
  DEFAULT_THRESHOLD,
  DEFAULT_WEIGHTS,
  SCORE_CRITERIA,
  type SubScores,
  type Weights,
} from './score-criteria'
import type { RuleBlocker, RuleResult } from './rules'

export { CRITERION_LABELS, DEFAULT_THRESHOLD, DEFAULT_WEIGHTS, SCORE_CRITERIA }
export type { Criterion, SubScores, Weights } from './score-criteria'

/** Weighted average of the sub-scores (rounded), plus rule points, clamped to 0-100. */
export function computeScore(sub: SubScores, w: Weights, points = 0): number {
  const weights = SCORE_CRITERIA.map((c) => w[c])
  if (weights.some((x) => !Number.isFinite(x) || x < 0) || weights.every((x) => x === 0)) {
    throw new Error('Los pesos deben ser ≥ 0 y al menos uno mayor que 0')
  }
  const total = weights.reduce((a, b) => a + b, 0)
  const weighted = SCORE_CRITERIA.reduce((acc, c) => acc + sub[c].score * w[c], 0)
  return Math.min(100, Math.max(0, Math.round(weighted / total) + points))
}

export type Qualification =
  | { kind: 'ready'; score: number | null; readyWithoutAsking: boolean }
  | { kind: 'needs_validation'; score: number | null; blockers: RuleBlocker[] }
  | { kind: 'discard'; score: number | null; reason: string }

export function qualify(r: RuleResult, score: number | null, threshold: number): Qualification {
  if (r.outcome === 'discard') {
    return { kind: 'discard', score, reason: r.discardReason ?? 'Descartada por las reglas de la estrategia' }
  }
  if (r.outcome === 'needs_validation' || r.blockers.length > 0) {
    return { kind: 'needs_validation', score, blockers: r.blockers }
  }
  if (score !== null && score < threshold) {
    return { kind: 'discard', score, reason: `Puntaje ${score} < umbral ${threshold}` }
  }
  return { kind: 'ready', score, readyWithoutAsking: r.readyWithoutAsking }
}
