import { and, count, eq, gte, max } from 'drizzle-orm'
import {
  CHANNEL_LABELS, SUBSTATE_LABELS, followUpTask, stageIndex, type Channel, type TaskDraft,
} from '../../domain/pipeline'
import type { DB } from '../client'
import { activities, applications, contacts, cvVersions } from '../schema'
import type { Application, Settings, Task } from '../schema'
import { leadRefs, logActivity, type AuthorOpts } from './activities'
import { linkContact, loadContact } from './contacts'
import { moveStage, setSubstate } from './opportunities'
import { atomically, insertTask, loadOpportunity, openTasksOf, setTaskStatus } from './opportunity-tasks'
import { getSettings } from './settings'

// Applications the user sent (the app never sends anything), their follow-ups, acks and responses.

const FOLLOW_UP = 'follow_up'

/** Who does follow-ups: the assignee configured for Postulada. */
const followUpAssignee = (settings: Settings) => settings.stageAssignees.applied ?? 'me'

function loadApplication(db: DB, id: number): Application {
  const application = db.select().from(applications).where(eq(applications.id, id)).get()
  if (!application) throw new Error(`La postulación ${id} no existe`)
  return application
}

export type ApplicationInput = {
  channel: Channel
  sentAt: Date
  /** Contact it went through (referral, recruiter, direct message). */
  contactId?: number
  cvVersionId?: number
  note?: string
}

/**
 * Records an application the user sent. A lead before Postulada moves there (Enviada) with its
 * first follow-up counted from sentAt; a lead already there or later only gets the record. The
 * contact, if any, is linked to the lead and its last contact date moves up to sentAt.
 */
export function recordApplication(
  db: DB,
  opportunityId: number,
  input: ApplicationInput,
  opts: AuthorOpts = {},
  now = new Date(),
): Application {
  const author = opts.author ?? 'me'
  return atomically(db, () => {
    const opp = loadOpportunity(db, opportunityId)
    if (opp.status !== 'active') throw new Error('Solo se registran postulaciones de oportunidades activas')
    const cv = input.cvVersionId !== undefined
      ? db.select().from(cvVersions).where(eq(cvVersions.id, input.cvVersionId)).get()
      : undefined
    if (input.cvVersionId !== undefined && !cv) throw new Error(`La versión de CV ${input.cvVersionId} no existe`)
    if (cv?.status === 'forbidden') throw new Error('Esa versión de CV está marcada como prohibida')
    const contact = input.contactId !== undefined ? loadContact(db, input.contactId) : null

    const application = db.insert(applications).values({
      opportunityId,
      channel: input.channel,
      contactId: contact?.id ?? null,
      cvVersionId: cv?.id ?? null,
      sentAt: input.sentAt,
      substate: 'sent',
      note: input.note?.trim() || null,
      createdAt: now,
      updatedAt: now,
    }).returning().get()
    logActivity(db, {
      ...leadRefs(opp),
      contactId: contact?.id ?? null,
      type: 'application_recorded',
      author,
      summary: `Postulación enviada por ${CHANNEL_LABELS[input.channel]}${cv ? ` con el CV «${cv.label}»` : ''}`,
      data: { applicationId: application.id, channel: input.channel, sentAt: input.sentAt, cvVersionId: cv?.id ?? null },
    }, now)

    if (contact) {
      linkContact(db, opp.id, contact.id, { author }, now)
      if (!contact.lastContactAt || contact.lastContactAt < input.sentAt) {
        db.update(contacts).set({ lastContactAt: input.sentAt, updatedAt: now }).where(eq(contacts.id, contact.id)).run()
      }
    }
    if (stageIndex(opp.stage) < stageIndex('applied')) {
      const settings = getSettings(db)
      const task = followUpTask(0, input.sentAt, settings.followUpCadence, followUpAssignee(settings))
      moveStage(db, opp.id, 'applied', { substate: 'sent', task, author }, now)
    }
    return application
  })
}

/**
 * Follow-ups already done: the lead's follow_up activities since its latest application was sent
 * (all of them when it has no application).
 */
