import { addDays, subDays } from 'date-fns'
import { and, asc, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import type { TaskDraft } from '../../domain/pipeline'
import type { DB } from '../client'
import { activities, opportunities, tasks } from '../schema'
import { createTestDb, createTestLead, generalStrategy, goodFacts, noSalaryFacts } from '../testing'
import * as activitiesRepo from './activities'
import { addNote } from './activities'
import * as applicationsRepo from './applications'
import { markResponse, recordApplication, recordFollowUp, setAck } from './applications'
import * as blockersRepo from './blockers'
import { addManualBlocker, resolveBlocker } from './blockers'
import * as contactsRepo from './contacts'
import { addContact, linkContact } from './contacts'
import * as offersRepo from './offers'
import { upsertOffer } from './offers'
import { closeOpportunity, moveStage, reactivateOpportunity, reevaluateStrategy, updateFacts } from './opportunities'
import { openBlockersOf, openTasksOf } from './opportunity-tasks'
import { addRule } from './strategies'
import * as tasksRepo from './tasks'
import { addTask, cancelTask, completeTask, listTasks, rescheduleTask } from './tasks'

const NOW = new Date(2026, 11, 7, 10, 0)
const LATER = addDays(NOW, 2)

const draft = (title: string, dueAt = LATER, extra: Partial<TaskDraft> = {}): TaskDraft =>
  ({ title, kind: 'other', assignee: 'me', dueAt, ...extra })
const openTitles = (db: DB, id: number) => openTasksOf(db, id).map((t) => t.title).sort()
const taskById = (db: DB, id: number) => db.select().from(tasks).where(eq(tasks.id, id)).get()!
const activitiesOf = (db: DB, type: string) =>
  db.select().from(activities).where(eq(activities.type, type)).orderBy(asc(activities.id)).all()
const onlyTask = (db: DB, id: number) => {
  const open = openTasksOf(db, id)
  expect(open).toHaveLength(1)
  return open[0]
}

describe('addTask', () => {
  it('adds an open task to an active lead and logs it under the lead and its company', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const t = addTask(db, { opportunityId: opp.id, ...draft('Llamar a Ana', LATER, { assignee: 'agent' }) }, {}, NOW)
    expect(t).toMatchObject({
      opportunityId: opp.id, title: 'Llamar a Ana', kind: 'other', assignee: 'agent', dueAt: LATER, status: 'open',
      doneAt: null, createdAt: NOW,
    })
    expect(openTitles(db, opp.id)).toEqual(['Calificar', 'Llamar a Ana'])
    expect(activitiesOf(db, 'task_added')).toEqual([expect.objectContaining({
      opportunityId: opp.id, companyId: opp.companyId, author: 'me', at: NOW, summary: 'Tarea agregada: «Llamar a Ana»',
    })])
  })

  it('adds a task without a lead', () => {
    const db = createTestDb()
    const t = addTask(db, draft('Actualizar el CV maestro', NOW), { author: 'agent' }, NOW)
    expect(t).toMatchObject({ opportunityId: null, status: 'open' })
    expect(activitiesOf(db, 'task_added')).toEqual([expect.objectContaining({ opportunityId: null, author: 'agent' })])
    expect(() => addTask(db, draft('   '), {}, NOW)).toThrow('La tarea necesita un título')
  })

  it('throws on a closed lead, writing nothing', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    closeOpportunity(db, opp.id, 'paused', {}, NOW)
    expect(() => addTask(db, { opportunityId: opp.id, ...draft('Llamar a Ana') }, {}, NOW))
      .toThrow('Solo se agregan tareas a oportunidades activas')
    expect(openTasksOf(db, opp.id)).toEqual([])
    expect(activitiesOf(db, 'task_added')).toEqual([])
  })
})

