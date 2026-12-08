import { differenceInCalendarDays } from 'date-fns'
import { count, eq, inArray, isNull } from 'drizzle-orm'
import { countLastNDays, type FunnelLead } from '../../domain/funnel'
import {
  bucketDaysSincePosted, bucketScore, type AppliedLead, type GroupDimension, type JourneyInput,
} from '../../domain/insights'
import { CHANNEL_LABELS, maxStageReached, type Channel, stageIndex, type CloseReason, type Stage } from '../../domain/pipeline'
import type { DB } from '../client'
import {
  activities, applications, blockers, companies, contacts, cvVersions, offers, opportunities, strategies,
} from '../schema'
import type { Profile, Settings } from '../schema'
import { getProfile } from './profile'
import { getSettings } from './settings'

export type DashboardFilter = {
  strategyId?: number
  /** Cohort by discovery date: only leads created at or after it. */
  from?: Date
}

export type DashboardJourney = JourneyInput & { id: number; title: string; companyName: string }

export type DashboardData = {
  funnelLeads: FunnelLead[]
  journeys: DashboardJourney[]
  appliedLeads: AppliedLead[]
  whyStopped: {
    discardReasons: string[]
    closed: { reason: CloseReason; maxStage: Stage }[]
  }
  discoveredLast14d: number
  offerSalariesUsdMonth: number[]
  applicationDates: Date[]
  /** Every application of the included leads (for the per-channel response rate). */
  applications: { channel: Channel; respondedAt: Date | null }[]
  /** Newest 10 closed leads with a text from the company or our own hypotheses. */
  recentFeedback: DashboardFeedback[]
  interviewDates: Date[]
  profile: Profile
  settings: Settings
}

export type DashboardFeedback = {
  id: number
  title: string
  companyName: string
  closedAt: Date
  reason: CloseReason
  companyFeedback: string | null
  ourHypotheses: string | null
}

type StageEvent = { at: Date; to: Stage }
type StatusEvent = JourneyInput['statusEvents'][number]

/**
 * Everything the Dashboard computes from, in a fixed handful of queries (no per-lead queries).
 * The period is a cohort: leads discovered since `from`; the stage history comes from the
 * `stage_change` activities, so a lead that went back keeps the furthest stage it reached, and the
 * `closed`/`reactivated` ones mark the periods the journey counts in no stage.
 */
