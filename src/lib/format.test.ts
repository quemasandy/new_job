import { describe, expect, it } from 'vitest'
import { formatDay, formatDue, formatUsdMonth, overdueBy, toLocalInput } from './format'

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