function followUpsDone(db: DB, opportunityId: number): number {
  const latest = db.select({ sentAt: max(applications.sentAt) }).from(applications)
    .where(eq(applications.opportunityId, opportunityId)).get()?.sentAt ?? null
  const [{ n }] = db.select({ n: count() }).from(activities).where(and(
    eq(activities.opportunityId, opportunityId),
    eq(activities.type, FOLLOW_UP),
    latest ? gte(activities.at, latest) : undefined,
  )).all()
  return n
}

export type FollowUpOptions = AuthorOpts & {
  /** Task to open instead of the next follow-up of the cadence. */
  next?: TaskDraft
}

/**
 * Records a follow-up the user did on an active lead: its open follow-up tasks are done and the
 * next one is created from the cadence ("Hacer seguimiento #n", then "Sin respuesta: cerrar o
 * reintentar"), or `next` instead. Returns the new task.
 */
export function recordFollowUp(
  db: DB,
  opportunityId: number,
  opts: FollowUpOptions = {},
  now = new Date(),
): Task {
  return atomically(db, () => {
    const opp = loadOpportunity(db, opportunityId)
    if (opp.status !== 'active') throw new Error('Solo se hace seguimiento de oportunidades activas')
    const done = followUpsDone(db, opp.id) + 1
    logActivity(db, {
      ...leadRefs(opp),
      type: FOLLOW_UP,
      author: opts.author ?? 'me',
      summary: `Seguimiento #${done} hecho`,
      data: { number: done },
    }, now)
    setTaskStatus(db, openTasksOf(db, opp.id).filter((t) => t.kind === 'follow_up').map((t) => t.id), 'done', now)
    const settings = getSettings(db)
    return insertTask(db, opp.id, opts.next ?? followUpTask(done, now, settings.followUpCadence, followUpAssignee(settings)), now)
  })
}

export type AckInput = {
  /** generic ⇒ "Acuse genérico"; role ⇒ "Acuse con cargo" (the ack names the role). */
  type: 'generic' | 'role'
  /** What proves it (quote of the email, link…); required. */
  evidence: string
  at: Date
}

/**
 * Records the company's acknowledgement of an application, with its evidence. A lead still in
 * Postulada takes the same substate; follow-up tasks are left as they are.
 */
export function setAck(
  db: DB,
  applicationId: number,
  input: AckInput,
  opts: AuthorOpts = {},
  now = new Date(),
): Application {
  const author = opts.author ?? 'me'
  const evidence = input.evidence.trim()
  if (evidence === '') throw new Error('El acuse necesita evidencia')
  const substate = input.type === 'generic' ? 'ack_generic' : 'ack_role'
  return atomically(db, () => {
    const application = loadApplication(db, applicationId)
    const opp = loadOpportunity(db, application.opportunityId)
    const updated = db.update(applications).set({ substate, ackEvidence: evidence, ackAt: input.at, updatedAt: now })
      .where(eq(applications.id, applicationId)).returning().get()
    logActivity(db, {
      ...leadRefs(opp),
      contactId: application.contactId,
      type: 'ack_recorded',
      author,
      summary: `${SUBSTATE_LABELS[substate]} recibido`,
      evidence,
      data: { applicationId, type: input.type, at: input.at },
    }, now)
    if (opp.status === 'active' && opp.stage === 'applied' && opp.substate !== substate) {
      setSubstate(db, opp.id, substate, { evidence, author }, now)
    }
    return updated
  })
}

/** Records when the company answered an application; the stage is moved separately. */
export function markResponse(
  db: DB,
  applicationId: number,
  at: Date,
  opts: AuthorOpts = {},
  now = new Date(),
): Application {
  return atomically(db, () => {
    const application = loadApplication(db, applicationId)
    const opp = loadOpportunity(db, application.opportunityId)
    const updated = db.update(applications).set({ respondedAt: at, updatedAt: now })
      .where(eq(applications.id, applicationId)).returning().get()
    logActivity(db, {
      ...leadRefs(opp),
      contactId: application.contactId,
      type: 'response_received',
      author: opts.author ?? 'me',
      summary: 'La empresa respondió',
      data: { applicationId, at },
    }, now)
    return updated
  })
}
