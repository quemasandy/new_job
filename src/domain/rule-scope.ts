import type { Stage } from './pipeline'

/**
 * What the strategy rules may do to a lead, by stage:
 * - full: Descubierta and Calificada — blockers sync and a discard closes the lead;
 * - confirm: Preparación — blockers sync, a discard only raises a confirmation blocker;
 * - record: Postulada onwards — the evaluation is stored for reference and nothing else changes.
 */
export type RuleOutcomeMode = 'full' | 'confirm' | 'record'

export function ruleOutcomeMode(stage: Stage): RuleOutcomeMode {
  switch (stage) {
    case 'discovered':
    case 'qualified':
      return 'full'
    case 'preparing':
      return 'confirm'
    default:
      return 'record'
  }
}
