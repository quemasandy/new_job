'use client'

import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent, type KeyboardCoordinateGetter,
} from '@dnd-kit/core'
import { useState } from 'react'
import type { PipelineCard } from '@/db/repo/opportunity-views'
import { STAGE_LABELS, STAGES, type Stage } from '@/domain/pipeline'
import { buildDndText } from './dnd-announcements'
import { CardPreview, LeadCard, type CardActions } from './card'
import { CloseDialog } from './close-dialog'
import { MoveDialog, type MoveRequest } from './move-dialog'
import type { StageDefaults } from './types'

/** Arrow keys jump a whole column (width + gap) sideways instead of 25 px. */
const COLUMN_STEP = 300
const columnJump: KeyboardCoordinateGetter = (event, { currentCoordinates }) => {
  switch (event.code) {
    case 'ArrowRight': return { ...currentCoordinates, x: currentCoordinates.x + COLUMN_STEP }
    case 'ArrowLeft': return { ...currentCoordinates, x: currentCoordinates.x - COLUMN_STEP }
    case 'ArrowDown': return { ...currentCoordinates, y: currentCoordinates.y + 25 }
    case 'ArrowUp': return { ...currentCoordinates, y: currentCoordinates.y - 25 }
    default: return undefined
  }
}

function Column({
  stage, cards, now, actions,
}: { stage: Stage; cards: PipelineCard[]; now: Date; actions: CardActions }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage })
  const headingId = `col-${stage}`
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={`flex w-[82vw] max-w-80 shrink-0 snap-start flex-col rounded-lg border bg-sunken/60 p-2 sm:w-72 ${isOver ? 'border-accent bg-accent-tint/60' : 'border-line'}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <h2 id={headingId} className="font-display text-base font-semibold tracking-tight">{STAGE_LABELS[stage]}</h2>
        <span className="rounded-full bg-surface px-2 text-xs font-medium text-ink-soft" aria-label={`${cards.length} oportunidades`}>
          {cards.length}
        </span>
      </div>
      {cards.length === 0 ? (
        <p className="rounded-md border border-dashed border-line-strong px-2 py-4 text-center text-xs text-ink-faint">Sin oportunidades</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {cards.map((c) => <LeadCard key={c.id} card={c} now={now} actions={actions} />)}
        </ul>
      )}
    </section>
  )
}

export function Board({ cards, defaults, now }: { cards: PipelineCard[]; defaults: StageDefaults; now: Date }) {
  const [move, setMove] = useState<MoveRequest | null>(null)
  const [closing, setClosing] = useState<PipelineCard | null>(null)
  const [dragged, setDragged] = useState<PipelineCard | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnJump }),
  )

  const dndText = buildDndText((id) => {
    const c = cards.find((x) => x.id === id)
    return c ? { title: c.title, stage: c.stage } : undefined
  })

  const actions: CardActions = {
    onMove: (card, to) => setMove({ card, to }),
    onClose: (card) => setClosing(card),
  }

  function onDragStart(e: DragStartEvent) {
    setDragged(cards.find((c) => c.id === e.active.id) ?? null)
  }

  function onDragEnd(e: DragEndEvent) {
    setDragged(null)
    const card = cards.find((c) => c.id === e.active.id)
    const to = STAGES.find((s) => s === e.over?.id)
    if (card && to && to !== card.stage && card.status === 'active') setMove({ card, to })
  }

  return (
    <>
      <DndContext sensors={sensors} accessibility={dndText} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragged(null)}>
        <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6" tabIndex={-1}>
          <div className="flex snap-x snap-proximity items-start gap-3">
            {STAGES.map((s) => (
              <Column key={s} stage={s} cards={cards.filter((c) => c.stage === s)} now={now} actions={actions} />
            ))}
          </div>
        </div>
        <DragOverlay>
          {dragged ? <CardPreview card={dragged} now={now} /> : null}
        </DragOverlay>
      </DndContext>
      <MoveDialog request={move} defaults={move ? defaults[move.to] : null} onClose={() => setMove(null)} />
      <CloseDialog card={closing} onClose={() => setClosing(null)} />
    </>
  )
}
