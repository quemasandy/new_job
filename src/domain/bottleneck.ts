import type { FunnelStep, Transition } from './funnel'

export type OriginStep = Exclude<FunnelStep, 'hired'>

export const REFERENCE_RATES: Record<OriginStep, number> = {
  discovered: 0.7,
  verified: 0.43,
  qualified: 0.6,
  preparing: 0.85,
  applied: 0.2,
  screening: 0.5,
  interviewing: 0.2,
  offer: 0.33,
}

export const MIN_SAMPLE = 10
export const MIN_DISCOVERED_14D = 20

export type Diagnosis = {
  id: string
  problem: string
  suggestion: string
  severity: number
  evidence: string
}

const QUALIFIED_TEXT = {
  problem: 'Calificadas que no llegan a postularse',
  suggestion: 'Prioriza las de mayor puntaje o sube el umbral para enfocarte',
}

const RATE_TEXTS: Record<OriginStep, { problem: string; suggestion: string }> = {
  discovered: {
    problem: 'Muchas vacantes no se pueden verificar',
    suggestion: 'Prioriza fuentes oficiales (ATS) y portales confiables',
  },
  verified: {
    problem: 'Pocas vacantes calificadas',
    suggestion: 'Mejora la segmentación: ajusta tus estrategias y reglas',
  },
  qualified: QUALIFIED_TEXT,
  preparing: QUALIFIED_TEXT,
  applied: {
    problem: 'Muchas postulaciones sin respuesta',
    suggestion: 'Mejora tu CV, la selección de vacantes y el contacto directo',
  },
  screening: {
    problem: 'Pocas entrevistas tras la evaluación inicial',
    suggestion: 'Mejora tu comunicación profesional y tu pitch',
  },
  interviewing: {
    problem: 'Entrevistas que no terminan en oferta',
    suggestion: 'Refuerza habilidades técnicas, diferenciación y presentación de resultados',
  },
  offer: {
    problem: 'Ofertas que no se cierran',
    suggestion: 'Revisa tu mercado objetivo y tu negociación',
  },
}

const STEP_NAMES: Record<FunnelStep, string> = {
  discovered: 'Descubiertas', verified: 'Verificadas', qualified: 'Calificadas',
  preparing: 'En preparación', applied: 'Postuladas', screening: 'Screening',
  interviewing: 'Entrevistas', offer: 'Ofertas', hired: 'Contrataciones',
}

const pct = (x: number) => `${Math.round(x * 100)} %`

export function diagnose(input: {
  transitions: Transition[]
  reference?: Record<OriginStep, number>
  discoveredLast14d: number
  offerSalariesUsdMonth: number[]
  floorSalaryUsdMonth: number
}): { status: 'issues' | 'insufficient_data' | 'ok'; diagnoses: Diagnosis[] } {
  const { transitions, discoveredLast14d, offerSalariesUsdMonth, floorSalaryUsdMonth } = input
  const reference = input.reference ?? REFERENCE_RATES

  if (transitions.length === 0 || transitions[0].fromCount === 0) {
    return { status: 'insufficient_data', diagnoses: [] }
  }

  const diagnoses: Diagnosis[] = []

  if (discoveredLast14d < MIN_DISCOVERED_14D) {
    diagnoses.push({
      id: 'volume',
      problem: 'Pocas vacantes descubiertas',
      suggestion: 'Amplía tus fuentes: prospecta más empresas o agrega fuentes',
      severity: 1 - discoveredLast14d / MIN_DISCOVERED_14D,
      evidence: `${discoveredLast14d} vacantes descubiertas en 14 días; mínimo ${MIN_DISCOVERED_14D}`,
    })
  }

  for (const t of transitions) {
    if (t.from === 'hired' || t.rate === null || t.fromCount < MIN_SAMPLE) continue
    const ref = reference[t.from]
    if (t.rate >= ref) continue
    diagnoses.push({
      id: `rate:${t.from}`,
      ...RATE_TEXTS[t.from],
      severity: 1 - t.rate / ref,
      evidence: `${STEP_NAMES[t.from]} → ${STEP_NAMES[t.to]}: ${pct(t.rate)} (${t.toCount} de ${t.fromCount}); referencia ${pct(ref)}`,
    })
  }

  const offers = offerSalariesUsdMonth
  if (offers.length > 0) {
    const below = offers.filter((s) => s < floorSalaryUsdMonth).length
    if (below >= offers.length / 2) {
      diagnoses.push({
        id: 'salary',
        problem: 'Ofertas con salario bajo',
        suggestion: 'Cambia tu mercado objetivo',
        severity: below / offers.length,
        evidence: `${below} de ${offers.length} ofertas por debajo del piso de ${floorSalaryUsdMonth} USD/mes`,
      })
    }
  }

  diagnoses.sort((a, b) => b.severity - a.severity)

  if (diagnoses.length > 0) return { status: 'issues', diagnoses }
  const anySample = transitions.some((t) => t.fromCount >= MIN_SAMPLE)
  return { status: anySample ? 'ok' : 'insufficient_data', diagnoses }
}
