import { and, asc, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import {
  PRIORITIES, type Assignee, type CloseReason, type OpportunityKind, type OpportunityStatus, type Priority,
  type Stage, type Substate,
} from '../../domain/pipeline'
import type { RuleResult } from '../../domain/rules'
import type { DB } from '../client'
import {
  activities, applications, blockers, companies, companyLists, contacts, documents, offers, opportunities,
  opportunityContacts, strategies, tasks,
} from '../schema'
import type {
  Activity, Application, Blocker, Company, CompanyList, Contact, Document as DocumentRow, Offer, Opportunity, Task,
} from '../schema'
import { getStrategy, type StrategyWithRules } from './strategies'

// Read side of the opportunity repo: the pipeline board/archive and the lead detail.

/** The company's ACCEPTED list row in a strategy (suggested rows don't count). */
export function acceptedCompanyList(db: DB, strategyId: number | null, companyId: number): CompanyList | null {
  if (strategyId === null) return null
  return db.select().from(companyLists).where(and(
    eq(companyLists.strategyId, strategyId),
    eq(companyLists.companyId, companyId),
    eq(companyLists.status, 'accepted'),
  )).get() ?? null
}

export type PipelineFilter = {
  /** false ⇒ active and won (the board); true ⇒ closed (the archive). */
  archived: boolean
  strategyId?: number
  priority?: Priority
  onlyNeedsValidation?: boolean
  kind?: OpportunityKind
}

export type PipelineCard = {
  id: number
  title: string
  companyId: number
  companyName: string
  stage: Stage
  substate: Substate | null
  status: OpportunityStatus
  priority: Priority
  kind: OpportunityKind
  strategyId: number | null
  strategyName: string | null
  score: number | null
  salaryUsdMonth: number | null
  /** The earliest open task. */
  nextTask: { id: number; title: string; dueAt: Date; assignee: Assignee } | null
  openBlockers: number
  flags: {
    verified: boolean
    needsValidation: boolean
    readyToApply: boolean
    readyWithoutAsking: boolean
    planB: boolean
    fraud: boolean
  }
  closeReason: CloseReason | null
  closeNote: string | null
  companyFeedback: string | null
  ourHypotheses: string | null
  closedAt: Date | null
  reactivateAt: Date | null
  doNotReapply: boolean
  stageChangedAt: Date
}

/** The marks a lead carries on the board card and on its page ("Por validar" only while active). */
export function leadFlags(o: Opportunity, openBlockers: number): PipelineCard['flags'] {
  return {
    verified: o.verified,
    needsValidation: o.status === 'active' && openBlockers > 0,
    readyToApply: o.status === 'active' && o.qualification?.kind === 'ready' && openBlockers === 0
      && (o.stage === 'qualified' || o.stage === 'preparing'),
    readyWithoutAsking: o.readyWithoutAsking,
    planB: o.planB,
    fraud: o.fraudFlag,
  }
}

function toCard(
  o: Opportunity,
  companyName: string,
  strategyName: string | null,
  next: Task | undefined,
  openBlockers: number,
): PipelineCard {
  return {
    id: o.id,
    title: o.title,
    companyId: o.companyId,
    companyName,
    stage: o.stage,
    substate: o.substate,
    status: o.status,
    priority: o.priority,
    kind: o.kind,
    strategyId: o.strategyId,
    strategyName,
    score: o.score,
    salaryUsdMonth: o.salaryUsdMonth,
    nextTask: next ? { id: next.id, title: next.title, dueAt: next.dueAt, assignee: next.assignee } : null,
    openBlockers,
    flags: leadFlags(o, openBlockers),
    closeReason: o.closeReason,
    closeNote: o.closeNote,
    companyFeedback: o.companyFeedback,
    ourHypotheses: o.ourHypotheses,
    closedAt: o.closedAt,
    reactivateAt: o.reactivateAt,
    doNotReapply: o.doNotReapply,
    stageChangedAt: o.stageChangedAt,
  }
}

const dueTime = (c: PipelineCard) => c.nextTask?.dueAt.getTime() ?? Infinity

/** Board or archive cards, by priority, then next task due date (none last), then id. */
export function listPipeline(db: DB, filter: PipelineFilter): PipelineCard[] {
  const statuses: OpportunityStatus[] = filter.archived ? ['closed'] : ['active', 'won']
  const rows = db.select({ opp: opportunities, companyName: companies.name, strategyName: strategies.name })
    .from(opportunities)
    .innerJoin(companies, eq(opportunities.companyId, companies.id))
    .leftJoin(strategies, eq(opportunities.strategyId, strategies.id))
    .where(and(
      inArray(opportunities.status, statuses),
      filter.strategyId !== undefined ? eq(opportunities.strategyId, filter.strategyId) : undefined,
      filter.priority ? eq(opportunities.priority, filter.priority) : undefined,
      filter.kind ? eq(opportunities.kind, filter.kind) : undefined,
    ))
    .all()
  if (rows.length === 0) return []

  const ids = rows.map((r) => r.opp.id)
  const nextTasks = new Map<number, Task>()
  const open = db.select().from(tasks)
    .where(and(inArray(tasks.opportunityId, ids), eq(tasks.status, 'open')))
    .orderBy(asc(tasks.dueAt), asc(tasks.id)).all()
  for (const t of open) {
    if (t.opportunityId !== null && !nextTasks.has(t.opportunityId)) nextTasks.set(t.opportunityId, t)
  }
  const blockerCounts = new Map(
    db.select({ id: blockers.opportunityId, n: count() }).from(blockers)
      .where(and(inArray(blockers.opportunityId, ids), isNull(blockers.resolvedAt)))
      .groupBy(blockers.opportunityId).all().map((r) => [r.id, r.n]),
  )

  return rows
    .map((r) => toCard(r.opp, r.companyName, r.strategyName, nextTasks.get(r.opp.id), blockerCounts.get(r.opp.id) ?? 0))
    .filter((c) => !filter.onlyNeedsValidation || c.flags.needsValidation)
    .sort((a, b) =>
      PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) || dueTime(a) - dueTime(b) || a.id - b.id)
}

