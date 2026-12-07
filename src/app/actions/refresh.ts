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
