import { describe, expect, it } from 'vitest'
import { addDays, subDays } from 'date-fns'
import {
  DEFAULT_STALL_DAYS,
  daysInStage,
  isStalled,
  todayView,
  type TodayLead,
  type TodayTask,
} from './today'

const now = new Date(2026, 11, 7, 10, 0)

const lead = (id: number, o: Partial<TodayLead> = {}): TodayLead => ({
  id,
  status: 'active',
  stage: 'qualified',
  stageChangedAt: now,
  reactivateAt: null,
  myOpenBlockers: 0,
  ...o,
})
const task = (id: number, dueAt: Date, o: Partial<TodayTask> = {}): TodayTask => ({
  id,
  assignee: 'me',
  status: 'open',
  dueAt,
  ...o,
})
const ids = (xs: { id: number }[]) => xs.map((x) => x.id)

describe('DEFAULT_STALL_DAYS', () => {
  it('has the agreed thresholds', () => {
    expect(DEFAULT_STALL_DAYS).toEqual({
      discovered: 3, qualified: 3, preparing: 2, applied: 14,
      screening: 7, interviewing: 10, offer: 5,
    })
  })
})

describe('daysInStage / isStalled', () => {
  it('counts local calendar days', () => {
    expect(daysInStage(new Date(2026, 11, 6, 23, 59), now)).toBe(1)
    expect(daysInStage(new Date(2026, 11, 7, 0, 0), now)).toBe(0)
    expect(daysInStage(subDays(now, 15), now)).toBe(15)
  })
  it('is stalled only strictly above the threshold', () => {
    expect(isStalled('applied', 14, DEFAULT_STALL_DAYS)).toBe(false)
    expect(isStalled('applied', 15, DEFAULT_STALL_DAYS)).toBe(true)
  })
  it('never stalls hired', () => {
    expect(isStalled('hired', 999, DEFAULT_STALL_DAYS)).toBe(false)
  })
})

describe('todayView tasks', () => {
  const view = (tasks: TodayTask[]) => todayView([], tasks, now, DEFAULT_STALL_DAYS).myTasks

  it('yesterday 23:59 is overdue', () => {
    expect(ids(view([task(1, new Date(2026, 11, 6, 23, 59))]).overdue)).toEqual([1])
  })
  it('today 00:00 and 23:59 are today', () => {
    const v = view([task(1, new Date(2026, 11, 7, 0, 0)), task(2, new Date(2026, 11, 7, 23, 59))])
    expect(ids(v.today)).toEqual([1, 2])
    expect(v.overdue).toEqual([])
  })
  it('in 3 and 7 days is upcoming; in 8 is nowhere', () => {
    const v = view([task(1, addDays(now, 3)), task(2, addDays(now, 7)), task(3, addDays(now, 8))])
    expect(ids(v.upcoming)).toEqual([1, 2])
    expect(v.overdue.length + v.today.length).toBe(0)
  })
  it('ignores agent, done and cancelled tasks', () => {
    const v = view([
      task(1, now, { assignee: 'agent' }),
      task(2, now, { status: 'done' }),
      task(3, now, { status: 'cancelled' }),
    ])
    expect([...v.overdue, ...v.today, ...v.upcoming]).toEqual([])
  })
  it('sorts by dueAt ascending', () => {
    const v = view([task(1, new Date(2026, 11, 5)), task(2, new Date(2026, 11, 3)), task(3, new Date(2026, 11, 4))])
    expect(ids(v.overdue)).toEqual([2, 3, 1])
  })
})

describe('todayView decisions', () => {
  const view = (leads: TodayLead[]) => todayView(leads, [], now, DEFAULT_STALL_DAYS)

  it('active with my open blockers is blocked, oldest stage change first', () => {
    const v = view([
      lead(1, { myOpenBlockers: 1, stageChangedAt: now }),
      lead(2, { myOpenBlockers: 2, stageChangedAt: subDays(now, 2) }),
      lead(3, { myOpenBlockers: 0 }),
      lead(4, { status: 'closed', myOpenBlockers: 1 }),
    ])
    expect(ids(v.decisions.blocked)).toEqual([2, 1])
  })
  it('closed with reactivateAt today or past is reactivate; tomorrow is not', () => {
    const v = view([
      lead(1, { status: 'closed', reactivateAt: new Date(2026, 11, 7, 23, 0) }),
      lead(2, { status: 'closed', reactivateAt: new Date(2026, 11, 1) }),
      lead(3, { status: 'closed', reactivateAt: new Date(2026, 11, 8, 0, 0) }),
      lead(4, { status: 'closed', reactivateAt: null }),
      lead(5, { status: 'won', reactivateAt: new Date(2026, 11, 1) }),
      lead(6, { status: 'active', reactivateAt: new Date(2026, 11, 1) }),
    ])
    expect(ids(v.decisions.reactivate)).toEqual([2, 1])
  })
})

describe('todayView stalled', () => {
  const view = (leads: TodayLead[]) => todayView(leads, [], now, DEFAULT_STALL_DAYS).stalled

  it('applied 15 days ago is stalled; 13 is not', () => {
    const s = view([
      lead(1, { stage: 'applied', stageChangedAt: subDays(now, 15) }),
      lead(2, { stage: 'applied', stageChangedAt: subDays(now, 13) }),
    ])
    expect(ids(s)).toEqual([1])
  })
  it('hired is never stalled', () => {
    expect(view([lead(1, { stage: 'hired', stageChangedAt: subDays(now, 400) })])).toEqual([])
  })
  it('inactive leads are not stalled', () => {
    expect(view([lead(1, { status: 'closed', stage: 'applied', stageChangedAt: subDays(now, 40) })])).toEqual([])
  })
  it('a blocked lead appears only under blocked', () => {
    const l = lead(1, { stage: 'applied', stageChangedAt: subDays(now, 40), myOpenBlockers: 1 })
    const v = todayView([l], [], now, DEFAULT_STALL_DAYS)
    expect(ids(v.decisions.blocked)).toEqual([1])
    expect(v.stalled).toEqual([])
  })
  it('sorts oldest first', () => {
    const s = view([
      lead(1, { stage: 'applied', stageChangedAt: subDays(now, 20) }),
      lead(2, { stage: 'applied', stageChangedAt: subDays(now, 30) }),
    ])
    expect(ids(s)).toEqual([2, 1])
  })
})

describe('todayView purity', () => {
  it('does not mutate inputs and returns the same objects', () => {
    type L = TodayLead & { name: string }
    const l: L = { ...lead(1, { myOpenBlockers: 1 }), name: 'x' }
    const leads = [l, { ...lead(2, { myOpenBlockers: 1, stageChangedAt: subDays(now, 3) }), name: 'y' }]
    const tasks = [task(2, addDays(now, 2)), task(1, addDays(now, 1))]
    const snap = JSON.stringify([leads, tasks])
    const v = todayView(leads, tasks, now, DEFAULT_STALL_DAYS)
    expect(JSON.stringify([leads, tasks])).toBe(snap)
    expect(v.decisions.blocked.find((x) => x.id === 1)).toBe(l)
    expect(v.decisions.blocked[0].name).toBe('y')
    expect(v.myTasks.upcoming[0]).toBe(tasks[1])
  })
})
