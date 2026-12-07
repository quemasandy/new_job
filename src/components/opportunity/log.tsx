'use client'

import { useState } from 'react'
import { addNoteAction } from '@/app/actions/opportunity-detail'
import type { Activity } from '@/db/schema'
import { ACTIVITY_AUTHOR_LABELS } from '@/domain/labels'
import { formatDateTime } from '@/lib/format'
import { Button } from '../ui/button'
import { Field, Input, Textarea } from '../ui/field'
import { Empty, FormError, Section } from './section'
import { useRun } from './use-run'

function AddNote({ opportunityId }: { opportunityId: number }) {
  const [open, setOpen] = useState(false)
  const [summary, setSummary] = useState('')
  const [evidence, setEvidence] = useState('')
  const { error, pending, run } = useRun()
  if (!open) return <Button onClick={() => setOpen(true)}>Agregar nota</Button>
  return (
    <form
      className="flex flex-col gap-3 rounded-md border border-line p-3"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => addNoteAction(opportunityId, summary, evidence), () => { setOpen(false); setSummary(''); setEvidence('') })
      }}
    >
      <Field htmlFor="note-summary" label="Nota" required>
        <Textarea id="note-summary" rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} required />
      </Field>
      <Field htmlFor="note-evidence" label="Evidencia">
        <Input id="note-evidence" value={evidence} onChange={(e) => setEvidence(e.target.value)} autoComplete="off" />
      </Field>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar nota'}</Button>
        <Button onClick={() => setOpen(false)}>Cancelar</Button>
      </div>
    </form>
  )
}

export function LogSection({ opportunityId, activities }: { opportunityId: number; activities: Activity[] }) {
  return (
    <Section id="bitacora" title="Bitácora" count={activities.length}>
      <div className="flex flex-col gap-3">
        <div><AddNote opportunityId={opportunityId} /></div>
        {activities.length === 0 ? <Empty>La bitácora está vacía.</Empty> : (
          <ol className="flex flex-col divide-y divide-line/60">
            {activities.map((a) => (
              <li key={a.id} className="py-2 text-sm">
                <p className="text-xs text-ink-faint">{formatDateTime(a.at)} · {ACTIVITY_AUTHOR_LABELS[a.author]}</p>
                <p>{a.summary}</p>
                {a.evidence ? <p className="text-ink-soft">Evidencia: {a.evidence}</p> : null}
              </li>
            ))}
          </ol>
        )}
      </div>
    </Section>
  )
}
