import { describe, expect, it } from 'vitest'
import { DEFAULT_STALL_DAYS, daysInStage, todayView } from './today'
import {
  CAUSALITY_NOTE,
  GROUP_DIMENSIONS,
  GROUP_DIMENSION_LABELS,
  SITUATION_LABELS,
  bucketDaysSincePosted,
  bucketScore,
  compareGroups,
  leadJourney,
  whyStopped,
  type AppliedLead,
  type JourneyInput,
} from './insights'

const d = (day: number) => new Date(2026, 11, day)
const NOW = d(20)

const base: JourneyInput = {
  status: 'active',
  stage: 'applied',
  createdAt: d(1),
  events: [
    { at: d(3), to: 'qualified' },
    { at: d(4), to: 'applied' },
  ],
  statusEvents: [],
  openBlockers: 0,
  endedAt: null,
}

describe('leadJourney', () => {
  it('counts days per stage and flags stalled', () => {
    const r = leadJourney(base, NOW, DEFAULT_STALL_DAYS)
    expect(r.daysByStage).toEqual({ discovered: 2, qualified: 1, applied: 16 })
    expect(r.daysInCurrentStage).toBe(16)
    expect(r.situation).toBe('stalled')
  })

  it('blocked beats stalled', () => {
    expect(leadJourney({ ...base, openBlockers: 1 }, NOW, DEFAULT_STALL_DAYS).situation).toBe('blocked')
  })

  it('advancing when within threshold', () => {
    expect(leadJourney(base, d(10), DEFAULT_STALL_DAYS).situation).toBe('advancing')
  })

  it('sums re-entries to a stage', () => {
    const r = leadJourney(
      {
        ...base,
        createdAt: d(1),
        events: [
          { at: d(1), to: 'applied' },
          { at: d(5), to: 'discovered' },
          { at: d(8), to: 'applied' },
        ],
      },
      d(10),
      DEFAULT_STALL_DAYS,
    )
    expect(r.daysByStage).toEqual({ applied: 4 + 2, discovered: 3 })
    expect(r.daysInCurrentStage).toBe(2)
  })

  it('omits the zero-length initial span', () => {
    const r = leadJourney(
      { ...base, events: [{ at: d(1), to: 'qualified' }] },
      d(3),
      DEFAULT_STALL_DAYS,
    )
    expect(r.daysByStage).toEqual({ qualified: 2 })
  })

  it('does not trust event order and does not mutate input', () => {
    const events = [
      { at: d(4), to: 'applied' as const },
      { at: d(3), to: 'qualified' as const },
    ]
    const r = leadJourney({ ...base, events }, NOW, DEFAULT_STALL_DAYS)
    expect(r.daysByStage).toEqual({ discovered: 2, qualified: 1, applied: 16 })
    expect(events[0].to).toBe('applied')
  })

  it('with no events uses the current stage since creation, even at 0 days', () => {
    const r = leadJourney({ ...base, events: [], stage: 'qualified' }, d(1), DEFAULT_STALL_DAYS)
    expect(r.daysByStage).toEqual({ qualified: 0 })
    expect(r.daysInCurrentStage).toBe(0)
  })

  it('closed lead clock stops at endedAt', () => {
    const r = leadJourney(
      { ...base, status: 'closed', endedAt: d(10), openBlockers: 2 },
      NOW,
      DEFAULT_STALL_DAYS,
    )
    expect(r.daysByStage.applied).toBe(6)
    expect(r.daysInCurrentStage).toBe(6)
    expect(r.situation).toBe('closed')
  })

  it('won lead is won', () => {
    const r = leadJourney(
      { ...base, status: 'won', stage: 'hired', events: [...base.events, { at: d(12), to: 'hired' }], endedAt: d(12) },
      NOW,
      DEFAULT_STALL_DAYS,
    )
    expect(r.situation).toBe('won')
  })

  describe('closed periods count in no stage', () => {
    // Qualified 40 days ago, closed 38 days ago, reactivated today.
    const NOW_R = new Date(2026, 11, 20, 12, 0)
    const ago = (n: number) => new Date(2026, 11, 20 - n, 12, 0)
    const reactivated: JourneyInput = {
      status: 'active',
      stage: 'qualified',
      createdAt: ago(40),
      events: [{ at: ago(40), to: 'qualified' }],
      statusEvents: [{ at: ago(38), type: 'closed' }, { at: NOW_R, type: 'reactivated' }],
      openBlockers: 0,
      endedAt: null,
    }

    it('a lead reactivated today has 0 days in Calificada and is not stalled — Hoy agrees', () => {
      const r = leadJourney(reactivated, NOW_R, DEFAULT_STALL_DAYS)
      expect(r.daysInCurrentStage).toBe(0)
      expect(r.situation).toBe('advancing')
      expect(r.daysByStage).toEqual({ qualified: 2 })

      // Hoy reads the same lead from its stageChangedAt, which reactivation resets.
      const hoy = todayView(
        [{ id: 1, status: 'active', stage: 'qualified', stageChangedAt: NOW_R, reactivateAt: null, myOpenBlockers: 0 }],
        [], NOW_R, DEFAULT_STALL_DAYS,
      )
      expect(hoy.stalled).toEqual([])
      expect(daysInStage(NOW_R, NOW_R)).toBe(r.daysInCurrentStage)
    })

    it('the time since reactivation adds to the stage (re-entries still sum) and can stall it', () => {
      const r = leadJourney(reactivated, ago(-5), DEFAULT_STALL_DAYS)
      expect(r.daysByStage).toEqual({ qualified: 2 + 5 })
      expect(r.daysInCurrentStage).toBe(5)
      expect(r.situation).toBe('stalled')
    })

    it('the stage clock starts at the later of the last stage change and the last reactivation', () => {
      const moved = leadJourney({
        ...reactivated,
        stage: 'preparing',
        events: [...reactivated.events, { at: ago(-2), to: 'preparing' }],
      }, ago(-3), DEFAULT_STALL_DAYS)
      expect(moved.daysByStage).toEqual({ qualified: 2 + 2, preparing: 1 })
      expect(moved.daysInCurrentStage).toBe(1)
    })

    it('a lead closed again counts nothing after its last closure', () => {
      const r = leadJourney({
        ...reactivated,
        status: 'closed',
        statusEvents: [...reactivated.statusEvents, { at: ago(-4), type: 'closed' }],
        endedAt: ago(-4),
      }, ago(-10), DEFAULT_STALL_DAYS)
      expect(r.daysByStage).toEqual({ qualified: 2 + 4 })
      expect(r.daysInCurrentStage).toBe(4)
      expect(r.situation).toBe('closed')
    })
  })

  it('has Spanish situation labels', () => {
    expect(SITUATION_LABELS).toEqual({
      advancing: 'Avanzando',
      stalled: 'Estancado',
      blocked: 'Bloqueado',
      closed: 'Cerrado',
      won: 'Contratado',
    })
  })
})

