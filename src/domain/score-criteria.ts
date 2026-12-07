export const SCORE_CRITERIA = ['fit', 'compensation', 'growth', 'company_quality', 'hire_probability'] as const
export type Criterion = (typeof SCORE_CRITERIA)[number]

export const CRITERION_LABELS: Record<Criterion, string> = {
  fit: 'Compatibilidad',
  compensation: 'Compensación',
  growth: 'Crecimiento',
  company_quality: 'Calidad de empresa',
  hire_probability: 'Probabilidad de contratación',
}

export type SubScores = Record<Criterion, { score: number; reason: string }>
export type Weights = Record<Criterion, number>

export const DEFAULT_WEIGHTS: Weights = {
  fit: 1,
  compensation: 1,
  growth: 1,
  company_quality: 1,
  hire_probability: 1,
}

export const DEFAULT_THRESHOLD = 60
