import { describe, expect, it } from 'vitest'
import { formatDecimal, formatDay, formatDue, formatPercent, formatPoints, formatReevaluation, formatReputation, formatSchedule, formatUsdMonth, overdueBy, toLocalInput } from './format'

describe('formatUsdMonth', () => {
  it('groups thousands with a dot, always', () => {
    expect(formatUsdMonth(3500)).toBe('USD 3.500/mes')
    expect(formatUsdMonth(900)).toBe('USD 900/mes')
    expect(formatUsdMonth(12000)).toBe('USD 12.000/mes')
  })
})

describe('date helpers (es)', () => {
  const d = new Date(2026, 11, 7, 14, 30)
  it('formats day, due and local input', () => {
    expect(formatDay(d)).toBe('lunes 7 de diciembre')
    expect(formatDue(d)).toBe('lun 7 dic, 14:30')
    expect(toLocalInput(d)).toBe('2026-12-07T14:30')
  })
  it('says how overdue', () => {
    const now = new Date(2026, 11, 10, 9, 0)
    expect(overdueBy(d, now)).toBe('hace 3 días')
    expect(overdueBy(new Date(2026, 11, 9, 9), now)).toBe('hace 1 día')
    expect(overdueBy(new Date(2026, 11, 10, 8), now)).toBe('hoy')
  })
})

describe('strategy and company formats', () => {
  it('formats schedule, reputation and the re-evaluation message', () => {
    expect(formatSchedule({ days: [6, 3], time: '10:00' })).toBe('mié y sáb · 10:00')
    expect(formatSchedule({ days: [0, 1, 5], time: '08:30' })).toBe('lun, vie y dom · 08:30')
    expect(formatSchedule({ days: [2], time: '09:00' })).toBe('mar · 09:00')
    expect(formatSchedule({ days: [], time: '09:00' })).toBe('Sin días')
    expect(formatReputation(4.2, 310)).toBe('4,2 ★ (310)')
    expect(formatReputation(4, null)).toBe('4,0 ★')
    expect(formatReputation(3.75, 12)).toBe('3,75 ★ (12)')
    expect(formatReevaluation({ changed: 3, wouldDiscard: 1 }))
      .toBe('Reevaluadas: 3 con cambios · 1 quedarían descartadas (tienen un bloqueo para que confirmes)')
  })
})

describe('dashboard number formats', () => {
  it('formats a rate as a percent with a decimal comma', () => {
    expect(formatPercent(0.2)).toBe('20,0 %')
    expect(formatPercent(1 / 3)).toBe('33,3 %')
    expect(formatPercent(0.1234, 0)).toBe('12 %')
    expect(formatPercent(0)).toBe('0,0 %')
    expect(formatPercent(null)).toBe('—')
  })
  it('formats decimals in es locale', () => {
    expect(formatDecimal(30, 2)).toBe('30,00')
    expect(formatDecimal(0.9900000001, 2)).toBe('0,99')
    expect(formatDecimal(Number.NaN, 2)).toBe('—')
  })
  it('formats a difference in percentage points with its sign', () => {
    expect(formatPoints(0.125)).toBe('+12,5 pp')
    expect(formatPoints(-0.05)).toBe('−5,0 pp')
    expect(formatPoints(0)).toBe('0,0 pp')
    expect(formatPoints(null)).toBe('—')
  })
})
