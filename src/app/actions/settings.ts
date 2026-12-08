'use server'

import path from 'node:path'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { backupDirFor, backupNow, restoreBackup } from '@/db/repo/backup'
import { recomputeUsdAmounts, type UsdRecompute } from '@/db/repo/opportunities'
import { getSettings, updateSettings } from '@/db/repo/settings'
import {
  assigneesSchema, backupSettingsSchema, cadenceSchema, goalsSchema, moneySchema, stallSchema,
} from '@/lib/settings-schema'
import { failure, type ActionError } from './local-date'
import { refreshStrategies } from './refresh'

type Saved = { ok: true; reevaluation: null }

/** Settings that move dates and tasks on Hoy and Pipeline. */
function refreshSettings(): Saved {
  for (const p of ['/ajustes', '/', '/pipeline']) revalidatePath(p)
  return { ok: true, reevaluation: null }
}

async function sectionSave<S extends z.ZodType>(
  schema: S, input: z.input<S>, toPatch: (data: z.output<S>) => Parameters<typeof updateSettings>[1],
): Promise<Saved | ActionError> {
  try {
    updateSettings(getDb(), toPatch(schema.parse(input)))
    return refreshSettings()
  } catch (e) {
    return failure(e)
  }
}

export async function saveCadenceAction(input: z.input<typeof cadenceSchema>) {
  return sectionSave(cadenceSchema, input, (d) => d)
}
export async function saveStallAction(input: z.input<typeof stallSchema>) {
  return sectionSave(stallSchema, input, (d) => d)
}
export async function saveAssigneesAction(input: z.input<typeof assigneesSchema>) {
  return sectionSave(assigneesSchema, input, (d) => d)
}
export async function saveGoalsAction(input: z.input<typeof goalsSchema>) {
  return sectionSave(goalsSchema, input, (d) => d)
}

/** Saves the exchange rates and hours per month; a change recomputes every USD/month amount. */
export async function saveMoneyAction(
  input: z.input<typeof moneySchema>,
): Promise<{ ok: true; recompute: UsdRecompute | null } | ActionError> {
  try {
    const data = moneySchema.parse(input)
    const db = getDb()
    const before = getSettings(db)
    updateSettings(db, data)
    const changed = data.hoursPerMonth !== before.hoursPerMonth
      || JSON.stringify(sortedEntries(data.fxRates)) !== JSON.stringify(sortedEntries(before.fxRates))
    const recompute = changed ? recomputeUsdAmounts(db) : null
    refreshSettings()
    refreshStrategies()
    return { ok: true, recompute }
  } catch (e) {
    return failure(e)
  }
}

const sortedEntries = (r: Record<string, number>) => Object.entries(r).sort(([a], [b]) => a.localeCompare(b))

export async function saveBackupSettingsAction(input: z.input<typeof backupSettingsSchema>) {
  return sectionSave(backupSettingsSchema, input, (d) => d)
}

// ---------------------------------------------------------------- backup

export async function backupNowAction(): Promise<{ ok: true; file: string } | ActionError> {
  try {
    const db = getDb()
    const file = await backupNow(db, backupDirFor(getSettings(db)))
    revalidatePath('/ajustes')
    return { ok: true, file: path.basename(file) }
  } catch (e) {
    return failure(e)
  }
}

/** Restores a backup of the configured folder; the current data is copied first. */
export async function restoreBackupAction(file: string): Promise<{ ok: true; safetyCopy: string } | ActionError> {
  try {
    const dir = backupDirFor(getSettings(getDb()))
    const { safetyCopy } = await restoreBackup(dir, z.string().parse(file))
    revalidatePath('/', 'layout')
    return { ok: true, safetyCopy: path.basename(safetyCopy) }
  } catch (e) {
    return failure(e)
  }
}