export type OpportunityDetail = {
  opportunity: Opportunity
  company: Company
  /** The accepted list row of the company in the lead's strategy. */
  companyList: CompanyList | null
  strategy: StrategyWithRules | null
  firedRules: RuleResult['fired']
  /** Open first, then resolved; each by creation. */
  blockers: Blocker[]
  /** Open by due date, then the rest by last update (newest first). */
  tasks: Task[]
  applications: Application[]
  contacts: Contact[]
  offer: Offer | null
  documents: DocumentRow[]
  /** Newest first. */
  activities: Activity[]
}

export function getOpportunityDetail(db: DB, id: number): OpportunityDetail | null {
  const opportunity = db.select().from(opportunities).where(eq(opportunities.id, id)).get()
  if (!opportunity) return null

  const allTasks = db.select().from(tasks).where(eq(tasks.opportunityId, id)).all()
  const openTasks = allTasks.filter((t) => t.status === 'open')
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime() || a.id - b.id)
  const otherTasks = allTasks.filter((t) => t.status !== 'open')
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime() || b.id - a.id)

  return {
    opportunity,
    company: db.select().from(companies).where(eq(companies.id, opportunity.companyId)).get()!,
    companyList: acceptedCompanyList(db, opportunity.strategyId, opportunity.companyId),
    strategy: opportunity.strategyId !== null ? getStrategy(db, opportunity.strategyId) : null,
    firedRules: opportunity.ruleResult?.fired ?? [],
    blockers: db.select().from(blockers).where(eq(blockers.opportunityId, id))
      .orderBy(sql`${blockers.resolvedAt} is not null`, asc(blockers.createdAt), asc(blockers.id)).all(),
    tasks: [...openTasks, ...otherTasks],
    applications: db.select().from(applications).where(eq(applications.opportunityId, id))
      .orderBy(desc(applications.sentAt), desc(applications.id)).all(),
    contacts: db.select({ contact: contacts }).from(opportunityContacts)
      .innerJoin(contacts, eq(opportunityContacts.contactId, contacts.id))
      .where(eq(opportunityContacts.opportunityId, id))
      .orderBy(asc(contacts.name), asc(contacts.id)).all().map((r) => r.contact),
    offer: db.select().from(offers).where(eq(offers.opportunityId, id)).get() ?? null,
    documents: db.select().from(documents).where(eq(documents.opportunityId, id))
      .orderBy(asc(documents.createdAt), asc(documents.id)).all(),
    activities: db.select().from(activities).where(eq(activities.opportunityId, id))
      .orderBy(desc(activities.at), desc(activities.id)).all(),
  }
}
