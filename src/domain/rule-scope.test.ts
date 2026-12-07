import { describe, expect, it } from 'vitest'
import { STAGES } from './pipeline'
import { ruleOutcomeMode } from './rule-scope'

describe('ruleOutcomeMode', () => {
  it('scopes rule outcomes by stage', () => {
    expect(Object.fromEntries(STAGES.map((s) => [s, ruleOutcomeMode(s)]))).toEqual({
      discovered: 'full', qualified: 'full', preparing: 'confirm',
      applied: 'record', screening: 'record', interviewing: 'record', offer: 'record', hired: 'record',
    })
  })
})
