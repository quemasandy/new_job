'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { moveStageAction } from '@/app/actions/opportunities'
import type { PipelineCard } from '@/db/repo/opportunity-views'
import {
  ASSIGNEE_LABELS, ASSIGNEES, STAGE_LABELS, SUBSTATE_LABELS, SUBSTATES, type Assignee, type Stage, type Substate,
} from '@/domain/pipeline'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { Field, Input, Select } from '../ui/field'
import type { StageDefault } from './types'

export type MoveSubject = Pick<PipelineCard, 'id' | 'title' | 'companyName' | 'stage'>
export type MoveRequest = { card: MoveSubject; to: Stage }

function MoveForm({
  request, defaults, onDone, onCancel,
}: { request: MoveRequest; defaults: StageDefault; onDone: () => void; onCancel: () => void }) {
  const { card, to } = request
  const substates: readonly Substate[] = SUBSTATES[to as keyof typeof SUBSTATES] ?? []
  const hired = to === 'hired'
  const [substate, setSubstate] = useState<Substate | ''>(substates[0] ?? '')
  const [title, setTitle] = useState(defaults?.title ?? '')
  const [assignee, setAssignee] = useState<Assignee>(defaults?.assignee ?? 'me')
  const [dueAt, setDueAt] = useState(defaults?.dueAt ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    start(async () => {
      const task = hired || !defaults ? null : { title, kind: defaults.kind, assignee, dueAt }
      const r = await moveStageAction(card.id, to, task, substate || undefined)
      if (r.ok) onDone()
      else setError(r.error)
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">
        «{card.title}» · {card.companyName}
        <br />
        De {STAGE_LABELS[card.stage]} a <strong className="text-ink">{STAGE_LABELS[to]}</strong>
      </p>
      {substates.length > 0 ? (
        <Field htmlFor="move-substate" label="Subestado">
          <Select id="move-substate" value={substate} onChange={(e) => setSubstate(e.target.value as Substate)}>
            {substates.map((s) => <option key={s} value={s}>{SUBSTATE_LABELS[s]}</option>)}
          </Select>
        </Field>
      ) : null}
      {hired ? (
        <p className="rounded-md bg-ok-tint px-3 py-2 text-sm text-ok">Se marcará como contratado.</p>
      ) : (
        <fieldset className="flex flex-col gap-3 rounded-md border border-line p-3">
          <legend className="px-1 text-[13px] font-medium text-ink-soft">Siguiente tarea</legend>
          <Field htmlFor="move-title" label="Título" required>
            <Input id="move-title" value={title} onChange={(e) => setTitle(e.target.value)} required autoComplete="off" />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field htmlFor="move-assignee" label="Responsable">
              <Select id="move-assignee" value={assignee} onChange={(e) => setAssignee(e.target.value as Assignee)}>
                {ASSIGNEES.map((a) => <option key={a} value={a}>{ASSIGNEE_LABELS[a]}</option>)}
              </Select>
            </Field>
            <Field htmlFor="move-due" label="Fecha y hora" required>
              <Input id="move-due" type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required />
            </Field>
          </div>
        </fieldset>
      )}
      {error ? <p role="alert" className="text-sm font-medium text-danger">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Moviendo…' : `Mover a ${STAGE_LABELS[to]}`}
        </Button>
      </div>
    </form>
  )
}

export function MoveDialog({
  request, defaults, onClose,
}: { request: MoveRequest | null; defaults: StageDefault; onClose: () => void }) {
  return (
    <Dialog open={request !== null} onClose={onClose} title="Mover oportunidad">
      {request ? <MoveForm key={`${request.card.id}-${request.to}`} request={request} defaults={defaults} onDone={onClose} onCancel={onClose} /> : null}
    </Dialog>
  )
}