describe('completeTask', () => {
  it('completing the only open task without next throws "Define la siguiente tarea" and writes nothing', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const calificar = onlyTask(db, opp.id)
    expect(() => completeTask(db, calificar.id, {}, NOW)).toThrow('Define la siguiente tarea')
    expect(taskById(db, calificar.id)).toMatchObject({ status: 'open', doneAt: null })
    expect(activitiesOf(db, 'task_completed')).toEqual([])
  })

  it('with next, completes it and opens the next task for the same lead', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const calificar = onlyTask(db, opp.id)
    const done = completeTask(db, calificar.id, { next: draft('Pedir referido a Bea'), author: 'agent' }, NOW)
    expect(done).toMatchObject({ id: calificar.id, status: 'done', doneAt: NOW })
    expect(openTasksOf(db, opp.id)).toEqual([expect.objectContaining({
      opportunityId: opp.id, title: 'Pedir referido a Bea', dueAt: LATER, status: 'open',
    })])
    expect(activitiesOf(db, 'task_completed')).toEqual([expect.objectContaining({
      opportunityId: opp.id, author: 'agent', at: NOW,
      summary: 'Tarea completada: «Calificar» · Siguiente: «Pedir referido a Bea»',
    })])
  })

  it('without next, when another open task remains', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const calificar = onlyTask(db, opp.id)
    addTask(db, { opportunityId: opp.id, ...draft('Llamar a Ana') }, {}, NOW)
    completeTask(db, calificar.id, {}, NOW)
    expect(openTitles(db, opp.id)).toEqual(['Llamar a Ana'])
    expect(activitiesOf(db, 'task_completed').at(-1)!.summary).toBe('Tarea completada: «Calificar»')
  })

  it('a task without a lead or of a won lead needs no next; a done task cannot be completed again', () => {
    const db = createTestDb()
    const loose = addTask(db, draft('Ordenar portales'), {}, NOW)
    expect(completeTask(db, loose.id, {}, NOW).status).toBe('done')
    expect(() => completeTask(db, loose.id, {}, NOW)).toThrow('La tarea ya no está abierta')

    const opp = createTestLead(db, { stage: 'offer' }, NOW)
    const other = addTask(db, { opportunityId: opp.id, ...draft('Enviar documentos firmados') }, {}, NOW)
    moveStage(db, opp.id, 'hired', {}, NOW)
    expect(completeTask(db, other.id, {}, LATER)).toMatchObject({ status: 'done', doneAt: LATER })
  })

  it('completing a follow-up without next records it and opens the next follow-up (#1 ⇒ #2 ⇒ Sin respuesta)', () => {
    const db = createTestDb()
    const opp = createTestLead(db, { stage: 'preparing' }, NOW)
    recordApplication(db, opp.id, { channel: 'ats', sentAt: NOW }, {}, NOW)
    const first = onlyTask(db, opp.id)
    expect(first.title).toBe('Hacer seguimiento #1')

    expect(completeTask(db, first.id, {}, LATER)).toMatchObject({ status: 'done', doneAt: LATER })
    const second = onlyTask(db, opp.id)
    expect(second).toMatchObject({ title: 'Hacer seguimiento #2', kind: 'follow_up', dueAt: addDays(LATER, 7) })
    expect(activitiesOf(db, 'follow_up')).toEqual([expect.objectContaining({ opportunityId: opp.id, at: LATER })])

    const later = addDays(LATER, 7)
    completeTask(db, second.id, {}, later)
    expect(onlyTask(db, opp.id)).toMatchObject({ title: 'Sin respuesta: cerrar o reintentar', kind: 'follow_up' })
  })

  it('completing a follow-up with next still counts the follow-up and opens the given task instead', () => {
    const db = createTestDb()
    const opp = createTestLead(db, { stage: 'preparing' }, NOW)
    recordApplication(db, opp.id, { channel: 'ats', sentAt: NOW }, {}, NOW)
    completeTask(db, onlyTask(db, opp.id).id, { next: draft('Escribir a Ana por LinkedIn') }, LATER)
    expect(openTitles(db, opp.id)).toEqual(['Escribir a Ana por LinkedIn'])
    expect(activitiesOf(db, 'follow_up')).toHaveLength(1)

    // That was follow-up #1, so the next one recorded is #2: cadence [5, 7] is then exhausted.
    recordFollowUp(db, opp.id, {}, addDays(LATER, 1))
    expect(openTitles(db, opp.id)).toEqual(['Escribir a Ana por LinkedIn', 'Sin respuesta: cerrar o reintentar'])
  })
})

