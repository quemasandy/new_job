'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { reactivateAction } from '@/app/actions/opportunities'
import type { PipelineCard } from '@/db/repo/opportunity-views'
import { CLOSE_REASON_LABELS, STAGE_LABELS } from '@/domain/pipeline'
import { formatDate } from '@/lib/format'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'

function ArchiveRow({ card }: { card: PipelineCard }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <li className="rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <Link href={`/oportunidades/${card.id}`} className="font-display text-lg font-semibold underline-offset-2 hover:underline">
            {card.title}
          </Link>
          <p className="text-sm text-ink-soft">{card.companyName} · cerrada desde {STAGE_LABELS[card.stage]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {card.closeReason ? <Badge tone="neutral">{CLOSE_REASON_LABELS[card.closeReason]}</Badge> : null}
          {card.doNotReapply ? <Badge tone="danger">No volver a postular</Badge> : null}
          <Button
            size="sm"
            disabled={pending}
            onClick={() => start(async () => {
              setError(null)
              const r = await reactivateAction(card.id)
              if (!r.ok) setError(r.error)
            })}
          >
            {pending ? 'Reactivando…' : 'Reactivar'}
          </Button>
        </div>
      </div>
      <p className="mt-1 text-xs text-ink-faint">
        {card.closedAt ? `Cerrada el ${formatDate(card.closedAt)}` : null}
        {card.reactivateAt ? <span className="font-medium text-accent-strong"> · Reactivar el {formatDate(card.reactivateAt)}</span> : null}
      </p>
      {card.closeNote ? <p className="mt-2 text-sm">{card.closeNote}</p> : null}
      {card.companyFeedback || card.ourHypotheses ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="border-l-[3px] border-accent pl-3">
            <h3 className="text-[13px] font-semibold text-ink-soft">Lo que dijo la empresa</h3>
            <p className="text-sm">{card.companyFeedback ?? <span className="text-ink-faint">Sin comentarios.</span>}</p>
          </div>
          <div className="border-l-[3px] border-line-strong pl-3">
            <h3 className="text-[13px] font-semibold text-ink-soft">Nuestras hipótesis</h3>
            <p className="text-sm">{card.ourHypotheses ?? <span className="text-ink-faint">Sin hipótesis.</span>}</p>
          </div>
        </div>
      ) : null}
      {error ? <p role="alert" className="mt-2 text-sm font-medium text-danger">{error}</p> : null}
    </li>
  )
}

export function ArchiveList({ cards }: { cards: PipelineCard[] }) {
  if (cards.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-line-strong px-3 py-6 text-sm text-ink-faint">
        No hay oportunidades cerradas con estos filtros. Cuando cierres una, queda aquí con su motivo y lo que aprendiste.
      </p>
    )
  }
  return <ul className="flex flex-col gap-3">{cards.map((c) => <ArchiveRow key={c.id} card={c} />)}</ul>
}
