'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { updateProfile } from '@/db/repo/profile'
import {
  addCase, addCvVersion, addForbiddenPhrase, addSkill, addTruthRule, removeCase, removeForbiddenPhrase,
  removeSkill, removeTruthRule, setCvVersionStatus, updateCase, updateSkill,
} from '@/db/repo/profile-extras'
import { extractCvText } from '@/lib/cv'
import {
  basicSchema, caseSchema, masterCvSchema, modesSchema, roleTypesSchema, salarySchema, skillSchema, textLineSchema,
} from '@/lib/profile-schema'
import { failure, type ActionError } from './local-date'

const idSchema = z.number().int().positive()

/** Shape the section forms (useSave) expect. */
type Saved = { ok: true; reevaluation: null }
const SAVED: Saved = { ok: true, reevaluation: null }

function refreshProfile(): Saved {
  revalidatePath('/perfil')
  return SAVED
}

async function sectionSave<S extends z.ZodType>(
  schema: S, input: z.input<S>, apply: (data: z.output<S>) => void,
): Promise<Saved | ActionError> {
  try {
    apply(schema.parse(input))
    return refreshProfile()
  } catch (e) {
    return failure(e)
  }
}

export async function saveBasicAction(input: z.input<typeof basicSchema>) {
  return sectionSave(basicSchema, input, (d) => updateProfile(getDb(), d))
}
export async function saveSalaryAction(input: z.input<typeof salarySchema>) {
  return sectionSave(salarySchema, input, (d) => updateProfile(getDb(), d))
}
export async function saveModesAction(input: z.input<typeof modesSchema>) {
  return sectionSave(modesSchema, input, (d) => updateProfile(getDb(), d))
}
export async function saveMasterCvAction(input: z.input<typeof masterCvSchema>) {
  return sectionSave(masterCvSchema, input, (d) => updateProfile(getDb(), d))
}
export async function saveRoleTypesAction(input: z.input<typeof roleTypesSchema>) {
  return sectionSave(roleTypesSchema, input, (d) => updateProfile(getDb(), d))
}

// ---------------------------------------------------------------- CV from PDF

/** The uploaded PDF of a form: only application/pdf (or a .pdf name), at most 5 MB, read as bytes. */
async function pdfOf(formData: FormData): Promise<{ name: string; bytes: Uint8Array }> {
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) throw new Error('Elige un archivo PDF')
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('El archivo debe ser un PDF')
  }
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }
}

/** Reads the text of a PDF for the master-CV textarea; nothing is saved. */
export async function extractCvPdfAction(formData: FormData): Promise<{ ok: true; text: string } | ActionError> {
  try {
    const { bytes } = await pdfOf(formData)
    return await extractCvText(bytes)
  } catch (e) {
    return failure(e)
  }
}

/** Stores a CV version: label plus the text extracted from the uploaded PDF. */
export async function addCvVersionAction(formData: FormData): Promise<Saved | ActionError> {
  try {
    const label = z.string().parse(formData.get('label') ?? '')
    const { name, bytes } = await pdfOf(formData)
    const extracted = await extractCvText(bytes)
    if (!extracted.ok) return extracted
    addCvVersion(getDb(), { label, text: extracted.text, fileName: name })
    return refreshProfile()
  } catch (e) {
    return failure(e)
  }
}

export async function setCvStatusAction(id: number, status: 'allowed' | 'forbidden'): Promise<Saved | ActionError> {
  try {
    setCvVersionStatus(getDb(), idSchema.parse(id), z.enum(['allowed', 'forbidden']).parse(status))
    revalidatePath('/oportunidades/[id]', 'page')
    return refreshProfile()
  } catch (e) {
    return failure(e)
  }
}

// ---------------------------------------------------------------- truth rules, phrases, cases, skills

export async function addTruthRuleAction(input: z.input<typeof textLineSchema>) {
  return sectionSave(textLineSchema, input, (d) => addTruthRule(getDb(), d.value))
}
export async function removeTruthRuleAction(id: number): Promise<Saved | ActionError> {
  try {
    removeTruthRule(getDb(), idSchema.parse(id))
    return refreshProfile()
  } catch (e) {
    return failure(e)
  }
}

export async function addForbiddenPhraseAction(input: z.input<typeof textLineSchema>) {
  return sectionSave(textLineSchema, input, (d) => addForbiddenPhrase(getDb(), d.value))
}
export async function removeForbiddenPhraseAction(id: number): Promise<Saved | ActionError> {
  try {
    removeForbiddenPhrase(getDb(), idSchema.parse(id))
    return refreshProfile()
  } catch (e) {
    return failure(e)
  }
}

/** Adds the case (id null) or edits it. */
export async function saveCaseAction(id: number | null, input: z.input<typeof caseSchema>): Promise<Saved | ActionError> {
  return sectionSave(caseSchema, input, (d) => {
    if (id === null) addCase(getDb(), d)
    else updateCase(getDb(), idSchema.parse(id), d)
  })
}
export async function removeCaseAction(id: number): Promise<Saved | ActionError> {
  try {
    removeCase(getDb(), idSchema.parse(id))
    return refreshProfile()
  } catch (e) {
    return failure(e)
  }
}

/** Adds the skill (id null) or edits it. */
export async function saveSkillAction(id: number | null, input: z.input<typeof skillSchema>): Promise<Saved | ActionError> {
  return sectionSave(skillSchema, input, (d) => {
    if (id === null) addSkill(getDb(), d)
    else updateSkill(getDb(), idSchema.parse(id), d)
  })
}
export async function removeSkillAction(id: number): Promise<Saved | ActionError> {
  try {
    removeSkill(getDb(), idSchema.parse(id))
    return refreshProfile()
  } catch (e) {
    return failure(e)
  }
}
