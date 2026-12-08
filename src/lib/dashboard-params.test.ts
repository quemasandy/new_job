import { describe, expect, it } from 'vitest'
import { dashboardHref, parseDashboardParams } from './dashboard-params'

describe('parseDashboardParams', () => {
  it('defaults to todo, recorrido and channel', () => {
    expect(parseDashboardParams({})).toEqual({ strategyId: undefined, period: 'todo', view: 'recorrido', dim: 'channel' })
  })
  it('reads valid values', () => {
    expect(parseDashboardParams({ estrategia: '4', periodo: '30', vista: 'que-funciona', dim: 'industry' }))
      .toEqual({ strategyId: 4, period: '30', view: 'que-funciona', dim: 'industry' })
    expect(parseDashboardParams({ periodo: '90', vista: 'por-que' })).toMatchObject({ period: '90', view: 'por-que' })
  })
  it('ignores invalid values', () => {
    expect(parseDashboardParams({ estrategia: '0', periodo: '7', vista: 'x', dim: 'nope' }))
      .toEqual({ strategyId: undefined, period: 'todo', view: 'recorrido', dim: 'channel' })
    expect(parseDashboardParams({ estrategia: ['1', '2'], vista: ['embudo'] }))
      .toMatchObject({ strategyId: undefined, view: 'recorrido' })
  })
})

describe('dashboardHref', () => {
  const base = parseDashboardParams({})
  it('omits defaults', () => {
    expect(dashboardHref(base, {})).toBe('/dashboard')
  })
  it('keeps the other filters when one changes', () => {
    const current = parseDashboardParams({ estrategia: '2', periodo: '90', vista: 'embudo' })
    expect(dashboardHref(current, { view: 'que-funciona' })).toBe('/dashboard?estrategia=2&periodo=90&vista=que-funciona')
    expect(dashboardHref(current, { strategyId: undefined, period: 'todo' })).toBe('/dashboard?vista=embudo')
    expect(dashboardHref(current, { dim: 'industry' })).toBe('/dashboard?estrategia=2&periodo=90&vista=embudo&dim=industry')
  })
})