describe('buckets', () => {
  it('bucketDaysSincePosted boundaries', () => {
    expect(bucketDaysSincePosted(0)).toBe('0–3')
    expect(bucketDaysSincePosted(3)).toBe('0–3')
    expect(bucketDaysSincePosted(4)).toBe('4–7')
    expect(bucketDaysSincePosted(7)).toBe('4–7')
    expect(bucketDaysSincePosted(8)).toBe('8–14')
    expect(bucketDaysSincePosted(14)).toBe('8–14')
    expect(bucketDaysSincePosted(15)).toBe('15+')
    expect(bucketDaysSincePosted(null)).toBeNull()
  })

  it('bucketScore boundaries', () => {
    expect(bucketScore(59)).toBe('<60')
    expect(bucketScore(60)).toBe('60–74')
    expect(bucketScore(74)).toBe('60–74')
    expect(bucketScore(75)).toBe('75–89')
    expect(bucketScore(89)).toBe('75–89')
    expect(bucketScore(90)).toBe('90+')
    expect(bucketScore(null)).toBeNull()
  })

  it('dimension labels follow dimension order', () => {
    expect(GROUP_DIMENSIONS.map((k) => GROUP_DIMENSION_LABELS[k])).toEqual([
      'Canal', 'Referido', 'Versión de CV', 'Días desde publicación al postular',
      'Puntaje', 'Estrategia', 'Tipo de rol', 'Industria',
    ])
  })
})

