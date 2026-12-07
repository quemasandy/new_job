import { differenceInCalendarDays } from 'date-fns'
import { eq } from 'drizzle-orm'
import { toUsdMonth } from '../../domain/money'
import {
  DEFAULT_THRESHOLD, DEFAULT_WEIGHTS, computeScore, qualify, type Qualification,
} from '../../domain/qualification'
import { evaluateRules, type LeadFacts, type RuleResult } from '../../domain/rules'
import type { DB } from '../client'
import { companies } from '../schema'
import type { Company, CompanyList, Opportunity, Settings } from '../schema'
import { acceptedCompanyList } from './opportunity-views'
import { getStrategy } from './strategies'

/** Pseudo rule id of the strategy's score threshold (approvable like a rule). */
export const THRESHOLD = 'threshold'

/** Rule facts of a lead. `list` counts only when accepted; missing data stays null. */
export function buildLeadFacts(
  opp: Opportunity,
  company: Company,
  list: CompanyList | null,
  now: Date,
): LeadFacts {
  return {
    days_since_posted: opp.postedAt ? differenceInCalendarDays(now, opp.postedAt) : null,
    remote_from_country: opp.remoteFromCountry,
    contract_modes: opp.contractModes,
    salary_usd_month: opp.salaryUsdMonth,
    reputation_rating: company.reputationRating,
    reputation_reviews: company.reputationReviews,
    verified_official: opp.verified,
    company_list: list?.status === 'accepted' ? list.list : 'none',
    company_is_consultancy: company.isConsultancy,
    industry: company.industry,
    role_type: opp.roleType,
    seniority: opp.seniority,
    opportunity_kind: opp.kind,
  }
}

type SalaryFields = Pick<Opportunity, 'salaryMin' | 'salaryMax' | 'salaryCurrency' | 'salaryPeriod'>

/** USD/month of a lead's salary fields; null without currency and period, or without a rate. */
export function usdMonthOf(settings: Pick<Settings, 'fxRates' | 'hoursPerMonth'>, s: SalaryFields): number | null {
  return s.salaryCurrency && s.salaryPeriod
    ? toUsdMonth(
      { min: s.salaryMin, max: s.salaryMax, currency: s.salaryCurrency, period: s.salaryPeriod },
      settings.fxRates,
      settings.hoursPerMonth,
    )
    : null
}

export type OpportunityEvaluation = {
  result: RuleResult
  score: number | null
  qualification: Qualification
  /** The score `qualify` saw: null once the threshold is approved. */
  scoreForQualify: number | null
  threshold: number
}

/** Evaluates the strategy rules and score of a lead as it is given (nothing is read from or written to its row). */
export function evaluateOpportunity(db: DB, opp: Opportunity, now: Date): OpportunityEvaluation {
  const company = db.select().from(companies).where(eq(companies.id, opp.companyId)).get()!
  const strategy = opp.strategyId !== null ? getStrategy(db, opp.strategyId) : null
  const facts = buildLeadFacts(opp, company, acceptedCompanyList(db, opp.strategyId, opp.companyId), now)
  const result = evaluateRules(facts, strategy?.rules ?? [], opp.approvedRuleIds)
  const score = opp.subScores
    ? computeScore(opp.subScores, strategy?.weights ?? DEFAULT_WEIGHTS, result.points)
    : null
  const scoreForQualify = opp.approvedRuleIds.includes(THRESHOLD) ? null : score
  const threshold = strategy?.threshold ?? DEFAULT_THRESHOLD
  return {
    result,
    score,
    qualification: { ...qualify(result, scoreForQualify, threshold), score },
    scoreForQualify,
    threshold,
  }
}