describe('cancelTask', () => {
  it('cancelling the only open task without next throws; with next cancels it and opens the next', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const calificar = onlyTask(db, opp.id)
    expect(() => cancelTask(db, calificar.id, {}, NOW)).toThrow('Define la siguiente tarea')
    expect(taskById(db, calificar.id).status).toBe('open')

    const cancelled = cancelTask(db, calificar.id, { next: draft('Revisar más tarde') }, NOW)
    expect(cancelled).toMatchObject({ status: 'cancelled', doneAt: null })
    expect(openTitles(db, opp.id)).toEqual(['Revisar más tarde'])
    expect(activitiesOf(db, 'task_cancelled')).toEqual([expect.objectContaining({
      opportunityId: opp.id, summary: 'Tarea cancelada: «Calificar» · Siguiente: «Revisar más tarde»',
    })])
    expect(() => cancelTask(db, calificar.id, { next: draft('Otra') }, NOW)).toThrow('La tarea ya no está abierta')
  })

  it('has no follow-up exception: cancelling the only follow-up without next throws', () => {
    const db = createTestDb()
    const opp = createTestLead(db, { stage: 'applied' }, NOW)
    const followUp = onlyTask(db, opp.id)
    expect(() => cancelTask(db, followUp.id, {}, NOW)).toThrow('Define la siguiente tarea')
    addTask(db, { opportunityId: opp.id, ...draft('Llamar a Ana') }, {}, NOW)
    cancelTask(db, followUp.id, {}, NOW)
    expect(openTitles(db, opp.id)).toEqual(['Llamar a Ana'])
    expect(activitiesOf(db, 'follow_up')).toEqual([])
  })
})

describe('rescheduleTask', () => {
  it('moves the due date of an open task and logs it; tasks no longer open are rejected', () => {
    const db = createTestDb()
    const opp = createTestLead(db, {}, NOW)
    const calificar = onlyTask(db, opp.id)
    const due = new Date(2026, 11, 12, 9, 0)
    expect(rescheduleTask(db, calificar.id, due, {}, NOW)).toMatchObject({ dueAt: due, status: 'open', updatedAt: NOW })
    expect(activitiesOf(db, 'task_rescheduled')).toEqual([expect.objectContaining({
      opportunityId: opp.id, summary: 'Tarea «Calificar» reprogramada al 12/12/2026',
    })])

    completeTask(db, calificar.id, { next: draft('Pedir referido') }, NOW)
    expect(() => rescheduleTask(db, calificar.id, LATER, {}, NOW)).toThrow('Solo se reprograman tareas abiertas')
  })
})

describe('listTasks', () => {
  it('joins the lead title, company and status; filters; sorted by due date then id', () => {
    const db = createTestDb()
    const a = createTestLead(db, { title: 'A' }, NOW)
    const b = createTestLead(db, { title: 'B', companyName: 'Orbital Pay' }, NOW)
    const early = addTask(db, { opportunityId: b.id, ...draft('Llamar a Ana', subDays(NOW, 1), { assignee: 'agent' }) }, {}, NOW)
    const loose = addTask(db, draft('Ordenar portales', NOW), {}, NOW)
    const closed = createTestLead(db, { title: 'C' }, NOW)
    closeOpportunity(db, closed.id, 'paused', {}, NOW)

    const open = listTasks(db, { status: 'open' })
    expect(open.map((t) => [t.title, t.opportunityTitle, t.companyName, t.opportunityStatus])).toEqual([
      ['Llamar a Ana', 'B', 'Orbital Pay', 'active'],
      ['Calificar', 'A', 'Nimbus Labs', 'active'],
      ['Calificar', 'B', 'Orbital Pay', 'active'],
      ['Ordenar portales', null, null, null],
    ])
    expect(open[0]).toMatchObject({ id: early.id, assignee: 'agent', dueAt: subDays(NOW, 1), status: 'open' })
    expect(open[3].id).toBe(loose.id)

    expect(listTasks(db, { assignee: 'agent' }).map((t) => t.id)).toEqual([early.id])
    expect(listTasks(db, { opportunityId: a.id }).map((t) => t.title)).toEqual(['Calificar'])
    expect(listTasks(db, { status: 'cancelled' })).toEqual([
      expect.objectContaining({ title: 'Calificar', opportunityTitle: 'C', opportunityStatus: 'closed' }),
    ])
    expect(listTasks(db)).toHaveLength(5)
  })
})

