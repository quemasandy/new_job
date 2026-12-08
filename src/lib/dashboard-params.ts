import { GROUP_DIMENSIONS, type GroupDimension } from '@/domain/insights'

export const PERIODS = ['30', '90', 'todo'] as const
export type Period = (typeof PERIODS)[number]
export const PERIOD_LABELS: Record<Period, string> = { '30': '30 días', '90': '90 días', todo: 'Todo' }

export const VIEWS = ['recorrido', 'embudo', 'que-funciona', 'por-que'] as const
export type View = (typeof VIEWS)[number]
export const VIEW_LABELS: Record<View, string> = {
  recorrido: 'Recorrido',
  embudo: 'Embudo',
  'que-funciona': 'Qué funciona',
  'por-que': 'Por qué se detienen',
}

export type DashboardParams = {
  strategyId: number | undefined
  period: Period
  view: View
  dim: GroupDimension
}

type Raw = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

/** Reads the dashboard URL filters; anything invalid falls back to its default. */
export function parseDashboardParams(raw: Raw): DashboardParams {
  const strategy = one(raw.estrategia)
  return {
    strategyId: strategy && /^[1-9]\d*$/.test(strategy) ? Number(strategy) : undefined,
    period: PERIODS.find((p) => p === one(raw.periodo)) ?? 'todo',
    view: VIEWS.find((v) => v === one(raw.vista)) ?? 'recorrido',
    dim: GROUP_DIMENSIONS.find((d) => d === one(raw.dim)) ?? 'channel',
  }
}

/** Link to the dashboard with `patch` applied over `current`; defaults are left out of the URL. */
export function dashboardHref(current: DashboardParams, patch: Partial<DashboardParams>): string {
  const next = { ...current, ...patch }
  const qs = new URLSearchParams()
  if (next.strategyId !== undefined) qs.set('estrategia', String(next.strategyId))
  if (next.period !== 'todo') qs.set('periodo', next.period)
  if (next.view !== 'recorrido') qs.set('vista', next.view)
  if (next.dim !== 'channel') qs.set('dim', next.dim)
  const s = qs.toString()
  return s ? `/dashboard?${s}` : '/dashboard'
}
