import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import {
  ASSIGNEES, CHANNELS, CLOSE_REASONS, OPPORTUNITY_KINDS, PRIORITIES, STAGES, SUBSTATES, TASK_KINDS,
} from '../domain/pipeline'
import { DEFAULT_FOLLOW_UP_CADENCE } from '../domain/pipeline'
import type { Assignee, Stage, Substate } from '../domain/pipeline'
import { DEFAULT_STALL_DAYS } from '../domain/today'
import type { StallDays } from '../domain/today'
import { EFFECTS } from '../domain/rules'
import type { Condition, RuleResult } from '../domain/rules'
import type { Qualification, SubScores, Weights } from '../domain/qualification'
import type { StrategyConfig } from '../domain/strategy-templates'

const SUBSTATE_VALUES = [
  ...SUBSTATES.applied, ...SUBSTATES.interviewing, ...SUBSTATES.hired,
] as [Substate, ...Substate[]]

const ts = (name: string) => integer(name, { mode: 'timestamp_ms' })

/** id, userId, createdAt and updatedAt shared by every table. */
const base = () => ({
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull().default('local'),
  createdAt: ts('created_at').notNull().$defaultFn(() => new Date()),
  updatedAt: ts('updated_at').notNull().$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
})

export const settings = sqliteTable('settings', {
  ...base(),
  followUpCadence: text('follow_up_cadence', { mode: 'json' }).$type<number[]>().notNull()
    .$defaultFn(() => [...DEFAULT_FOLLOW_UP_CADENCE]),
  stallDays: text('stall_days', { mode: 'json' }).$type<StallDays>().notNull()
    .$defaultFn(() => ({ ...DEFAULT_STALL_DAYS })),
  fxRates: text('fx_rates', { mode: 'json' }).$type<Record<string, number>>().notNull().$defaultFn(() => ({})),
  hoursPerMonth: integer('hours_per_month').notNull().default(160),
  weeklyApplicationsGoal: integer('weekly_applications_goal').notNull().default(10),
  baselineInterviewsPerWeek: integer('baseline_interviews_per_week'),
  baselineAppliedToScreening: integer('baseline_applied_to_screening'),
  backupDir: text('backup_dir'),
  backupKeep: integer('backup_keep').notNull().default(30),
  lastBackupAt: ts('last_backup_at'),
  stageAssignees: text('stage_assignees', { mode: 'json' }).$type<Partial<Record<Stage, Assignee>>>().notNull()
    .$defaultFn(() => ({})),
})

