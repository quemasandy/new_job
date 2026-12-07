import { OPPORTUNITY_KINDS, PRIORITIES, type OpportunityKind, type Priority } from '@/domain/pipeline'

export type PipelineParams = {
  archived: boolean
  strategyId: number | undefined
  priority: Priority | undefined
  onlyNeedsValidation: boolean
  kind: OpportunityKind | undefined
}

type Raw = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

/** Reads the pipeline URL filters; anything invalid is ignored. */
export function parsePipelineParams(raw: Raw): PipelineParams {
  const strategy = one(raw.estrategia)
  const priority = one(raw.prioridad)
  const kind = one(raw.tipo)
  return {
    archived: one(raw.archivo) === '1',
    strategyId: strategy && /^[1-9]\d*$/.test(strategy) ? Number(strategy) : undefined,
    priority: PRIORITIES.find((p) => p === priority),
    onlyNeedsValidation: one(raw.porValidar) === '1',
    kind: OPPORTUNITY_KINDS.find((k) => k === kind),
  }
}
