import { VALUE_LABELS } from '@/domain/rules'

export type ListKey = 'included' | 'excluded' | 'exception' | 'plan_b'

/** Company list names (Incluida, Excluida, Excepción, Plan B). */
export const LIST_LABELS: Record<ListKey, string> = {
  included: VALUE_LABELS.company_list!.included,
  excluded: VALUE_LABELS.company_list!.excluded,
  exception: VALUE_LABELS.company_list!.exception,
  plan_b: VALUE_LABELS.company_list!.plan_b,
}

export const LIST_KEYS = Object.keys(LIST_LABELS) as ListKey[]