export const profile = sqliteTable('profile', {
  ...base(),
  fullName: text('full_name').notNull().default(''),
  location: text('location').notNull().default('Quito, Ecuador'),
  country: text('country').notNull().default('Ecuador'),
  englishLevel: text('english_level').notNull().default('B2'),
  targetSalaryUsdMonth: integer('target_salary_usd_month').notNull().default(3000),
  floorSalaryUsdMonth: integer('floor_salary_usd_month').notNull().default(2500),
  contractModes: text('contract_modes', { mode: 'json' }).$type<string[]>().notNull()
    .$defaultFn(() => ['direct', 'contractor', 'eor']),
  masterCv: text('master_cv').notNull().default(''),
  roleTypes: text('role_types', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
})

export const cvVersions = sqliteTable('cv_versions', {
  ...base(),
  label: text('label').notNull(),
  fileName: text('file_name'),
  text: text('text').notNull().default(''),
  status: text('status', { enum: ['allowed', 'forbidden'] }).notNull().default('allowed'),
  notes: text('notes'),
})

export const truthRules = sqliteTable('truth_rules', {
  ...base(),
  statement: text('statement').notNull(),
})

export const forbiddenPhrases = sqliteTable('forbidden_phrases', {
  ...base(),
  phrase: text('phrase').notNull(),
})

export const cases = sqliteTable('cases', {
  ...base(),
  title: text('title').notNull(),
  context: text('context').notNull().default(''),
  actions: text('actions').notNull().default(''),
  result: text('result').notNull().default(''),
  skills: text('skills', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  evidenceUrl: text('evidence_url'),
})

export const skills = sqliteTable('skills', {
  ...base(),
  name: text('name').notNull(),
  level: text('level', { enum: ['have', 'learning'] }).notNull().default('have'),
  years: integer('years'),
})

export const strategies = sqliteTable('strategies', {
  ...base(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  goal: text('goal', { mode: 'json' }).$type<StrategyConfig['goal']>().notNull(),
  freeCriteria: text('free_criteria').notNull().default(''),
  sources: text('sources', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  schedule: text('schedule', { mode: 'json' }).$type<StrategyConfig['schedule']>().notNull(),
  autonomy: text('autonomy', { mode: 'json' }).$type<StrategyConfig['autonomy']>().notNull(),
  companySuggestions: text('company_suggestions', { enum: ['suggest', 'auto'] }).notNull().default('suggest'),
  weights: text('weights', { mode: 'json' }).$type<Weights>().notNull(),
  threshold: integer('threshold').notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
})

export const strategyRules = sqliteTable('strategy_rules', {
  ...base(),
  strategyId: integer('strategy_id').notNull().references(() => strategies.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  conditions: text('conditions', { mode: 'json' }).$type<Condition[]>().notNull(),
  effect: text('effect', { enum: EFFECTS }).notNull(),
  points: integer('points'),
  note: text('note'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  onMissing: text('on_missing', { enum: ['block', 'skip'] }).notNull().default('block'),
}, (t) => [index('strategy_rules_strategy_idx').on(t.strategyId, t.position)])

export const companies = sqliteTable('companies', {
  ...base(),
  name: text('name').notNull(),
  /** Lowercase, accent-free, whitespace-collapsed name; uniqueness is case-insensitive through it. */
  nameKey: text('name_key').notNull(),
  website: text('website'),
  careersUrl: text('careers_url'),
  ats: text('ats'),
  boardToken: text('board_token'),
  industry: text('industry'),
  size: text('size'),
  isConsultancy: integer('is_consultancy', { mode: 'boolean' }).notNull().default(false),
  reputationRating: integer('reputation_rating'),
  reputationReviews: integer('reputation_reviews'),
  reputationSourceUrl: text('reputation_source_url'),
  reputationOrigin: text('reputation_origin', { enum: ['search', 'manual'] }),
  notes: text('notes'),
  source: text('source', { enum: ['manual', 'import', 'agent'] }).notNull().default('manual'),
}, (t) => [uniqueIndex('companies_user_name_key_uq').on(t.userId, t.nameKey)])

export const companyLists = sqliteTable('company_lists', {
  ...base(),
  strategyId: integer('strategy_id').notNull().references(() => strategies.id, { onDelete: 'cascade' }),
  companyId: integer('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  list: text('list', { enum: ['included', 'excluded', 'exception', 'plan_b'] }).notNull(),
  status: text('status', { enum: ['accepted', 'suggested'] }).notNull().default('accepted'),
}, (t) => [uniqueIndex('company_lists_strategy_company_uq').on(t.strategyId, t.companyId)])

export const opportunities = sqliteTable('opportunities', {
  ...base(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  strategyId: integer('strategy_id').references(() => strategies.id),
  title: text('title').notNull(),
  kind: text('kind', { enum: OPPORTUNITY_KINDS }).notNull().default('job'),
  url: text('url'),
  normalizedUrl: text('normalized_url'),
  key: text('key').notNull(),
  source: text('source').notNull().default('manual'),
  externalId: text('external_id'),
  description: text('description'),
  postedAt: ts('posted_at'),
  verified: integer('verified', { mode: 'boolean' }).notNull().default(false),
  verifiedUrl: text('verified_url'),
  remoteFromCountry: text('remote_from_country', { enum: ['yes', 'no'] }),
  remoteNote: text('remote_note'),
  contractModes: text('contract_modes', { mode: 'json' }).$type<string[]>(),
  salaryMin: integer('salary_min'),
  salaryMax: integer('salary_max'),
  salaryCurrency: text('salary_currency'),
  salaryPeriod: text('salary_period', { enum: ['hour', 'month', 'year'] }),
  salaryType: text('salary_type', { enum: ['published', 'estimated', 'offer'] }),
  salaryUsdMonth: integer('salary_usd_month'),
  seniority: text('seniority'),
  roleType: text('role_type'),
  requiredSkills: text('required_skills', { mode: 'json' }).$type<string[]>(),
  stage: text('stage', { enum: STAGES }).notNull().default('discovered'),
  substate: text('substate', { enum: SUBSTATE_VALUES }),
  status: text('status', { enum: ['active', 'won', 'closed'] }).notNull().default('active'),
  priority: text('priority', { enum: PRIORITIES }).notNull().default('medium'),
  planB: integer('plan_b', { mode: 'boolean' }).notNull().default(false),
  fraudFlag: integer('fraud_flag', { mode: 'boolean' }).notNull().default(false),
  readyWithoutAsking: integer('ready_without_asking', { mode: 'boolean' }).notNull().default(false),
  qualification: text('qualification', { mode: 'json' }).$type<Qualification>(),
  ruleResult: text('rule_result', { mode: 'json' }).$type<RuleResult>(),
  approvedRuleIds: text('approved_rule_ids', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  score: integer('score'),
  subScores: text('sub_scores', { mode: 'json' }).$type<SubScores>(),
  closeReason: text('close_reason', { enum: CLOSE_REASONS }),
  closeNote: text('close_note'),
  companyFeedback: text('company_feedback'),
  ourHypotheses: text('our_hypotheses'),
  doNotReapply: integer('do_not_reapply', { mode: 'boolean' }).notNull().default(false),
  reactivateAt: ts('reactivate_at'),
  stageChangedAt: ts('stage_changed_at').notNull(),
  closedAt: ts('closed_at'),
}, (t) => [
  uniqueIndex('opportunities_user_key_uq').on(t.userId, t.key),
  index('opportunities_normalized_url_idx').on(t.normalizedUrl),
])

export const blockers = sqliteTable('blockers', {
  ...base(),
  opportunityId: integer('opportunity_id').notNull().references(() => opportunities.id),
  description: text('description').notNull(),
  kind: text('kind', { enum: ['missing_data', 'validation', 'approval', 'manual'] }).notNull(),
  resolver: text('resolver', { enum: ['me', 'agent', 'company'] }).notNull().default('me'),
  nextStep: text('next_step'),
  ruleId: text('rule_id'),
  resolvedAt: ts('resolved_at'),
  resolutionNote: text('resolution_note'),
})

export const tasks = sqliteTable('tasks', {
  ...base(),
  opportunityId: integer('opportunity_id').references(() => opportunities.id),
  title: text('title').notNull(),
  kind: text('kind', { enum: TASK_KINDS }).notNull().default('other'),
  assignee: text('assignee', { enum: ASSIGNEES }).notNull().default('me'),
  dueAt: ts('due_at').notNull(),
  status: text('status', { enum: ['open', 'done', 'cancelled'] }).notNull().default('open'),
  doneAt: ts('done_at'),
})

export const contacts = sqliteTable('contacts', {
  ...base(),
  companyId: integer('company_id').notNull().references(() => companies.id),
  name: text('name').notNull(),
  role: text('role'),
  kind: text('kind', { enum: ['recruiter', 'hiring_manager', 'employee', 'referral'] }).notNull().default('recruiter'),
  sourceUrl: text('source_url'),
  email: text('email'),
  emailSourceUrl: text('email_source_url'),
  notes: text('notes'),
  lastContactAt: ts('last_contact_at'),
})

export const opportunityContacts = sqliteTable('opportunity_contacts', {
  ...base(),
  opportunityId: integer('opportunity_id').notNull().references(() => opportunities.id),
  contactId: integer('contact_id').notNull().references(() => contacts.id),
}, (t) => [uniqueIndex('opportunity_contacts_uq').on(t.opportunityId, t.contactId)])

export const applications = sqliteTable('applications', {
  ...base(),
  opportunityId: integer('opportunity_id').notNull().references(() => opportunities.id),
  channel: text('channel', { enum: CHANNELS }).notNull(),
  contactId: integer('contact_id').references(() => contacts.id),
  cvVersionId: integer('cv_version_id').references(() => cvVersions.id),
  sentAt: ts('sent_at').notNull(),
  substate: text('substate', { enum: SUBSTATE_VALUES }).notNull().default('sent'),
  ackEvidence: text('ack_evidence'),
  ackAt: ts('ack_at'),
  respondedAt: ts('responded_at'),
  note: text('note'),
})

export const activities = sqliteTable('activities', {
  ...base(),
  opportunityId: integer('opportunity_id').references(() => opportunities.id),
  companyId: integer('company_id').references(() => companies.id),
  contactId: integer('contact_id').references(() => contacts.id),
  type: text('type').notNull(),
  author: text('author', { enum: ['me', 'agent', 'system', 'inbox', 'import'] }).notNull().default('system'),
  at: ts('at').notNull().$defaultFn(() => new Date()),
  summary: text('summary').notNull(),
  evidence: text('evidence'),
  data: text('data', { mode: 'json' }).$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
})

export const offers = sqliteTable('offers', {
  ...base(),
  opportunityId: integer('opportunity_id').notNull().references(() => opportunities.id),
  salaryUsdMonth: integer('salary_usd_month'),
  originalAmount: integer('original_amount'),
  currency: text('currency').notNull().default('USD'),
  period: text('period', { enum: ['hour', 'month', 'year'] }).notNull().default('month'),
  benefits: text('benefits'),
  contractMode: text('contract_mode'),
  deadline: ts('deadline'),
  notes: text('notes'),
  decision: text('decision', { enum: ['pending', 'accepted', 'declined', 'negotiating'] }).notNull().default('pending'),
}, (t) => [uniqueIndex('offers_opportunity_uq').on(t.opportunityId)])

export const documents = sqliteTable('documents', {
  ...base(),
  opportunityId: integer('opportunity_id').notNull().references(() => opportunities.id),
  kind: text('kind', { enum: ['cv', 'cover_letter', 'answers', 'message', 'brief'] }).notNull(),
  title: text('title').notNull(),
  content: text('content').notNull().default(''),
  status: text('status', { enum: ['draft', 'approved', 'sent'] }).notNull().default('draft'),
  cvVersionId: integer('cv_version_id').references(() => cvVersions.id),
})

export type Settings = typeof settings.$inferSelect
export type Profile = typeof profile.$inferSelect
export type CvVersion = typeof cvVersions.$inferSelect
export type TruthRule = typeof truthRules.$inferSelect
export type ForbiddenPhrase = typeof forbiddenPhrases.$inferSelect
export type Case = typeof cases.$inferSelect
export type Skill = typeof skills.$inferSelect
export type Strategy = typeof strategies.$inferSelect
export type StrategyRuleRow = typeof strategyRules.$inferSelect
export type Company = typeof companies.$inferSelect
export type NewCompany = typeof companies.$inferInsert
export type CompanyList = typeof companyLists.$inferSelect
export type Opportunity = typeof opportunities.$inferSelect
export type NewOpportunity = typeof opportunities.$inferInsert
export type Blocker = typeof blockers.$inferSelect
export type Task = typeof tasks.$inferSelect
export type Contact = typeof contacts.$inferSelect
export type OpportunityContact = typeof opportunityContacts.$inferSelect
export type Application = typeof applications.$inferSelect
export type Activity = typeof activities.$inferSelect
export type Offer = typeof offers.$inferSelect
export type Document = typeof documents.$inferSelect
