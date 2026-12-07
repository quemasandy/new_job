import { describe, expect, it } from 'vitest'
import { diagnose, REFERENCE_RATES, MIN_SAMPLE, MIN_DISCOVERED_14D } from './bottleneck'
import { funnelCounts, transitions, type FunnelCounts } from './funnel'

const healthy: FunnelCounts = {
  discovered: 100, verified: 80, qualified: 60, preparing: 50, applied: 45,
  screening: 25, interviewing: 15, offer: 6, hired: 3,
}
const base = { discoveredLast14d: 30, offerSalariesUsdMonth: [], floorSalaryUsdMonth: 2500 }

describe('diagnose', () => {
  it('constants', () => {
    expect(MIN_SAMPLE).toBe(10)
    expect(MIN_DISCOVERED_14D).toBe(20)
    expect(REFERENCE_RATES.applied).toBe(0.2)
  })
  it('empty dashboard is insufficient_data without volume issue', () => {
    const r = diagnose({ ...base, transitions: transitions(funnelCounts([])), discoveredLast14d: 0 })
    expect(r).toEqual({ status: 'insufficient_data', diagnoses: [] })
  })
  it('applied 40 -> 2 flags applied with severity 0.75', () => {
    const t = transitions({ ...healthy, applied: 40, screening: 2, interviewing: 0, offer: 0, hired: 0 })
    const r = diagnose({ ...base, transitions: t })
    expect(r.status).toBe('issues')
    const d = r.diagnoses.find((x) => x.id === 'rate:applied')!
    expect(d.severity).toBeCloseTo(0.75)
    expect(d.problem).toBe('Muchas postulaciones sin respuesta')
    expect(d.suggestion).toBe('Mejora tu CV, la selección de vacantes y el contacto directo')
    expect(typeof d.evidence).toBe('string')
  })
  it('applied 5 gives no diagnosis (small sample)', () => {
    const t = transitions({ ...healthy, applied: 5, screening: 0, interviewing: 0, offer: 0, hired: 0 })
    const r = diagnose({ ...base, transitions: t })
    expect(r.diagnoses.find((x) => x.id === 'rate:applied')).toBeUndefined()
  })
  it('low discovered flags volume', () => {
    const r = diagnose({ ...base, transitions: transitions(healthy), discoveredLast14d: 5 })
    const d = r.diagnoses.find((x) => x.id === 'volume')!
    expect(d.problem).toBe('Pocas vacantes descubiertas')
    expect(d.suggestion).toBe('Amplía tus fuentes: prospecta más empresas o agrega fuentes')
    expect(d.severity).toBeCloseTo(0.75)
    expect(r.status).toBe('issues')
  })
  it('offers below floor flag salary', () => {
    const r = diagnose({
      ...base, transitions: transitions(healthy),
      offerSalariesUsdMonth: [2000, 2400, 3500], floorSalaryUsdMonth: 2500,
    })
    const d = r.diagnoses.find((x) => x.id === 'salary')!
    expect(d.problem).toBe('Ofertas con salario bajo')
    expect(d.suggestion).toBe('Cambia tu mercado objetivo')
    expect(d.severity).toBeCloseTo(2 / 3)
  })
  it('minority of offers below floor is not flagged', () => {
    const r = diagnose({
      ...base, transitions: transitions(healthy),
      offerSalariesUsdMonth: [2000, 3000, 3500], floorSalaryUsdMonth: 2500,
    })
    expect(r.diagnoses.find((x) => x.id === 'salary')).toBeUndefined()
  })
  it('everything above reference is ok', () => {
    const r = diagnose({ ...base, transitions: transitions(healthy) })
    expect(r).toEqual({ status: 'ok', diagnoses: [] })
  })
  it('qualified and preparing share texts but have separate ids', () => {
    const t = transitions({ ...healthy, discovered: 100, verified: 80, qualified: 60, preparing: 20, applied: 5, screening: 3, interviewing: 2, offer: 1, hired: 1 })
    const r = diagnose({ ...base, transitions: t })
    const q = r.diagnoses.find((x) => x.id === 'rate:qualified')!
    const p = r.diagnoses.find((x) => x.id === 'rate:preparing')!
    expect(q.problem).toBe('Calificadas que no llegan a postularse')
    expect(q.suggestion).toBe('Prioriza las de mayor puntaje o sube el umbral para enfocarte')
    expect(p.problem).toBe(q.problem)
    expect(p.suggestion).toBe(q.suggestion)
  })
  it('sorts by severity desc, insufficient_data when nothing has a sample', () => {
    const t = transitions({ ...healthy, discovered: 100, verified: 20, qualified: 20, preparing: 20, applied: 20, screening: 2, interviewing: 1, offer: 0, hired: 0 })
    const r = diagnose({ ...base, transitions: t })
    const sev = r.diagnoses.map((d) => d.severity)
    expect(sev).toEqual([...sev].sort((a, b) => b - a))
    const small = diagnose({ ...base, transitions: transitions({ ...healthy, discovered: 5, verified: 5, qualified: 5, preparing: 5, applied: 5, screening: 5, interviewing: 5, offer: 5, hired: 5 }) })
    expect(small.status).toBe('insufficient_data')
  })
  it('empty case has no NaN/Infinity', () => {
    const r = diagnose({ ...base, transitions: transitions(funnelCounts([])), discoveredLast14d: 0 })
    expect(r.diagnoses.every((d) => Number.isFinite(d.severity))).toBe(true)
  })
})
