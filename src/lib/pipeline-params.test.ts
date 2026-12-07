import { describe, expect, it } from 'vitest'
import { parsePipelineParams } from './pipeline-params'

describe('parsePipelineParams', () => {
  it('reads valid filters', () => {
    expect(parsePipelineParams({ estrategia: '3', prioridad: 'high', porValidar: '1', tipo: 'project', archivo: '1' }))
      .toEqual({ archived: true, strategyId: 3, priority: 'high', onlyNeedsValidation: true, kind: 'project' })
  })
  it('ignores invalid values', () => {
    expect(parsePipelineParams({ estrategia: 'x', prioridad: 'urgent', porValidar: '0', tipo: 'nope', archivo: 'yes' }))
      .toEqual({ archived: false, strategyId: undefined, priority: undefined, onlyNeedsValidation: false, kind: undefined })
    expect(parsePipelineParams({ estrategia: ['1', '2'], prioridad: undefined }).strategyId).toBeUndefined()
    expect(parsePipelineParams({ estrategia: '-4' }).strategyId).toBeUndefined()
  })
})
