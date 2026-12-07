import { revalidatePath } from 'next/cache'

/** Revalidates the lead page, plus Hoy and Pipeline when stage, tasks, blockers or flags can change. */
export function refreshLead(id: number, { broad = true, extra = [] as string[] } = {}): void {
  revalidatePath(`/oportunidades/${id}`)
  if (broad) {
    revalidatePath('/')
    revalidatePath('/pipeline')
  }
  for (const path of extra) revalidatePath(path)
}

/** Revalidates every page a strategy or company change can reach (rule outcomes, lists, counts). */
export function refreshStrategies(strategyId?: number): void {
  for (const path of ['/', '/pipeline', '/estrategias', '/empresas']) revalidatePath(path)
  if (strategyId !== undefined) revalidatePath(`/estrategias/${strategyId}`)
}
