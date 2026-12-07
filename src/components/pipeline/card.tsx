'use client'

import { useDraggable } from '@dnd-kit/core'
import { GripVertical, MoreHorizontal } from 'lucide-react'
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import type { PipelineCard } from '@/db/repo/opportunity-views'
import {
  ASSIGNEE_LABELS, PRIORITY_LABELS, STAGE_LABELS, STAGES, SUBSTATE_LABELS, type Priority,
} from '@/domain/pipeline'
import { formatDue, formatUsdMonth } from '@/lib/format'
import { Badge, type BadgeTone } from '../ui/badge'
import { Button } from '../ui/button'

const PRIORITY_TONE: Record<Priority, BadgeTone> = { exception: 'danger', high: 'warn', medium: 'info', low: 'neutral' }

const FLAGS: { key: keyof PipelineCard['flags']; label: string; tone: BadgeTone }[] = [
  { key: 'fraud', label: 'Posible fraude', tone: 'danger' },
  { key: 'verified', label: 'Verificada', tone: 'success' },
  { key: 'needsValidation', label: 'Por validar', tone: 'warn' },
  { key: 'readyToApply', label: 'Lista para postular', tone: 'success' },
  { key: 'readyWithoutAsking', label: 'Lista sin consultar', tone: 'info' },
  { key: 'planB', label: 'Plan B', tone: 'neutral' },
]

export type CardActions = {
  onMove: (card: PipelineCard, to: PipelineCard['stage']) => void
  onClose: (card: PipelineCard) => void
}

function CardView({
  card, now, handle, menuButton, menuPanel, className = '',
}: {
  card: PipelineCard
  now: Date
  handle?: ReactNode
  menuButton?: ReactNode
  menuPanel?: ReactNode
  className?: string
}) {
  const task = card.nextTask
  const overdue = task !== null && task.dueAt.getTime() < now.getTime()
  const flags = FLAGS.filter((f) => card.flags[f.key])

  return (
    <div className={`rounded-lg border border-line bg-surface p-3 shadow-sm ${className}`}>
      <div className="flex items-start gap-1.5">
        {handle}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-ink-soft">{card.companyName}</p>
          <Link
            href={`/oportunidades/${card.id}`}
            className="font-display text-[15px] leading-snug font-semibold underline-offset-2 hover:underline"
          >
            {card.title}
          </Link>
        </div>
        {menuButton}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        <Badge tone={PRIORITY_TONE[card.priority]}>{PRIORITY_LABELS[card.priority]}</Badge>
        {card.score !== null ? <span className="font-medium text-ink-soft">Puntaje {card.score}</span> : null}
        {card.salaryUsdMonth !== null ? <span className="text-ink-soft">{formatUsdMonth(card.salaryUsdMonth)}</span> : null}
      </div>
      {card.substate ? <p className="mt-1.5 text-xs text-ink-soft">{SUBSTATE_LABELS[card.substate]}</p> : null}

      {task ? (
        <p className={`mt-2 border-l-2 pl-2 text-xs ${overdue ? 'border-danger text-danger' : 'border-line-strong text-ink-soft'}`}>
          <span className="font-medium">{task.title}</span>
          <br />
          {ASSIGNEE_LABELS[task.assignee]} · {formatDue(task.dueAt)}
          {overdue ? <strong className="ml-1.5 font-semibold">Atrasada</strong> : null}
        </p>
      ) : null}

      {card.openBlockers > 0 ? (
        <p className="mt-1.5 text-xs font-medium text-warn">
          {card.openBlockers === 1 ? '1 bloqueo' : `${card.openBlockers} bloqueos`}
        </p>
      ) : null}

      {flags.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1" aria-label="Marcas">
          {flags.map((f) => <li key={f.key}><Badge tone={f.tone}>{f.label}</Badge></li>)}
        </ul>
      ) : null}
      {menuPanel}
    </div>
  )
}

/** Static copy of a card for the drag overlay (no drag registration). */
export function CardPreview({ card, now }: { card: PipelineCard; now: Date }) {
  return <CardView card={card} now={now} className="shadow-lg ring-2 ring-accent" />
}

export function LeadCard({ card, now, actions }: { card: PipelineCard; now: Date; actions: CardActions }) {
  const active = card.status === 'active'
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: card.id,
    disabled: !active,
  })
  const [menu, setMenu] = useState(false)

  return (
    <li ref={setNodeRef} className={isDragging ? 'opacity-40' : ''}>
      <CardView
        card={card}
        now={now}
        handle={active ? (
          <button
            ref={setActivatorNodeRef}
            type="button"
            aria-label={`Arrastrar «${card.title}»`}
            className="-ml-1 mt-0.5 shrink-0 cursor-grab touch-none rounded p-0.5 text-ink-faint hover:bg-sunken active:cursor-grabbing"
            {...listeners}
            {...attributes}
          >
            <GripVertical size={16} aria-hidden="true" />
          </button>
        ) : null}
        menuButton={active ? (
          <button
            type="button"
            aria-label={`Acciones de «${card.title}»`}
            aria-expanded={menu}
            onClick={() => setMenu((v) => !v)}
            className="-mr-1 shrink-0 rounded p-1 text-ink-soft hover:bg-sunken"
          >
            <MoreHorizontal size={16} aria-hidden="true" />
          </button>
        ) : null}
        menuPanel={menu && active ? (
          <div className="mt-3 border-t border-line pt-2">
            <p className="mb-1 text-xs font-medium text-ink-soft">Mover a…</p>
            <ul className="flex flex-wrap gap-1">
              {STAGES.filter((s) => s !== card.stage).map((s) => (
                <li key={s}>
                  <Button size="sm" onClick={() => { setMenu(false); actions.onMove(card, s) }}>
                    {STAGE_LABELS[s]}
                  </Button>
                </li>
              ))}
            </ul>
            <Button size="sm" variant="danger" className="mt-2" onClick={() => { setMenu(false); actions.onClose(card) }}>
              Cerrar…
            </Button>
          </div>
        ) : null}
      />
    </li>
  )
}