const mk = (channel: string | null, ok: boolean): AppliedLead => ({
  reachedScreening: ok,
  dims: {
    channel, referral: null, cv_version: null, days_since_posted_at_apply: null,
    score_bucket: null, strategy: null, role_type: null, industry: null,
  },
})
const many = (channel: string | null, n: number, ok: number) =>
  Array.from({ length: n }, (_, i) => mk(channel, i < ok))

describe('compareGroups', () => {
  it('flags enough by minN and computes rates and lift', () => {
    const leads = [...many('Referido', 6, 3), ...many('Portal/ATS', 4, 2)]
    const r = compareGroups(leads, 'channel')
    expect(r.overallRate).toBe(0.5)
    expect(r.groups.map((g) => [g.value, g.enough])).toEqual([
      ['Referido', true],
      ['Portal/ATS', false],
    ])
    expect(r.groups[0]).toMatchObject({ n: 6, successes: 3, rate: 0.5, lift: 0 })
  })

  it('lift is the signed absolute difference vs overall', () => {
    const leads = [...many('A', 5, 4), ...many('B', 5, 1)]
    const r = compareGroups(leads, 'channel')
    expect(r.overallRate).toBe(0.5)
    expect(r.groups[0].value).toBe('A')
    expect(r.groups[0].lift).toBeCloseTo(0.3)
    expect(r.groups[1].lift).toBeCloseTo(-0.3)
  })

  it('empty list gives null overallRate and no NaN', () => {
    const r = compareGroups([], 'channel')
    expect(r).toEqual({ overallRate: null, groups: [] })
  })

  it('null dimension values are grouped as Sin dato', () => {
    const r = compareGroups(many(null, 5, 1), 'channel')
    expect(r.groups).toHaveLength(1)
    expect(r.groups[0].value).toBe('Sin dato')
  })

  it('sorts enough first, then rate, then n, then value', () => {
    const leads = [
      ...many('Z', 5, 5), // enough, rate 1, n 5
      ...many('B', 5, 5), // enough, rate 1, n 5 -> ties by value
      ...many('Big', 10, 2), // enough, lower rate
      ...many('Tiny', 1, 1), // not enough, rate 1
    ]
    expect(compareGroups(leads, 'channel').groups.map((g) => g.value)).toEqual([
      'B', 'Z', 'Big', 'Tiny',
    ])
  })
})

describe('whyStopped', () => {
  it('counts, sorts and truncates discard reasons to 5', () => {
    const r = whyStopped({
      discardReasons: ['b', 'a', 'b', 'c', 'd', 'e', 'f', 'a', 'b'],
      closed: [],
    })
    expect(r.topDiscardReasons).toEqual([
      { label: 'b', count: 3 },
      { label: 'a', count: 2 },
      { label: 'c', count: 1 },
      { label: 'd', count: 1 },
      { label: 'e', count: 1 },
    ])
  })

  it('counts close reasons by max stage', () => {
    const r = whyStopped({
      discardReasons: [],
      closed: [
        { reason: 'rejected', maxStage: 'screening' },
        { reason: 'rejected', maxStage: 'screening' },
        { reason: 'no_response', maxStage: 'applied' },
        { reason: 'declined', maxStage: 'screening' },
      ],
    })
    expect(r.closeReasonsByStage).toEqual({
      applied: { no_response: 1 },
      screening: { rejected: 2, declined: 1 },
    })
  })

  it('exposes the causality note', () => {
    expect(CAUSALITY_NOTE).toBe('Muestra asociaciones, no causas: compara grupos con al menos 5 casos.')
  })
})
