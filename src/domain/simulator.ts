import { MIN_SAMPLE, REFERENCE_RATES, type OriginStep } from './bottleneck'
import type { Transition } from './funnel'

export type SimRates = {
  toScreening: number
  toInterview: number
  toOffer: number
  toHire: number
}

export function simulate(
  applications: number,
  rates: SimRates,
): { screening: number; interviews: number; offers: number; hires: number } {
  const screening = applications * rates.toScreening
  const interviews = screening * rates.toInterview
  const offers = interviews * rates.toOffer
  const hires = offers * rates.toHire
  return { screening, interviews, offers, hires }
}

export function initialRates(
  transitions: Transition[],
  reference: Record<OriginStep, number> = REFERENCE_RATES,
): SimRates {
  const pick = (from: OriginStep): number => {
    const t = transitions.find((x) => x.from === from)
    return t && t.rate !== null && t.fromCount >= MIN_SAMPLE ? t.rate : reference[from]
  }
  return {
    toScreening: pick('applied'),
    toInterview: pick('screening'),
    toOffer: pick('interviewing'),
    toHire: pick('offer'),
  }
}
