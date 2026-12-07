import { Button } from '../ui/button'
import { FormError } from '../opportunity/section'

/** Save button with the section's outcome: error, or the "Guardado" notice with re-evaluation counts. */
export function SaveBar({
  pending, error, notice, label = 'Guardar',
}: { pending: boolean; error: string | null; notice: string | null; label?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <FormError error={error} />
      {notice ? <p role="status" className="rounded-md bg-ok-tint px-3 py-2 text-sm text-ok">{notice}</p> : null}
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? 'Guardando…' : label}</Button></div>
    </div>
  )
}

/** Notice for actions that are not a form submit (company lists, rules). */
export function Notice({ error, notice }: { error: string | null; notice: string | null }) {
  return (
    <>
      <FormError error={error} />
      {notice ? <p role="status" className="rounded-md bg-ok-tint px-3 py-2 text-sm text-ok">{notice}</p> : null}
    </>
  )
}
