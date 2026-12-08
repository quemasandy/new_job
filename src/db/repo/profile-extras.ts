import { asc, eq } from 'drizzle-orm'
import type { DB } from '../client'
import { cases, cvVersions, forbiddenPhrases, skills, truthRules } from '../schema'
import type { Case, CvVersion, ForbiddenPhrase, Skill, TruthRule } from '../schema'

// Rows of the profile: CV versions, truth rules, forbidden phrases, case bank and skills.
// Removal here applies to these profile rows only (opportunities are never deleted).

function required(text: string, message: string): string {
  const t = text.trim()
  if (!t) throw new Error(message)
  return t
}

const optional = (text: string | null | undefined): string | null => text?.trim() || null
const cleanList = (items: string[]): string[] => [...new Set(items.map((s) => s.trim()).filter(Boolean))]

// ---------------------------------------------------------------- CV versions

export type CvVersionInput = {
  label: string
  fileName?: string | null
  text: string
  status?: CvVersion['status']
  notes?: string | null
}

export function addCvVersion(db: DB, input: CvVersionInput): CvVersion {
  const label = required(input.label, 'Escribe la etiqueta de la versión')
  const text = required(input.text, 'El CV no tiene texto')
  return db.insert(cvVersions).values({
    label, text, fileName: optional(input.fileName), status: input.status ?? 'allowed', notes: optional(input.notes),
  }).returning().get()
}

export function setCvVersionStatus(db: DB, id: number, status: CvVersion['status']): CvVersion {
  const row = db.update(cvVersions).set({ status }).where(eq(cvVersions.id, id)).returning().get()
  if (!row) throw new Error('La versión de CV no existe')
  return row
}

export function listCvVersions(db: DB): CvVersion[] {
  return db.select().from(cvVersions).orderBy(asc(cvVersions.label), asc(cvVersions.id)).all()
}

// ---------------------------------------------------------------- truth rules and forbidden phrases

export function addTruthRule(db: DB, statement: string): TruthRule {
  return db.insert(truthRules).values({ statement: required(statement, 'Escribe la regla') }).returning().get()
}
export function removeTruthRule(db: DB, id: number): void {
  db.delete(truthRules).where(eq(truthRules.id, id)).run()
}
export function listTruthRules(db: DB): TruthRule[] {
  return db.select().from(truthRules).orderBy(asc(truthRules.id)).all()
}

export function addForbiddenPhrase(db: DB, phrase: string): ForbiddenPhrase {
  return db.insert(forbiddenPhrases).values({ phrase: required(phrase, 'Escribe la frase') }).returning().get()
}
export function removeForbiddenPhrase(db: DB, id: number): void {
  db.delete(forbiddenPhrases).where(eq(forbiddenPhrases.id, id)).run()
}
export function listForbiddenPhrases(db: DB): ForbiddenPhrase[] {
  return db.select().from(forbiddenPhrases).orderBy(asc(forbiddenPhrases.id)).all()
}

// ---------------------------------------------------------------- case bank

export type CaseInput = {
  title: string
  context?: string
  actions?: string
  result?: string
  skills?: string[]
  evidenceUrl?: string | null
}

export function addCase(db: DB, input: CaseInput): Case {
  return db.insert(cases).values({
    title: required(input.title, 'Escribe el título del caso'),
    context: input.context?.trim() ?? '',
    actions: input.actions?.trim() ?? '',
    result: input.result?.trim() ?? '',
    skills: cleanList(input.skills ?? []),
    evidenceUrl: optional(input.evidenceUrl),
  }).returning().get()
}

/** Patches the given fields; the others keep their value. */
export function updateCase(db: DB, id: number, patch: Partial<CaseInput>): Case {
  const set: Partial<typeof cases.$inferInsert> = {}
  if (patch.title !== undefined) set.title = required(patch.title, 'Escribe el título del caso')
  if (patch.context !== undefined) set.context = patch.context.trim()
  if (patch.actions !== undefined) set.actions = patch.actions.trim()
  if (patch.result !== undefined) set.result = patch.result.trim()
  if (patch.skills !== undefined) set.skills = cleanList(patch.skills)
  if (patch.evidenceUrl !== undefined) set.evidenceUrl = optional(patch.evidenceUrl)
  const row = Object.keys(set).length > 0
    ? db.update(cases).set(set).where(eq(cases.id, id)).returning().get()
    : db.select().from(cases).where(eq(cases.id, id)).get()
  if (!row) throw new Error('El caso no existe')
  return row
}
export function removeCase(db: DB, id: number): void {
  db.delete(cases).where(eq(cases.id, id)).run()
}
export function listCases(db: DB): Case[] {
  return db.select().from(cases).orderBy(asc(cases.id)).all()
}

// ---------------------------------------------------------------- skills

export type SkillInput = { name: string; level?: Skill['level']; years?: number | null }

export function addSkill(db: DB, input: SkillInput): Skill {
  return db.insert(skills).values({
    name: required(input.name, 'Escribe la habilidad'), level: input.level ?? 'have', years: input.years ?? null,
  }).returning().get()
}

export function updateSkill(db: DB, id: number, patch: Partial<SkillInput>): Skill {
  const set: Partial<typeof skills.$inferInsert> = {}
  if (patch.name !== undefined) set.name = required(patch.name, 'Escribe la habilidad')
  if (patch.level !== undefined) set.level = patch.level
  if (patch.years !== undefined) set.years = patch.years
  const row = Object.keys(set).length > 0
    ? db.update(skills).set(set).where(eq(skills.id, id)).returning().get()
    : db.select().from(skills).where(eq(skills.id, id)).get()
  if (!row) throw new Error('La habilidad no existe')
  return row
}
export function removeSkill(db: DB, id: number): void {
  db.delete(skills).where(eq(skills.id, id)).run()
}
export function listSkills(db: DB): Skill[] {
  return db.select().from(skills).orderBy(asc(skills.name), asc(skills.id)).all()
}