export function loadDashboardData(db: DB, filter: DashboardFilter = {}, now = new Date()): DashboardData {
  const byStrategy = filter.strategyId !== undefined ? eq(opportunities.strategyId, filter.strategyId) : undefined
  const rows = db.select({
    opp: opportunities,
    companyName: companies.name,
    industry: companies.industry,
    strategyName: strategies.name,
  })
    .from(opportunities)
    .innerJoin(companies, eq(opportunities.companyId, companies.id))
    .leftJoin(strategies, eq(opportunities.strategyId, strategies.id))
    .where(byStrategy)
    .orderBy(opportunities.id)
    .all()

  const discoveredLast14d = countLastNDays(rows.map((r) => r.opp.createdAt), now, 14)
  const included = filter.from ? rows.filter((r) => r.opp.createdAt >= filter.from!) : rows
  const ids = new Set(included.map((r) => r.opp.id))
  // Weekly activity is not a discovery cohort: it follows the strategy filter only.
  const strategyIds = new Set(rows.map((r) => r.opp.id))

  const eventsByLead = new Map<number, StageEvent[]>()
  const stageChanges = db.select({ opportunityId: activities.opportunityId, at: activities.at, data: activities.data })
    .from(activities).where(eq(activities.type, 'stage_change')).orderBy(activities.at, activities.id).all()
  for (const a of stageChanges) {
    if (a.opportunityId === null || !strategyIds.has(a.opportunityId)) continue
    const list = eventsByLead.get(a.opportunityId) ?? []
    list.push({ at: a.at, to: (a.data as { to: Stage }).to })
    eventsByLead.set(a.opportunityId, list)
  }
  const statusEventsByLead = new Map<number, StatusEvent[]>()
  const statusChanges = db.select({ opportunityId: activities.opportunityId, at: activities.at, type: activities.type })
    .from(activities).where(inArray(activities.type, ['closed', 'reactivated']))
    .orderBy(activities.at, activities.id).all()
  for (const a of statusChanges) {
    if (a.opportunityId === null || !ids.has(a.opportunityId)) continue
    const list = statusEventsByLead.get(a.opportunityId) ?? []
    list.push({ at: a.at, type: a.type as StatusEvent['type'] })
    statusEventsByLead.set(a.opportunityId, list)
  }

  const openBlockers = new Map(
    db.select({ id: blockers.opportunityId, n: count() }).from(blockers)
      .where(isNull(blockers.resolvedAt)).groupBy(blockers.opportunityId).all().map((r) => [r.id, r.n]),
  )

  // Oldest first, so the first application seen per lead is its earliest.
  const firstApplication = new Map<number, {
    channel: keyof typeof CHANNEL_LABELS
    sentAt: Date
    cvLabel: string | null
    contactKind: string | null
  }>()
  const applicationDates: Date[] = []
  const applicationList: DashboardData['applications'] = []
  const applicationRows = db.select({
    opportunityId: applications.opportunityId,
    channel: applications.channel,
    sentAt: applications.sentAt,
    respondedAt: applications.respondedAt,
    cvLabel: cvVersions.label,
    contactKind: contacts.kind,
  })
    .from(applications)
    .leftJoin(cvVersions, eq(applications.cvVersionId, cvVersions.id))
    .leftJoin(contacts, eq(applications.contactId, contacts.id))
    .orderBy(applications.sentAt, applications.id)
    .all()
  for (const a of applicationRows) {
    if (!strategyIds.has(a.opportunityId)) continue
    applicationDates.push(a.sentAt)
    if (!ids.has(a.opportunityId)) continue
    applicationList.push({ channel: a.channel, respondedAt: a.respondedAt })
    if (!firstApplication.has(a.opportunityId)) firstApplication.set(a.opportunityId, a)
  }

  const offerSalariesUsdMonth = db.select({ opportunityId: offers.opportunityId, salary: offers.salaryUsdMonth })
    .from(offers).all()
    .filter((o) => ids.has(o.opportunityId) && o.salary !== null)
    .map((o) => o.salary as number)

  const interviewDates: Date[] = []
  for (const events of eventsByLead.values()) {
    for (const e of events) {
      if (e.to === 'screening' || e.to === 'interviewing') interviewDates.push(e.at)
    }
  }

  const funnelLeads: FunnelLead[] = []
  const journeys: DashboardJourney[] = []
  const appliedLeads: AppliedLead[] = []
  const discardReasons: string[] = []
  const closed: { reason: CloseReason; maxStage: Stage }[] = []
  const feedback: DashboardFeedback[] = []
  const text = (v: string | null) => (v !== null && v.trim() !== '' ? v : null)

  for (const { opp, companyName, industry, strategyName } of included) {
    const events = eventsByLead.get(opp.id) ?? []
    const maxStage = maxStageReached([...events.map((e) => e.to), opp.stage])
    funnelLeads.push({ maxStage, verified: opp.verified, source: opp.source })
    journeys.push({
      id: opp.id,
      title: opp.title,
      companyName,
      status: opp.status,
      stage: opp.stage,
      createdAt: opp.createdAt,
      events,
      statusEvents: statusEventsByLead.get(opp.id) ?? [],
      openBlockers: opp.status === 'active' ? (openBlockers.get(opp.id) ?? 0) : 0,
      endedAt: opp.status === 'active' ? null : opp.closedAt,
    })
    if (opp.status === 'closed' && opp.closeReason) {
      closed.push({ reason: opp.closeReason, maxStage })
      if (opp.closeReason === 'discarded' && opp.closeNote) discardReasons.push(opp.closeNote)
      const companyFeedback = text(opp.companyFeedback)
      const ourHypotheses = text(opp.ourHypotheses)
      if (opp.closedAt && (companyFeedback || ourHypotheses)) {
        feedback.push({
          id: opp.id, title: opp.title, companyName, closedAt: opp.closedAt, reason: opp.closeReason,
          companyFeedback, ourHypotheses,
        })
      }
    }

    const first = firstApplication.get(opp.id)
    if (first) {
      const dims: Record<GroupDimension, string | null> = {
        channel: CHANNEL_LABELS[first.channel],
        referral: first.channel === 'referral' || first.contactKind === 'referral' ? 'Sí' : 'No',
        cv_version: first.cvLabel,
        days_since_posted_at_apply: opp.postedAt
          ? bucketDaysSincePosted(differenceInCalendarDays(first.sentAt, opp.postedAt))
          : null,
        score_bucket: bucketScore(opp.score),
        strategy: strategyName,
        role_type: opp.roleType,
        industry,
      }
      appliedLeads.push({ reachedScreening: stageIndex(maxStage) >= stageIndex('screening'), dims })
    }
  }

  return {
    funnelLeads,
    journeys,
    appliedLeads,
    whyStopped: { discardReasons, closed },
    discoveredLast14d,
    offerSalariesUsdMonth,
    applicationDates,
    applications: applicationList,
    recentFeedback: feedback.sort((a, b) => b.closedAt.getTime() - a.closedAt.getTime() || b.id - a.id).slice(0, 10),
    interviewDates,
    profile: getProfile(db),
    settings: getSettings(db),
  }
}
