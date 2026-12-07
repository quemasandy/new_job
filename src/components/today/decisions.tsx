'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { reactivateAction, resolveBlockerAction } from '@/app/actions/opportunities'
import type { TodayBlocker, TodayLeadItem } from '@/db/repo/today-data'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Field, Textarea } from '../ui/field'
import { Empty, TodaySection } from './section'
import { formatDay } from '@/lib/format'

function LeadLink({ lead }: { lead: TodayLeadItem }) {
  return (
    <div className="min-w-0">
      <Link href={`/oportunidades/${lead.id}`} className="font-semibold text-ink underline-offset-2 hover:underline">
        {lead.title}
      </Link>
      <span className="text-ink-soft"> · {lead.companyName}</span>
      <Badge className="ml-2 align-middle">{lead.stageLabel}</Badge>
    </div>
  )
}

function BlockerRow({ blocker }: { blocker: TodayBlocker }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const fieldId = `resolve-${blocker.id}`

  function resolve() {
    setError(null)
    start(async () => {
      const r = await resolveBlockerAction(blocker.id, note)
      if (!r.ok) setError(r.error)
    })
  }

  return (
    <li className="py-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-sm">
          <p>{blocker.description}</p>
          {blocker.nextStep ? <p className="text-ink-faint">Siguiente paso: {blocker.nextStep}</p> : null}
        </div>
        {!open ? <Button size="sm" onClick={() => setOpen(true)}>Resolver</Button> : null}
      </div>
      {open ? (
        <div className="mt-2 flex flex-col gap-2">
          <Field htmlFor={fieldId} label="Nota de resolución" hint="Qué decidiste o qué cambió. Queda en el historial." error={error ?? undefined}>
            <Textarea id={fieldId} value={note} onChange={(e) => setNote(e.target.value)} rows={2} aria-invalid={error ? true : undefined} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button size="sm" variant="primary" onClick={resolve} disabled={pending}>
              {pending ? 'Resolviendo…' : 'Resolver bloqueo'}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  )
}

function ReactivateRow({ lead }: { lead: TodayLeadItem }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <div className="min-w-0 text-sm">
        <LeadLink lead={lead} />
        {lead.reactivateAt ? <p className="text-ink-faint">Para reactivar desde el {formatDay(lead.reactivateAt)}</p> : null}
        {error ? <p role="alert" className="text-danger">{error}</p> : null}
      </div>
      <Button
        size="sm"
        disabled={pending}
        onClick={() => start(async () => {
          setError(null)
          const r = await reactivateAction(lead.id)
          if (!r.ok) setError(r.error)
        })}
      >
        {pending ? 'Reactivando…' : 'Reactivar'}
      </Button>
    </li>
  )
}

export function DecisionsSection({ blocked, reactivate }: { blocked: TodayLeadItem[]; reactivate: TodayLeadItem[] }) {
  return (
    <TodaySection id="decisiones" title="Necesita tu decisión" count={blocked.length + reactivate.length} tone="warn">
      {blocked.length === 0 && reactivate.length === 0 ? (
        <Empty>Nada espera tu decisión. Cuando una oportunidad quede bloqueada por ti, aparece aquí.</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {blocked.length > 0 ? (
            <ul className="flex flex-col divide-y divide-line">
              {blocked.map((lead) => (
                <li key={lead.id} className="py-3 first:pt-0 last:pb-0">
                  <LeadLink lead={lead} />
                  <ul className="mt-1 divide-y divide-line/60 border-l-2 border-warn pl-3">
                    {lead.blockers.map((b) => <BlockerRow key={b.id} blocker={b} />)}
                  </ul>
                </li>
              ))}
            </ul>
          ) : null}
          {reactivate.length > 0 ? (
            <div>
              <h3 className="mb-1 text-sm font-semibold text-ink-soft">Reactivaciones vencidas</h3>
              <ul className="divide-y divide-line">
                {reactivate.map((lead) => <ReactivateRow key={lead.id} lead={lead} />)}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </TodaySection>
  )
}
