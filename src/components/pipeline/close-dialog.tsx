'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { closeOpportunityAction } from '@/app/actions/opportunities'
import type { PipelineCard } from '@/db/repo/opportunity-views'
import { CLOSE_REASON_LABELS, CLOSE_REASONS, type CloseReason } from '@/domain/pipeline'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { Field, Input, Select, Textarea } from '../ui/field'

export type CloseSubject = Pick<PipelineCard, 'id' | 'title' | 'companyName' | 'companyFeedback' | 'ourHypotheses' | 'doNotReapply'>

function CloseForm({ card, onDone, onCancel }: { card: CloseSubject; onDone: () => void; onCancel: () => void }) {
  const [reason, setReason] = useState<CloseReason>('discarded')
  const [note, setNote] = useState('')
  const [feedback, setFeedback] = useState(card.companyFeedback ?? '')
  const [hypotheses, setHypotheses] = useState(card.ourHypotheses ?? '')
  const [doNotReapply, setDoNotReapply] = useState(card.doNotReapply)
  const [reactivateAt, setReactivateAt] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    start(async () => {
      const r = await closeOpportunityAction(card.id, reason, {
        note, companyFeedback: feedback, ourHypotheses: hypotheses, doNotReapply, reactivateAt,
      })
      if (r.ok) onDone()
      else setError(r.error)
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">«{card.title}» · {card.companyName}. Se cancelan sus tareas abiertas; nada se borra.</p>
      <Field htmlFor="close-reason" label="Motivo" required>
        <Select id="close-reason" value={reason} onChange={(e) => setReason(e.target.value as CloseReason)}>
          {CLOSE_REASONS.map((r) => <option key={r} value={r}>{CLOSE_REASON_LABELS[r]}</option>)}
        </Select>
      </Field>
      <Field htmlFor="close-note" label="Nota">
        <Textarea id="close-note" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Field htmlFor="close-feedback" label="Lo que dijo la empresa" hint="Sus palabras, tal cual.">
        <Textarea id="close-feedback" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
      </Field>
      <Field htmlFor="close-hypotheses" label="Nuestras hipótesis" hint="Lo que creemos que pasó.">
        <Textarea id="close-hypotheses" value={hypotheses} onChange={(e) => setHypotheses(e.target.value)} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={doNotReapply} onChange={(e) => setDoNotReapply(e.target.checked)} className="size-4 accent-accent" />
        No volver a postular
      </label>
      <Field htmlFor="close-reactivate" label="Reactivar el" hint="Opcional. Ese día aparece en Hoy para decidir.">
        <Input id="close-reactivate" type="date" value={reactivateAt} onChange={(e) => setReactivateAt(e.target.value)} />
      </Field>
      {error ? <p role="alert" className="text-sm font-medium text-danger">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button type="submit" variant="danger" disabled={pending}>{pending ? 'Cerrando…' : 'Cerrar oportunidad'}</Button>
      </div>
    </form>
  )
}

export function CloseDialog({ card, onClose }: { card: CloseSubject | null; onClose: () => void }) {
  return (
    <Dialog open={card !== null} onClose={onClose} title="Cerrar oportunidad">
      {card ? <CloseForm key={card.id} card={card} onDone={onClose} onCancel={onClose} /> : null}
    </Dialog>
  )
}
