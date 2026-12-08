import { differenceInCalendarDays } from 'date-fns'
import { stageIndex, type CloseReason, type OpportunityStatus, type Stage } from './pipeline'
import { daysInStage, isStalled, type StallDays } from './today'

export type Situation = 'advancing' | 'stalled' | 'blocked' | 'closed' | 'won'

export const SITUATION_LABELS: Record<Situation, string> = {
  advancing: 'Avanzando',
  stalled: 'Estancado',
  blocked: 'Bloqueado',
  closed: 'Cerrado',
  won: 'Contratado',
}

export type JourneyInput = {
  status: OpportunityStatus
  stage: Stage
  createdAt: Date
  /** Stage changes (creation included). */
  events: { at: Date; to: Stage }[]
  /** Closures and reactivations: a closed period counts in no stage; a reactivation restarts the same stage. */
  statusEvents: { at: Date; type: 'closed' | 'reactivated' }[]
  openBlockers: number
  endedAt: Date | null
}

type Segment = { stage: Stage; start: Date; end: Date | null }

/**
 * The lead's time split into stage segments: a stage change ends the open segment and starts one of
 * the new stage; a closure only ends it; a reactivation starts a new segment of the stage it was
 * closed in. Ties keep stage changes before closures and reactivations.
 */
function journeySegments(input: JourneyInput): Segment[] {
  const marks = [
    ...input.events.map((e) => ({ at: e.at, kind: 'stage' as const, to: e.to })),
    ...input.statusEvents.map((e) => ({ at: e.at, kind: e.type, to: null })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime())

  const segments: Segment[] = []
  const firstStage = marks.find((m) => m.kind === 'stage')
  if (!firstStage || firstStage.at.getTime() > input.createdAt.getTime()) {
    segments.push({ stage: firstStage ? 'discovered' : input.stage, start: input.createdAt, end: null })
  }
  for (const m of marks) {
    const open = segments.at(-1)
    if (open && open.end === null) open.end = m.at
    if (m.kind === 'stage') segments.push({ stage: m.to, start: m.at, end: null })
    else if (m.kind === 'reactivated') segments.push({ stage: open?.stage ?? input.stage, start: m.at, end: null })
  }
  return segments
}

export function leadJourney(
  input: JourneyInput,
  now: Date,
  stallDays: StallDays,
): {
  daysByStage: Partial<Record<Stage, number>>
  daysInCurrentStage: number
  situation: Situation
} {
  const end = input.endedAt ?? now
  const segments = journeySegments(input)

  const daysByStage: Partial<Record<Stage, number>> = {}
  for (const seg of segments) {
    daysByStage[seg.stage] = (daysByStage[seg.stage] ?? 0) + differenceInCalendarDays(seg.end ?? end, seg.start)
  }

  const current = segments[segments.length - 1]
  const daysInCurrentStage = daysInStage(current.start, current.end ?? end)

  let situation: Situation
  if (input.status === 'won') situation = 'won'
  else if (input.status === 'closed') situation = 'closed'
  else if (input.openBlockers > 0) situation = 'blocked'
  else if (isStalled(input.stage, daysInCurrentStage, stallDays)) situation = 'stalled'
  else situation = 'advancing'

  return { daysByStage, daysInCurrentStage, situation }
}

export const GROUP_DIMENSIONS = [
  'channel',
  'referral',
  'cv_version',
  'days_since_posted_at_apply',
  'score_bucket',
  'strategy',
  'role_type',
  'industry',
] as const
export type GroupDimension = (typeof GROUP_DIMENSIONS)[number]

export const GROUP_DIMENSION_LABELS: Record<GroupDimension, string> = {
  channel: 'Canal',
  referral: 'Referido',
  cv_version: 'Versión de CV',
  days_since_posted_at_apply: 'Días desde publicación al postular',
  score_bucket: 'Puntaje',
  strategy: 'Estrategia',
  role_type: 'Tipo de rol',
  industry: 'Industria',
}

export function bucketDaysSincePosted(d: number | null): '0–3' | '4–7' | '8–14' | '15+' | null {
  if (d === null) return null
  if (d < 4) return '0–3'
  if (d < 8) return '4–7'
  if (d < 15) return '8–14'
  return '15+'
}

export function bucketScore(s: number | null): '<60' | '60–74' | '75–89' | '90+' | null {
  if (s === null) return null
  if (s < 60) return '<60'
  if (s < 75) return '60–74'
  if (s < 90) return '75–89'
  return '90+'
}

export type AppliedLead = {
  reachedScreening: boolean
  dims: Record<GroupDimension, string | null>
}

export type GroupStat = {
  value: string
  n: number
  successes: number
  rate: number | null
  lift: number | null
  enough: boolean
}

export const NO_DATA_LABEL = 'Sin dato'

export function compareGroups(
  leads: AppliedLead[],
  dim: GroupDimension,
  minN = 5,
): { overallRate: number | null; groups: GroupStat[] } {
  const totalSuccesses = leads.filter((l) => l.reachedScreening).length
  const overallRate = leads.length === 0 ? null : totalSuccesses / leads.length

  const tally = new Map<string, { n: number; successes: number }>()
  for (const l of leads) {
    const value = l.dims[dim] ?? NO_DATA_LABEL
    const t = tally.get(value) ?? { n: 0, successes: 0 }
    t.n += 1
    if (l.reachedScreening) t.successes += 1
    tally.set(value, t)
  }

  const groups: GroupStat[] = [...tally].map(([value, { n, successes }]) => {
    const rate = n === 0 ? null : successes / n
    return {
      value,
      n,
      successes,
      rate,
      lift: rate === null || overallRate === null ? null : rate - overallRate,
      enough: n >= minN,
    }
  })

  groups.sort(
    (a, b) =>
      Number(b.enough) - Number(a.enough) ||
      (b.rate ?? 0) - (a.rate ?? 0) ||
      b.n - a.n ||
      a.value.localeCompare(b.value),
  )
  return { overallRate, groups }
}

export function whyStopped(input: {
  discardReasons: string[]
  closed: { reason: CloseReason; maxStage: Stage }[]
}): {
  topDiscardReasons: { label: string; count: number }[]
  closeReasonsByStage: Partial<Record<Stage, Partial<Record<CloseReason, number>>>>
} {
  const counts = new Map<string, number>()
  for (const r of input.discardReasons) counts.set(r, (counts.get(r) ?? 0) + 1)
  const topDiscardReasons = [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, 5)

  const closeReasonsByStage: Partial<Record<Stage, Partial<Record<CloseReason, number>>>> = {}
  const ordered = [...input.closed].sort((a, b) => stageIndex(a.maxStage) - stageIndex(b.maxStage))
  for (const { reason, maxStage } of ordered) {
    const byReason = (closeReasonsByStage[maxStage] ??= {})
    byReason[reason] = (byReason[reason] ?? 0) + 1
  }
  return { topDiscardReasons, closeReasonsByStage }
}

export const CAUSALITY_NOTE =
  'Muestra asociaciones, no causas: compara grupos con al menos 5 casos.'
