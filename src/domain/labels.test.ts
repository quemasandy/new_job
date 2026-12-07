import { describe, expect, it } from 'vitest'
import type { Activity, Blocker, Contact, Offer, Opportunity } from '../db/schema'
import { TASK_KINDS } from './pipeline'
import {
  ACTIVITY_AUTHOR_LABELS, BLOCKER_RESOLVER_LABELS, CONTACT_KIND_LABELS, OFFER_DECISION_LABELS,
  SALARY_PERIOD_LABELS, SALARY_TYPE_LABELS, TASK_KIND_LABELS,
} from './labels'

const keys = (o: object) => Object.keys(o).sort()

describe('labels', () => {
  it('names every task kind', () => {
    expect(keys(TASK_KIND_LABELS)).toEqual([...TASK_KINDS].sort())
  })

  it('covers every enum value of the schema, in Spanish', () => {
    const contact: Record<NonNullable<Contact['kind']>, string> = CONTACT_KIND_LABELS
    const resolver: Record<Blocker['resolver'], string> = BLOCKER_RESOLVER_LABELS
    const author: Record<Activity['author'], string> = ACTIVITY_AUTHOR_LABELS
    const decision: Record<Offer['decision'], string> = OFFER_DECISION_LABELS
    const type: Record<NonNullable<Opportunity['salaryType']>, string> = SALARY_TYPE_LABELS
    const period: Record<Offer['period'], string> = SALARY_PERIOD_LABELS
    expect(contact.hiring_manager).toBe('Hiring manager')
    expect(resolver.company).toBe('La empresa')
    expect(author.import).toBe('Importación')
    expect(decision.negotiating).toBe('En negociación')
    expect(type.estimated).toBe('Estimado')
    expect(period.year).toBe('Año')
  })
})
