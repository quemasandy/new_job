import { eq } from 'drizzle-orm'
import { RULE_FIELDS, missingDataDescription } from '../../domain/rules'
import type { DB } from '../client'
import { blockers, opportunities } from '../schema'
import type { Blocker, Opportunity } from '../schema'
import { leadRefs, logActivity, type AuthorOpts } from './activities'
import { requalify } from './opportunities'
import { atomically, loadOpportunity, syncBlockerTasks } from './opportunity-tasks'
import { getStrategy } from './strategies'

// Blockers ("Por validar"): the manual ones the user adds and the resolution of every kind.
// Rule-derived blockers are created and retired by requalify (opportunities.ts).

export type ManualBlockerInput = {
  description: string
  resolver: Blocker['resolver']
  nextStep?: string | null
}

/** Adds a manual blocker to an active lead and ensures its "Resolver bloqueos" task. */
export function addManualBlocker(
  db: DB,
  opportunityId: number,
  input: ManualBlockerInput,
  opts: AuthorOpts = {},
  now = new Date(),
): Blocker {
  const description = input.description.trim()
  if (description === '') throw new Error('Describe el bloqueo')
  return atomically(db, () => {
    const opp = loadOpportunity(db, opportunityId)
    if (opp.status !== 'active') throw new Error('Solo se agregan bloqueos a oportunidades activas')
    const blocker = db.insert(blockers).values({
      opportunityId,
      description,
      kind: 'manual',
      resolver: input.resolver,
      nextStep: input.nextStep?.trim() || null,
      ruleId: null,
      createdAt: now,
      updatedAt: now,
    }).returning().get()
    syncBlockerTasks(db, opportunityId, now)
    logActivity(db, {
      ...leadRefs(opp),
      type: 'blocker_added',
      author: opts.author ?? 'me',
      summary: `Bloqueo agregado: ${description}`,
      data: { blockerId: blocker.id },
    }, now)
    return blocker
  })
}

/**
 * Rule ids that resolving a rule-derived blocker approves for its lead: its own rule (or
 * 'threshold'); for missing data, also every rule of the strategy that reads that field —
 * otherwise the next rule needing it would raise the same blocker again.
 */
function approvalsFor(db: DB, blocker: Blocker & { ruleId: string }, opp: Opportunity): string[] {
  if (blocker.kind !== 'missing_data') return [blocker.ruleId]
  const field = RULE_FIELDS.find((f) => missingDataDescription(f) === blocker.description)
  const rules = field && opp.strategyId !== null ? getStrategy(db, opp.strategyId)?.rules ?? [] : []
  return [blocker.ruleId, ...rules.filter((r) => r.conditions.some((c) => c.field === field)).map((r) => r.id)]
}

/**
 * Resolves an open blocker with the user's note. A rule-derived one approves its rule(s) for the
 * lead (see approvalsFor) and requalifies it, which may move it to Calificada; a manual one only
 * updates the "Resolver bloqueos" task. On a lead that is not active, only the blocker and the
 * approvals are recorded.
 */
export function resolveBlocker(db: DB, id: number, note: string, opts: AuthorOpts = {}, now = new Date()): Blocker {
  const author = opts.author ?? 'me'
  return atomically(db, () => {
    const blocker = db.select().from(blockers).where(eq(blockers.id, id)).get()
    if (!blocker) throw new Error(`El bloqueo ${id} no existe`)
    if (blocker.resolvedAt !== null) throw new Error('El bloqueo ya está resuelto')
    const opp = loadOpportunity(db, blocker.opportunityId)
    const resolutionNote = note.trim() || null
    const resolved = db.update(blockers).set({ resolvedAt: now, resolutionNote, updatedAt: now })
      .where(eq(blockers.id, id)).returning().get()

    const { ruleId } = blocker
    const approved = ruleId !== null
      ? [...new Set(approvalsFor(db, { ...blocker, ruleId }, opp))].filter((r) => !opp.approvedRuleIds.includes(r))
      : []
    if (approved.length > 0) {
      db.update(opportunities).set({ approvedRuleIds: [...opp.approvedRuleIds, ...approved], updatedAt: now })
        .where(eq(opportunities.id, opp.id)).run()
    }
    logActivity(db, {
      ...leadRefs(opp),
      type: 'blocker_resolved',
      author,
      summary: `Bloqueo resuelto: ${blocker.description}${resolutionNote ? ` — ${resolutionNote}` : ''}`,
      data: { blockerId: id, kind: blocker.kind, ruleId, approvedRuleIds: approved },
    }, now)

    if (opp.status === 'active') {
      if (ruleId !== null) requalify(db, opp.id, { author }, now)
      else syncBlockerTasks(db, opp.id, now)
    }
    return resolved
  })
}