describe('invariants', () => {
  it('every active lead keeps an open task after a mixed sequence of these functions', () => {
    const db = createTestDb()
    const general = generalStrategy(db)
    const [a, b, c, d, e] = ['A', 'B', 'C', 'D', 'E'].map((title) => createTestLead(db, { title }, NOW).id)
    const company = db.select().from(opportunities).where(eq(opportunities.id, a)).get()!.companyId
    const ana = addContact(db, { companyId: company, name: 'Ana', kind: 'recruiter' }, {}, NOW)

    updateFacts(db, a, goodFacts(NOW), {}, NOW)
    updateFacts(db, b, noSalaryFacts(NOW), {}, NOW)
    resolveBlocker(db, openBlockersOf(db, b)[0].id, 'Sin salario publicado, sigo', {}, NOW)
    const manual = addManualBlocker(db, c, { description: 'Esperar a Ana', resolver: 'company' }, {}, NOW)
    completeTask(db, openTasksOf(db, c).find((t) => t.kind === 'qualify')!.id, {}, NOW)
    resolveBlocker(db, manual.id, 'Ana respondió', {}, LATER)
    recordApplication(db, a, { channel: 'referral', sentAt: NOW, contactId: ana.id }, {}, NOW)
    const app = recordApplication(db, d, { channel: 'ats', sentAt: NOW }, {}, NOW)
    setAck(db, app.id, { type: 'role', evidence: 'Correo del ATS con el cargo', at: LATER }, {}, LATER)
    recordFollowUp(db, a, {}, LATER)
    completeTask(db, openTasksOf(db, a)[0].id, {}, LATER)
    markResponse(db, app.id, LATER, {}, LATER)
    upsertOffer(db, d, { originalAmount: 5000, currency: 'USD', period: 'month' }, {}, LATER)
    cancelTask(db, openTasksOf(db, d)[0].id, { next: draft('Negociar') }, LATER)
    rescheduleTask(db, openTasksOf(db, e)[0].id, addDays(LATER, 3), {}, LATER)
    closeOpportunity(db, e, 'paused', {}, LATER)
    reactivateOpportunity(db, e, {}, LATER)
    expect(() => completeTask(db, onlyTask(db, e).id, {}, LATER)).toThrow('Define la siguiente tarea')
    linkContact(db, e, ana.id, {}, LATER)
    addNote(db, { opportunityId: e, summary: 'Reactivada tras la pausa', author: 'me' }, LATER)
    addRule(db, general.id, {
      conditions: [{ field: 'salary_usd_month', operator: 'lt', value: 10000 }], effect: 'discard', enabled: true, onMissing: 'block',
    })
    reevaluateStrategy(db, general.id, {}, LATER)
    for (const blocker of openBlockersOf(db, a).concat(openBlockersOf(db, b))) {
      resolveBlocker(db, blocker.id, 'Mantener', {}, LATER)
    }

    const active = db.select().from(opportunities).where(eq(opportunities.status, 'active')).all()
    expect(active).toHaveLength(5)
    for (const o of active) {
      const open = db.select().from(tasks).where(and(eq(tasks.opportunityId, o.id), eq(tasks.status, 'open'))).all()
      expect(open.length, o.title).toBeGreaterThan(0)
    }
  })

  it('no Task 10 module exports anything that deletes or removes', () => {
    const names = [activitiesRepo, applicationsRepo, blockersRepo, contactsRepo, offersRepo, tasksRepo]
      .flatMap((m) => Object.keys(m))
    expect(names).toEqual(expect.arrayContaining(['addTask', 'resolveBlocker', 'recordApplication', 'addContact', 'upsertOffer', 'addNote']))
    expect(names.filter((k) => /delete|remove/i.test(k))).toEqual([])
  })
})
