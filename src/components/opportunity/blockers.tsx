'use client'

import { useState } from 'react'
import { resolveBlockerAction } from '@/app/actions/opportunities'
import { addManualBlockerAction } from '@/app/actions/opportunity-detail'
import type { Blocker } from '@/db/schema'
import { BLOCKER_RESOLVER_LABELS } from '@/domain/labels'
import { formatDate } from '@/lib/format'
import { Button } from '../ui/button'
import { Field, Input, Select } from '../ui/field'
import { Empty, FormError, Section } from './section'
import { useRun } from './use-run'

function OpenBlocker({ blocker }: { blocker: Blocker }) {
  const [resolving, setResolving] = useState(false)
  const [note, setNote] = useState('')
  const { error, pending, run } = useRun()
  return (
    <li className="border-l-[3px] border-warn py-1.5 pl-3">
      <p className="font-medium">{blocker.description}</p>
      <p className="text-sm text-ink-soft">
        Resuelve: {BLOCKER_RESOLVER_LABELS[blocker.resolver]}
        {blocker.nextStep ? <> · Siguiente paso: {blocker.nextStep}</> : null}
      </p>
      {resolving ? (
        <form
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => resolveBlockerAction(blocker.id, note), () => setResolving(false))
          }}
        >
          <Field htmlFor={`resolve-${blocker.id}`} label="Nota de resolución" required className="min-w-56 flex-1">
            <Input id={`resolve-${blocker.id}`} value={note} onChange={(e) => setNote(e.target.value)} required autoComplete="off" />
          </Field>
          <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Resolviendo…' : 'Confirmar'}</Button>
          <Button onClick={() => setResolving(false)}>Cancelar</Button>
        </form>
      ) : (
        <Button size="sm" className="mt-1.5" onClick={() => setResolving(true)} aria-label={`Resolver «${blocker.description}»`}>Resolver</Button>
      )}
      <FormError error={error} />
    </li>
  )
}

function AddBlocker({ opportunityId }: { opportunityId: number }) {
  const [open, setOpen] = useState(false)
  const [description, setDescription] = useState('')
  const [resolver, setResolver] = useState<Blocker['resolver']>('me')
  const [nextStep, setNextStep] = useState('')
  const { error, pending, run } = useRun()

  if (!open) return <div><Button onClick={() => setOpen(true)}>Agregar bloqueo</Button></div>
  return (
    <form
      className="flex flex-col gap-3 rounded-md border border-line p-3"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => addManualBlockerAction(opportunityId, { description, resolver, nextStep }), () => {
          setOpen(false)
          setDescription('')
          setNextStep('')
        })
      }}
    >
      <Field htmlFor="blocker-description" label="Qué bloquea" required>
        <Input id="blocker-description" value={description} onChange={(e) => setDescription(e.target.value)} required autoComplete="off" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field htmlFor="blocker-resolver" label="Quién lo resuelve">
          <Select id="blocker-resolver" value={resolver} onChange={(e) => setResolver(e.target.value as Blocker['resolver'])}>
            {Object.entries(BLOCKER_RESOLVER_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </Field>
        <Field htmlFor="blocker-next" label="Siguiente paso">
          <Input id="blocker-next" value={nextStep} onChange={(e) => setNextStep(e.target.value)} autoComplete="off" />
        </Field>
      </div>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Agregando…' : 'Agregar bloqueo'}</Button>
        <Button onClick={() => setOpen(false)}>Cancelar</Button>
      </div>
    </form>
  )
}

export function BlockersSection({ blockers, opportunityId, active }: { blockers: Blocker[]; opportunityId: number; active: boolean }) {
  const open = blockers.filter((b) => b.resolvedAt === null)
  const resolved = blockers.filter((b) => b.resolvedAt !== null)
  return (
    <Section id="bloqueos" title="Bloqueos" count={open.length} tone="warn">
      <div className="flex flex-col gap-3">
        {open.length === 0 ? <Empty>Sin bloqueos abiertos.</Empty> : (
          <ul className="flex flex-col gap-2">{open.map((b) => <OpenBlocker key={b.id} blocker={b} />)}</ul>
        )}
        {resolved.length > 0 ? (
          <div>
            <h3 className="mb-1 text-[13px] font-medium text-ink-soft">Resueltos</h3>
            <ul className="flex flex-col gap-1.5 text-sm text-ink-faint">
              {resolved.map((b) => (
                <li key={b.id}>
                  <span className="line-through">{b.description}</span>
                  <br />
                  {b.resolutionNote ? `${b.resolutionNote} · ` : ''}{b.resolvedAt ? formatDate(b.resolvedAt) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {active ? <AddBlocker opportunityId={opportunityId} /> : null}
      </div>
    </Section>
  )
}
