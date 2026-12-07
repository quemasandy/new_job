'use client'

import { addDays, set } from 'date-fns'
import { Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { addTaskAction, completeTaskAction, rescheduleTaskAction, type TaskDraftInput } from '@/app/actions/tasks'
import type { Task } from '@/db/schema'
import { TASK_KIND_LABELS } from '@/domain/labels'
import { ASSIGNEE_LABELS, ASSIGNEES, TASK_KINDS } from '@/domain/pipeline'
import { formatDue, overdueBy, toLocalInput } from '@/lib/format'
import { NEXT_REQUIRED, NextTaskDialog } from '../today/tasks'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Field, Input, Select } from '../ui/field'
import { Empty, FormError, Section } from './section'
import { useRun } from './use-run'

function OpenTask({ task, now }: { task: Task; now: Date }) {
  const [askNext, setAskNext] = useState(false)
  const [rescheduling, setRescheduling] = useState(false)
  const [due, setDue] = useState(() => toLocalInput(task.dueAt))
  const { error, setError, pending, run } = useRun()
  const overdue = task.dueAt.getTime() < now.getTime()

  function complete(next?: TaskDraftInput) {
    setError(null)
    run(
      async () => {
        const r = await completeTaskAction(task.id, next)
        if (!r.ok && r.error === NEXT_REQUIRED && !next) {
          setAskNext(true)
          return { ok: true }
        }
        return r
      },
      () => setAskNext(false),
    )
  }

  return (
    <li className={`flex flex-col gap-2 border-l-[3px] py-2 pl-3 ${overdue ? 'border-danger' : 'border-accent'}`}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          aria-label={`Completar «${task.title}»`}
          disabled={pending}
          onClick={() => complete()}
          className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded border border-line-strong bg-surface text-transparent hover:border-ok hover:bg-ok-tint hover:text-ok focus-visible:text-ok disabled:opacity-50"
        >
          <Check size={14} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{task.title}</p>
          <p className="text-sm text-ink-soft">{TASK_KIND_LABELS[task.kind]} · {ASSIGNEE_LABELS[task.assignee]}</p>
          <p className={`text-sm ${overdue ? 'font-medium text-danger' : 'text-ink-faint'}`}>
            {formatDue(task.dueAt)}
            {overdue ? <> · <strong>Atrasada</strong> {overdueBy(task.dueAt, now)}</> : null}
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => setRescheduling((v) => !v)} aria-expanded={rescheduling}>Reprogramar</Button>
      </div>
      {rescheduling ? (
        <div className="ml-9 flex flex-wrap items-end gap-2">
          <Field htmlFor={`due-${task.id}`} label="Nueva fecha">
            <Input id={`due-${task.id}`} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
          <Button size="sm" variant="primary" disabled={pending} className="mb-1" onClick={() => run(() => rescheduleTaskAction(task.id, due), () => setRescheduling(false))}>
            Guardar fecha
          </Button>
        </div>
      ) : null}
      {error && error !== NEXT_REQUIRED ? <div className="ml-9"><FormError error={error} /></div> : null}
      <NextTaskDialog task={task} open={askNext} onClose={() => setAskNext(false)} onSubmit={complete} pending={pending} error={error} />
    </li>
  )
}

function AddTask({ opportunityId }: { opportunityId: number }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<TaskDraftInput['kind']>('other')
  const [assignee, setAssignee] = useState<TaskDraftInput['assignee']>('me')
  const [dueAt, setDueAt] = useState('')
  const { error, pending, run } = useRun()

  function toggle() {
    if (!open) setDueAt(toLocalInput(set(addDays(new Date(), 1), { hours: 9, minutes: 0 })))
    setOpen(!open)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    run(() => addTaskAction({ title, kind, assignee, dueAt, opportunityId }), () => {
      setOpen(false)
      setTitle('')
    })
  }

  if (!open) return <div><Button onClick={toggle}>Agregar tarea</Button></div>
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-md border border-line p-3">
      <Field htmlFor="add-task-title" label="Título" required>
        <Input id="add-task-title" value={title} onChange={(e) => setTitle(e.target.value)} required autoComplete="off" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field htmlFor="add-task-kind" label="Tipo">
          <Select id="add-task-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            {TASK_KINDS.map((k) => <option key={k} value={k}>{TASK_KIND_LABELS[k]}</option>)}
          </Select>
        </Field>
        <Field htmlFor="add-task-assignee" label="Responsable">
          <Select id="add-task-assignee" value={assignee} onChange={(e) => setAssignee(e.target.value as typeof assignee)}>
            {ASSIGNEES.map((a) => <option key={a} value={a}>{ASSIGNEE_LABELS[a]}</option>)}
          </Select>
        </Field>
        <Field htmlFor="add-task-due" label="Fecha" required>
          <Input id="add-task-due" type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required />
        </Field>
      </div>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Agregando…' : 'Agregar tarea'}</Button>
        <Button onClick={() => setOpen(false)}>Cancelar</Button>
      </div>
    </form>
  )
}

export function TasksSection({ tasks, opportunityId, active, now }: { tasks: Task[]; opportunityId: number; active: boolean; now: Date }) {
  const open = tasks.filter((t) => t.status === 'open')
  const history = tasks.filter((t) => t.status !== 'open')
  return (
    <Section id="tareas" title="Tareas" count={open.length}>
      <div className="flex flex-col gap-3">
        {open.length === 0 ? <Empty>Sin tareas abiertas.</Empty> : (
          <ul className="flex flex-col divide-y divide-line/60">{open.map((t) => <OpenTask key={t.id} task={t} now={now} />)}</ul>
        )}
        {history.length > 0 ? (
          <div>
            <h3 className="mb-1 text-[13px] font-medium text-ink-soft">Historial</h3>
            <ul className="flex flex-col gap-1 text-sm text-ink-faint">
              {history.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-x-2">
                  <span className={t.status === 'cancelled' ? 'line-through' : ''}>{t.title}</span>
                  <Badge>{t.status === 'done' ? 'Hecha' : 'Cancelada'}</Badge>
                  <span>{formatDue(t.status === 'done' && t.doneAt ? t.doneAt : t.dueAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {active ? <AddTask opportunityId={opportunityId} /> : null}
      </div>
    </Section>
  )
}
