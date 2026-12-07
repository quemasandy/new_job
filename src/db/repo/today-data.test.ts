import { addDays, subDays } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { createTestDb, createTestLead } from '../testing'
import { addManualBlocker } from './blockers'
import { closeOpportunity, moveStage } from './opportunities'
import { loadTodayData } from './today-data'
import { addTask, completeTask, listTasks } from './tasks'

const NOW = new Date(2026, 11, 7, 12, 0)
const ago = (days: number) => subDays(NOW, days)

describe('loadTodayData', () => {
  it('lists a new lead\'s "Calificar" task as today\'s and only open task', () => {
    const db = createTestDb()
    const lead = createTestLead(db, { companyName: 'Acme', title: 'Dev' }, NOW)
    const data = loadTodayData(db, NOW)
    expect(data.myTasks.today).toHaveLength(1)
    expect(data.myTasks.today[0]).toMatchObject({
      title: 'Calificar', kind: 'qualify', assignee: 'me', opportunityId: lead.id,
      opportunityTitle: 'Dev', companyName: 'Acme', isOnlyOpenTask: true,
    })
    expect(data.strategies.length).toBeGreaterThan(0)
    expect(data.strategies[0]).toEqual({ id: expect.any(Number), name: expect.any(String) })
  })

  it('is not the only open task when the lead has another one, and loose tasks never are', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, NOW)
    addTask(db, { title: 'Otra', kind: 'other', assignee: 'agent', dueAt: NOW, opportunityId: lead.id }, {}, NOW)
    addTask(db, { title: 'Suelta', kind: 'other', assignee: 'me', dueAt: NOW }, {}, NOW)
    const data = loadTodayData(db, NOW)
    expect(data.myTasks.today.map((t) => [t.title, t.isOnlyOpenTask])).toEqual([
      ['Calificar', false], ['Suelta', false],
    ])
    expect(data.myTasks.today[1]).toMatchObject({ opportunityId: null, opportunityTitle: null, companyName: null })
  })

  it('buckets my tasks as overdue, today and upcoming', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, ago(5))
    const t = (title: string, dueAt: Date) =>
      addTask(db, { title, kind: 'other', assignee: 'me', dueAt, opportunityId: lead.id }, {}, ago(5))
    t('vieja', ago(2)); t('próxima', addDays(NOW, 3)); t('lejana', addDays(NOW, 20))
    const data = loadTodayData(db, NOW)
    expect(data.myTasks.overdue.map((x) => x.title)).toContain('vieja')
    expect(data.myTasks.upcoming.map((x) => x.title)).toEqual(['próxima'])
  })

  it('shows blocked leads with their open blockers addressed to me', () => {
    const db = createTestDb()
    const lead = createTestLead(db, { companyName: 'Acme', title: 'Dev' }, NOW)
    addManualBlocker(db, lead.id, { description: 'Confirmar visa', resolver: 'me', nextStep: 'Escribir' }, {}, NOW)
    addManualBlocker(db, lead.id, { description: 'Revisar agente', resolver: 'agent' }, {}, NOW)
    const other = createTestLead(db, { companyName: 'Zeta', title: 'Ops' }, NOW)
    addManualBlocker(db, other.id, { description: 'Empresa responde', resolver: 'company' }, {}, NOW)

    const { decisions } = loadTodayData(db, NOW)
    expect(decisions.blocked).toHaveLength(1)
    expect(decisions.blocked[0]).toMatchObject({
      id: lead.id, title: 'Dev', companyName: 'Acme', stageLabel: 'Descubierta',
      blockers: [{ id: expect.any(Number), description: 'Confirmar visa', nextStep: 'Escribir' }],
    })
  })

  it('lists closed leads whose reactivation date has come, not future or undated ones', () => {
    const db = createTestDb()
    const due = createTestLead(db, { companyName: 'A', title: 'Due' }, ago(10))
    const future = createTestLead(db, { companyName: 'B', title: 'Future' }, ago(10))
    const undated = createTestLead(db, { companyName: 'C', title: 'Undated' }, ago(10))
    closeOpportunity(db, due.id, 'paused', { reactivateAt: ago(1) }, ago(5))
    closeOpportunity(db, future.id, 'paused', { reactivateAt: addDays(NOW, 5) }, ago(5))
    closeOpportunity(db, undated.id, 'rejected', { note: 'no' }, ago(5))

    const { decisions } = loadTodayData(db, NOW)
    expect(decisions.reactivate.map((l) => l.title)).toEqual(['Due'])
    expect(decisions.reactivate[0].blockers).toEqual([])
  })

  it('lists stalled leads with days in stage and the stage threshold', () => {
    const db = createTestDb()
    const stale = createTestLead(db, { title: 'Vieja' }, ago(9))
    createTestLead(db, { companyName: 'Otra', title: 'Fresca' }, ago(1))
    const { stalled } = loadTodayData(db, NOW)
    expect(stalled).toHaveLength(1)
    expect(stalled[0]).toMatchObject({
      id: stale.id, stage: 'discovered', stageLabel: 'Descubierta', daysInStage: 9, stallThreshold: 3,
    })
  })

  it('leaves done tasks and other stages\' tasks out', () => {
    const db = createTestDb()
    const lead = createTestLead(db, {}, NOW)
    const [task] = listTasks(db, { opportunityId: lead.id })
    completeTask(db, task.id, {
      next: { title: 'Preparar', kind: 'prepare', assignee: 'me', dueAt: addDays(NOW, 1) },
    }, NOW)
    const data = loadTodayData(db, NOW)
    expect(data.myTasks.today).toEqual([])
    expect(data.myTasks.upcoming.map((t) => t.title)).toEqual(['Preparar'])
    moveStage(db, lead.id, 'qualified', {}, NOW)
    expect(loadTodayData(db, NOW).stalled).toEqual([])
  })
})
