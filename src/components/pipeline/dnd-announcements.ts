import type { Announcements, ScreenReaderInstructions } from '@dnd-kit/core'
import { STAGE_LABELS, STAGES, type Stage } from '@/domain/pipeline'

type Lookup = (id: string | number) => { title: string; stage: Stage } | undefined

const stageLabel = (id: string | number | undefined) => {
  const stage = STAGES.find((s) => s === id)
  return stage ? STAGE_LABELS[stage] : null
}

/** Spanish screen-reader text for the board's drag and drop; names the card and the stage. */
export function buildDndText(lookup: Lookup): { announcements: Announcements; screenReaderInstructions: ScreenReaderInstructions } {
  const name = (id: string | number) => {
    const c = lookup(id)
    return `«${c?.title ?? 'la oportunidad'}»`
  }
  return {
    screenReaderInstructions: {
      draggable:
        'Para levantar una oportunidad, pulsa Espacio o Enter. Con las flechas izquierda y derecha cambias de etapa. ' +
        'Pulsa Espacio o Enter para soltarla y confirmar, o Esc para cancelar.',
    },
    announcements: {
      onDragStart: ({ active }) => `Levantaste ${name(active.id)}. Muévete con las flechas entre etapas.`,
      onDragOver: ({ active, over }) => {
        const label = stageLabel(over?.id)
        return label ? `${name(active.id)} está sobre ${label}.` : `${name(active.id)} no está sobre ninguna etapa.`
      },
      onDragEnd: ({ active, over }) => {
        const label = stageLabel(over?.id)
        if (!label) return `Soltaste ${name(active.id)} fuera de una etapa: no se movió.`
        if (lookup(active.id)?.stage === over?.id) {
          return `Soltaste ${name(active.id)} en ${label}, donde ya estaba: no se movió.`
        }
        return `Soltaste ${name(active.id)} en ${label}: confirma el movimiento.`
      },
      onDragCancel: ({ active }) => `Cancelaste el movimiento de ${name(active.id)}.`,
    },
  }
}
