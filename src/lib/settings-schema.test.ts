import { describe, expect, it } from 'vitest'
import {
  assigneesSchema, backupSettingsSchema, cadenceSchema, goalsSchema, moneySchema, stallSchema,
} from './settings-schema'

const msg = (s: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }, v: unknown) => {
  const r = s.safeParse(v)
  return r.success ? null : r.error!.issues[0].message
}

describe('settings schemas', () => {
  it('cadence is comma-separated days from 1 to 60, at least one', () => {
    expect(cadenceSchema.parse({ cadence: '7, 5, 5' })).toEqual({ followUpCadence: [5, 7] })
    expect(msg(cadenceSchema, { cadence: '' })).toBe('Escribe al menos un día, por ejemplo 5, 7')
    expect(msg(cadenceSchema, { cadence: '5, x' })).toBe('Los días van de 1 a 60, separados por comas')
    expect(msg(cadenceSchema, { cadence: '61' })).toBe('Los días van de 1 a 60, separados por comas')
  })

  it('stall days are integers 1 to 90 for the seven stages', () => {
    const ok = { discovered: '3', qualified: '3', preparing: '2', applied: '14', screening: '7', interviewing: '10', offer: '5' }
    expect(stallSchema.parse({ stallDays: ok }).stallDays.applied).toBe(14)
    expect(msg(stallSchema, { stallDays: { ...ok, offer: '0' } })).toBe('Los días van de 1 a 90')
    expect(msg(stallSchema, { stallDays: { ...ok, offer: '1,5' } })).toBe('Los días van de 1 a 90')
  })

  it('assignees accepts Yo/Agente for the stages but not Contratado', () => {
    expect(assigneesSchema.parse({ stageAssignees: { applied: 'agent', offer: 'me' } }).stageAssignees).toEqual({ applied: 'agent', offer: 'me' })
    expect(msg(assigneesSchema, { stageAssignees: { hired: 'me' } })).not.toBeNull()
  })

  it('money validates currency, rate and hours per month', () => {
    const r = moneySchema.parse({ fxRates: [{ currency: ' eur ', rate: '1,08' }], hoursPerMonth: '160' })
    expect(r).toEqual({ fxRates: { EUR: 1.08 }, hoursPerMonth: 160 })
    expect(msg(moneySchema, { fxRates: [{ currency: 'EURO', rate: '1' }], hoursPerMonth: 160 })).toBe('La moneda son 3 letras, por ejemplo EUR')
    expect(msg(moneySchema, { fxRates: [{ currency: 'EUR', rate: '0' }], hoursPerMonth: 160 })).toBe('El tipo de cambio debe ser mayor que 0')
    expect(msg(moneySchema, { fxRates: [{ currency: 'EUR', rate: '1' }, { currency: 'eur', rate: '2' }], hoursPerMonth: 160 })).toBe('EUR está repetida')
    expect(msg(moneySchema, { fxRates: [{ currency: 'USD', rate: '1' }], hoursPerMonth: 160 })).toBe('USD no necesita tipo de cambio')
    expect(msg(moneySchema, { fxRates: [], hoursPerMonth: 745 })).toBe('Las horas por mes van de 1 a 744')
    expect(moneySchema.parse({ fxRates: [{ currency: '', rate: '' }], hoursPerMonth: 160 }).fxRates).toEqual({})
  })

  it('goals: weekly goal, baseline interviews and a 0-100 percent', () => {
    expect(goalsSchema.parse({ weeklyApplicationsGoal: '10', baselineInterviewsPerWeek: '', baselineAppliedToScreening: '15' }))
      .toEqual({ weeklyApplicationsGoal: 10, baselineInterviewsPerWeek: null, baselineAppliedToScreening: 15 })
    expect(msg(goalsSchema, { weeklyApplicationsGoal: '0', baselineInterviewsPerWeek: '', baselineAppliedToScreening: '' })).toBe('La meta semanal va de 1 a 200')
    expect(msg(goalsSchema, { weeklyApplicationsGoal: '5', baselineInterviewsPerWeek: '-1', baselineAppliedToScreening: '' })).toBe('Las entrevistas por semana van de 0 a 100')
    expect(msg(goalsSchema, { weeklyApplicationsGoal: '5', baselineInterviewsPerWeek: '', baselineAppliedToScreening: '101' })).toBe('El porcentaje va de 0 a 100')
  })

  it('backup: absolute folder or empty, keep 1 to 365', () => {
    expect(backupSettingsSchema.parse({ backupDir: ' /tmp/r ', backupKeep: '30' })).toEqual({ backupDir: '/tmp/r', backupKeep: 30 })
    expect(backupSettingsSchema.parse({ backupDir: ' ', backupKeep: 5 }).backupDir).toBeNull()
    expect(msg(backupSettingsSchema, { backupDir: 'relativa', backupKeep: 30 })).toBe('La carpeta debe ser una ruta absoluta')
    expect(msg(backupSettingsSchema, { backupDir: '', backupKeep: 0 })).toBe('Conservar va de 1 a 365 respaldos')
  })
})
