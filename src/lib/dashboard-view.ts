import { startOfDay, subDays } from 'date-fns'
import type { DashboardData, DashboardFeedback } from '@/db/repo/dashboard'
import { diagnose, MIN_SAMPLE, type Diagnosis } from '@/domain/bottleneck'
import {
  channelAttribution, countLastNDays, FUNNEL_STEP_LABELS, FUNNEL_STEPS, funnelCounts, keyRates,
  sourceAttribution, transitions, type ChannelRow, type FunnelStep, type SourceRow,
} from '@/domain/funnel'
import {
  compareGroups, leadJourney, SITUATION_LABELS, whyStopped, type GroupDimension, type GroupStat, type Situation,
} from '@/domain/insights'
import { STAGE_LABELS, STAGES, type CloseReason, type Stage } from '@/domain/pipeline'
import { initialRates, type SimRates } from '@/domain/simulator'

export type JourneySegment = { stage: Stage; label: string; days: number }

export type JourneyRow = {
  id: number
  title: string
  companyName: string
  stage: Stage
  stageLabel: string
  daysInStage: number
  segments: JourneySegment[]
  /** Text alternative of the stacked bar. */
  ariaLabel: string
  situation: Situation
  situationLabel: string
}

export type FunnelBar = {
  step: FunnelStep
  label: string
  count: number
  /** Share of the previous step; null for the first bar or without a base. */
  rateFromPrevious: number | null
}

export type WeekMetric = { value: number | null; target: number | null }

export type StopRow = { stage: Stage; stageLabel: string; counts: Partial<Record<CloseReason, number>> }

export type DashboardView = {
  journey: { rows: JourneyRow[] }
  funnel: {
    steps: FunnelBar[]
    keyRates: ReturnType<typeof keyRates>
    diagnosis: { status: 'issues' | 'insufficient_data' | 'ok'; diagnoses: Diagnosis[] }
    simulator: {
      applications: number
      rates: SimRates
      /** Per control (screening, interviews, offer, hire): true when the rate is the user's own. */
      fromData: [boolean, boolean, boolean, boolean]
    }
    sources: SourceRow[]
    channels: ChannelRow[]
    week: { applications: WeekMetric; interviews: WeekMetric; appliedToScreening: WeekMetric }
  }
  works: { dim: GroupDimension; overallRate: number | null; n: number; groups: GroupStat[] }
  whyStopped: {
    topDiscardReasons: { label: string; count: number }[]
    byStage: StopRow[]
    feedback: DashboardFeedback[]
  }
}

const SITUATION_ORDER: Situation[] = ['blocked', 'stalled', 'advancing', 'won', 'closed']
const DEFAULT_APPLICATIONS = 150
const RECENT_CLOSED_DAYS = 30

function journeyRows(data: DashboardData, now: Date): JourneyRow[] {
  const recentSince = startOfDay(subDays(now, RECENT_CLOSED_DAYS))
  return data.journeys
    .filter((j) => j.status !== 'closed' || (j.endedAt !== null && j.endedAt >= recentSince))
    .map((j) => {
      const r = leadJourney(j, now, data.settings.stallDays)
      const segments = STAGES
        .map((stage) => ({ stage, label: STAGE_LABELS[stage], days: r.daysByStage[stage] ?? 0 }))
        .filter((s) => s.days > 0)
      return {
        id: j.id,
        title: j.title,
        companyName: j.companyName,
        stage: j.stage,
        stageLabel: STAGE_LABELS[j.stage],
        daysInStage: r.daysInCurrentStage,
        segments,
        ariaLabel: segments.length === 0
          ? 'Sin días registrados'
          : segments.map((s) => `${s.label} ${s.days} d`).join(' · '),
        situation: r.situation,
        situationLabel: SITUATION_LABELS[r.situation],
      }
    })
    .sort((a, b) =>
      SITUATION_ORDER.indexOf(a.situation) - SITUATION_ORDER.indexOf(b.situation)
      || b.daysInStage - a.daysInStage || a.id - b.id)
}

/** Composes every number of the Dashboard from the domain functions; the components only render. */
export function buildDashboardView(data: DashboardData, dim: GroupDimension, now: Date): DashboardView {
  const counts = funnelCounts(data.funnelLeads)
  const trans = transitions(counts)
  const rates = keyRates(counts)

  const steps: FunnelBar[] = FUNNEL_STEPS.map((step, i) => ({
    step,
    label: FUNNEL_STEP_LABELS[step],
    count: counts[step],
    rateFromPrevious: i === 0 ? null : trans[i - 1].rate,
  }))

  const applicationsDefault = counts.applied > 0 ? counts.applied : DEFAULT_APPLICATIONS
  const origins = ['applied', 'screening', 'interviewing', 'offer'] as const
  const fromData = origins.map((o) => {
    const t = trans.find((x) => x.from === o)
    return t !== undefined && t.rate !== null && t.fromCount >= MIN_SAMPLE
  }) as [boolean, boolean, boolean, boolean]

  const { settings } = data
  const baselineScreening = settings.baselineAppliedToScreening
  const stopped = whyStopped(data.whyStopped)
  const compared = compareGroups(data.appliedLeads, dim)

  return {
    journey: { rows: journeyRows(data, now) },
    funnel: {
      steps,
      keyRates: rates,
      diagnosis: diagnose({
        transitions: trans,
        discoveredLast14d: data.discoveredLast14d,
        offerSalariesUsdMonth: data.offerSalariesUsdMonth,
        floorSalaryUsdMonth: data.profile.floorSalaryUsdMonth,
      }),
      simulator: { applications: applicationsDefault, rates: initialRates(trans), fromData },
      sources: sourceAttribution(data.funnelLeads),
      channels: channelAttribution(data.applications),
      week: {
        applications: { value: countLastNDays(data.applicationDates, now, 7), target: settings.weeklyApplicationsGoal },
        interviews: {
          value: countLastNDays(data.interviewDates, now, 7),
          target: settings.baselineInterviewsPerWeek,
        },
        appliedToScreening: {
          value: rates.appliedToScreening,
          target: baselineScreening === null ? null : baselineScreening / 100,
        },
      },
    },
    works: { dim, overallRate: compared.overallRate, n: data.appliedLeads.length, groups: compared.groups },
    whyStopped: {
      topDiscardReasons: stopped.topDiscardReasons,
      byStage: STAGES
        .filter((stage) => stopped.closeReasonsByStage[stage])
        .map((stage) => ({ stage, stageLabel: STAGE_LABELS[stage], counts: stopped.closeReasonsByStage[stage] ?? {} })),
      feedback: data.recentFeedback,
    },
  }
}
