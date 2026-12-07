import { eq } from 'drizzle-orm'
import { RULE_FIELDS, missingDataDescription, missingFieldMarker } from '../../domain/rules'
import type { DB } from '../client'
import { blockers, opportunities } from '../schema'
import type { Blocker } from '../schema'
import { leadRefs, logActivity, type AuthorOpts } from './activities'
import { requalify } from './opportunities'
import { atomically, loadOpportunity, syncBlockerTasks } from './opportunity-tasks'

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
 * What resolving a rule-derived blocker adds to its lead's approvedRuleIds: its rule id (or
 * 'threshold'); for missing data, the field's missingFieldMarker instead. The user accepts the
 * gap: no rule is disabled, so every rule on that field applies again once the data exists.
 * (A description that maps to no field falls back to the rule id.)
 */
function approvalFor(blocker: Pick<Blocker, 'kind' | 'description'>, ruleId: string): string {
  if (blocker.kind !== 'missing_data') return ruleId
  const field = RULE_FIELDS.find((f) => missingDataDescription(f) === blocker.description)
  return field ? missingFieldMarker(field) : ruleId
}

/**
 * Resolves an open blocker with the user's note. A rule-derived one approves its rule, or accepts
 * the missing field, for the lead (see approvalFor) and requalifies it, which may move it to
 * Calificada; a manual one only updates the "Resolver bloqueos" task. On a lead that is not
 * active, only the blocker and the approval are recorded.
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
    const approval = ruleId !== null ? approvalFor(blocker, ruleId) : null
    const approved = approval !== null && !opp.approvedRuleIds.includes(approval) ? [approval] : []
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
