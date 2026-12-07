'use client'

import { addDays, set } from 'date-fns'
import { CalendarClock, Check } from 'lucide-react'
import Link from 'next/link'
import { useState, useTransition, type FormEvent } from 'react'
import { completeTaskAction, rescheduleTaskAction, type TaskDraftInput } from '@/app/actions/tasks'
import type { TodayTaskItem } from '@/db/repo/today-data'
import { ASSIGNEE_LABELS, ASSIGNEES, TASK_KINDS } from '@/domain/pipeline'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { Field, Input, Select } from '../ui/field'
import { formatDue, overdueBy, toLocalInput } from '@/lib/format'
import { TASK_KIND_LABELS } from '@/domain/labels'
import { Empty, TodaySection } from './section'

export const NEXT_REQUIRED = 'Define la siguiente tarea'

export function NextTaskDialog({
  task, open, onClose, onSubmit, pending, error,
}: {
  task: Pick<TodayTaskItem, 'id' | 'title'>
  open: boolean
  onClose: () => void
  onSubmit: (next: TaskDraftInput) => void
  pending: boolean
  error: string | null
}) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<TaskDraftInput['kind']>('other')
  const [assignee, setAssignee] = useState<TaskDraftInput['assignee']>('me')
  const [dueAt, setDueAt] = useState(() => toLocalInput(set(addDays(new Date(), 1), { hours: 9, minutes: 0 })))
  const p = `next-${task.id}`

  function submit(e: FormEvent) {
    e.preventDefault()
    onSubmit({ title, kind, assignee, dueAt })
  }

  return (
    <Dialog open={open} onClose={onClose} title="Siguiente tarea">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <p className="text-sm text-ink-soft">
          «{task.title}» es la última tarea abierta de esta oportunidad. Define qué sigue para completarla.
        </p>
        <Field htmlFor={`${p}-title`} label="Título" required>
          <Input id={`${p}-title`} value={title} onChange={(e) => setTitle(e.target.value)} required autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field htmlFor={`${p}-kind`} label="Tipo">
            <Select id={`${p}-kind`} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              {TASK_KINDS.map((k) => <option key={k} value={k}>{TASK_KIND_LABELS[k]}</option>)}
            </Select>
          </Field>
          <Field htmlFor={`${p}-assignee`} label="Responsable">
            <Select id={`${p}-assignee`} value={assignee} onChange={(e) => setAssignee(e.target.value as typeof assignee)}>
              {ASSIGNEES.map((a) => <option key={a} value={a}>{ASSIGNEE_LABELS[a]}</option>)}
            </Select>
          </Field>
        </div>
        <Field htmlFor={`${p}-due`} label="Fecha" required>
          <Input id={`${p}-due`} type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required />
        </Field>
        {error && error !== NEXT_REQUIRED ? <p role="alert" className="text-sm font-medium text-danger">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? 'Guardando…' : 'Completar y crear siguiente'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function TaskRow({ task, now, tone }: { task: TodayTaskItem; now: Date; tone: 'overdue' | 'today' | 'upcoming' }) {
  const [askNext, setAskNext] = useState(false)
  const [rescheduling, setRescheduling] = useState(false)
  const [due, setDue] = useState(() => toLocalInput(task.dueAt))
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function complete(next?: TaskDraftInput) {
    setError(null)
    start(async () => {
      const r = await completeTaskAction(task.id, next)
      if (r.ok) return setAskNext(false)
      if (r.error === NEXT_REQUIRED) return setAskNext(true)
      setError(r.error)
    })
  }

  function reschedule() {
    setError(null)
    start(async () => {
      const r = await rescheduleTaskAction(task.id, due)
      if (r.ok) setRescheduling(false)
      else setError(r.error)
    })
  }

  const edge = tone === 'overdue' ? 'border-danger' : tone === 'today' ? 'border-accent' : 'border-line-strong'

  return (
    <li className={`flex flex-col gap-2 border-l-[3px] py-2 pl-3 ${edge}`}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          aria-label={`Completar «${task.title}»`}
          disabled={pending}
          onClick={() => (task.isOnlyOpenTask && task.kind !== 'follow_up' ? setAskNext(true) : complete())}
          className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded border border-line-strong bg-surface text-transparent hover:border-ok hover:bg-ok-tint hover:text-ok disabled:opacity-50"
        >
          <Check size={14} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{task.title}</p>
          <p className="text-sm text-ink-soft">
            {task.opportunityId !== null ? (
              <>
                <Link href={`/oportunidades/${task.opportunityId}`} className="underline-offset-2 hover:underline">
                  {task.opportunityTitle}
                </Link>
                <span> · {task.companyName}</span>
              </>
            ) : (
              <span>Sin oportunidad</span>
            )}
          </p>
          <p className={`text-sm ${tone === 'overdue' ? 'font-medium text-danger' : 'text-ink-faint'}`}>
            {formatDue(task.dueAt)}
            {tone === 'overdue' ? ` · ${overdueBy(task.dueAt, now)}` : ''}
          </p>
        </div>
        <Badge className="hidden sm:inline-flex">{TASK_KIND_LABELS[task.kind]}</Badge>
        <Button size="sm" variant="ghost" onClick={() => setRescheduling((v) => !v)} aria-expanded={rescheduling}>
          <CalendarClock size={14} aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Reprogramar</span>
        </Button>
      </div>
      {rescheduling ? (
        <div className="ml-9 flex flex-wrap items-end gap-2">
          <Field htmlFor={`due-${task.id}`} label="Nueva fecha">
            <Input id={`due-${task.id}`} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
          <Button size="sm" variant="primary" onClick={reschedule} disabled={pending} className="mb-1">Guardar fecha</Button>
        </div>
      ) : null}
      {error ? <p role="alert" className="ml-9 text-sm font-medium text-danger">{error}</p> : null}
      <NextTaskDialog task={task} open={askNext} onClose={() => setAskNext(false)} onSubmit={complete} pending={pending} error={error} />
    </li>
  )
}

function Bucket({ title, tasks, now, tone }: { title: string; tasks: TodayTaskItem[]; now: Date; tone: 'overdue' | 'today' | 'upcoming' }) {
  if (tasks.length === 0) return null
  return (
    <div>
      <h3 className={`mb-1 text-sm font-semibold ${tone === 'overdue' ? 'text-danger' : 'text-ink-soft'}`}>
        {title} <span className="font-normal">({tasks.length})</span>
      </h3>
      <ul className="flex flex-col divide-y divide-line/60">
        {tasks.map((t) => <TaskRow key={t.id} task={t} now={now} tone={tone} />)}
      </ul>
    </div>
  )
}

export function TasksSection({
  overdue, today, upcoming, now,
}: { overdue: TodayTaskItem[]; today: TodayTaskItem[]; upcoming: TodayTaskItem[]; now: Date }) {
  const total = overdue.length + today.length + upcoming.length
  return (
    <TodaySection id="tareas" title="Tus tareas" count={total} tone={overdue.length ? 'danger' : 'neutral'}>
      {total === 0 ? (
        <Empty>No tienes tareas para hoy ni para los próximos 7 días.</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          <Bucket title="Atrasadas" tasks={overdue} now={now} tone="overdue" />
          <Bucket title="Hoy" tasks={today} now={now} tone="today" />
          <Bucket title="Próximos 7 días" tasks={upcoming} now={now} tone="upcoming" />
        </div>
      )}
    </TodaySection>
  )
}
