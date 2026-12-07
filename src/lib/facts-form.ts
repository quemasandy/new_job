import type { FactsFormValues } from '../app/actions/facts-schema'
import type { Opportunity } from '../db/schema'
import { toDateInput } from './format'

/** The Datos form values of a stored lead (what saving them unchanged would send back). */
export function factsToFormValues(o: Opportunity): FactsFormValues {
  return {
    postedAt: o.postedAt ? toDateInput(o.postedAt) : '',
    verified: o.verified,
    verifiedUrl: o.verifiedUrl ?? '',
    remoteFromCountry: o.remoteFromCountry ?? '',
    remoteNote: o.remoteNote ?? '',
    contractModes: o.contractModes ?? [],
    salaryMin: o.salaryMin?.toString() ?? '',
    salaryMax: o.salaryMax?.toString() ?? '',
    salaryCurrency: o.salaryCurrency ?? '',
    salaryPeriod: o.salaryPeriod ?? '',
    salaryType: o.salaryType ?? '',
    seniority: o.seniority ?? '',
    roleType: o.roleType ?? '',
    requiredSkills: (o.requiredSkills ?? []).join(', '),
    kind: o.kind,
    description: o.description ?? '',
    priority: o.priority,
    fraudFlag: o.fraudFlag,
  }
}
