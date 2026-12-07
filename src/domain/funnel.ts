import { startOfDay, subDays } from 'date-fns'
import { CHANNELS, stageIndex, type Channel, type Stage } from './pipeline'

export const FUNNEL_STEPS = [
  'discovered', 'verified', 'qualified', 'preparing', 'applied',
  'screening', 'interviewing', 'offer', 'hired',
] as const
export type FunnelStep = (typeof FUNNEL_STEPS)[number]

export const FUNNEL_STEP_LABELS: Record<FunnelStep, string> = {
  discovered: 'Descubiertas',
  verified: 'Verificadas',
  qualified: 'Calificadas',
  preparing: 'En preparación',
  applied: 'Postuladas',
  screening: 'Screening',
  interviewing: 'Entrevistas',
  offer: 'Ofertas',
  hired: 'Contrataciones',
}

export type FunnelLead = { maxStage: Stage; verified: boolean; source: string }
export type FunnelCounts = Record<FunnelStep, number>

const ratio = (num: number, den: number): number | null => (den === 0 ? null : num / den)

function reached(lead: FunnelLead, step: FunnelStep): boolean {
  if (step === 'verified') {
    return lead.verified || stageIndex(lead.maxStage) >= stageIndex('qualified')
  }
  return stageIndex(lead.maxStage) >= stageIndex(step)
}

export function funnelCounts(leads: FunnelLead[]): FunnelCounts {
  const counts = Object.fromEntries(FUNNEL_STEPS.map((s) => [s, 0])) as FunnelCounts
  for (const lead of leads) {
    for (const step of FUNNEL_STEPS) {
      if (step === 'discovered' || reached(lead, step)) counts[step] += 1
    }
  }
  return counts
}

export type Transition = {
  from: FunnelStep
  to: FunnelStep
  fromCount: number
  toCount: number
  rate: number | null
}

export function transitions(counts: FunnelCounts): Transition[] {
  return FUNNEL_STEPS.slice(0, -1).map((from, i) => {
    const to = FUNNEL_STEPS[i + 1]
    return {
      from,
      to,
      fromCount: counts[from],
      toCount: counts[to],
      rate: ratio(counts[to], counts[from]),
    }
  })
}

export function keyRates(counts: FunnelCounts): {
  appliedToScreening: number | null
  appliedToOffer: number | null
  appliedToHired: number | null
} {
  return {
    appliedToScreening: ratio(counts.screening, counts.applied),
    appliedToOffer: ratio(counts.offer, counts.applied),
    appliedToHired: ratio(counts.hired, counts.applied),
  }
}

export type SourceRow = {
  source: string
  leads: number
  applied: number
  screening: number
  rate: number | null
}

export function sourceAttribution(leads: FunnelLead[]): SourceRow[] {
  const bySource = new Map<string, SourceRow>()
  for (const lead of leads) {
    const row = bySource.get(lead.source) ?? {
      source: lead.source, leads: 0, applied: 0, screening: 0, rate: null,
    }
    row.leads += 1
    if (reached(lead, 'applied')) row.applied += 1
    if (reached(lead, 'screening')) row.screening += 1
    bySource.set(lead.source, row)
  }
  return [...bySource.values()]
    .map((r) => ({ ...r, rate: ratio(r.screening, r.applied) }))
    .sort((a, b) => b.leads - a.leads || a.source.localeCompare(b.source))
}

export type ChannelRow = {
  channel: Channel
  applications: number
  responses: number
  rate: number | null
}

export function channelAttribution(
  apps: { channel: Channel; respondedAt: Date | null }[],
): ChannelRow[] {
  return CHANNELS.map((channel) => {
    const mine = apps.filter((a) => a.channel === channel)
    const responses = mine.filter((a) => a.respondedAt !== null).length
    return {
      channel,
      applications: mine.length,
      responses,
      rate: ratio(responses, mine.length),
    }
  })
}

export function countLastNDays(dates: Date[], now: Date, n = 7): number {
  const start = startOfDay(subDays(now, n - 1))
  return dates.filter((d) => d >= start && d <= now).length
}
