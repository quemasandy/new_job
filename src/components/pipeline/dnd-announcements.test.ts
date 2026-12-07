import { describe, expect, it } from 'vitest'
import { buildDndText } from './dnd-announcements'

const { announcements: a, screenReaderInstructions } = buildDndText((id) => (id === 7 ? { title: 'Backend Engineer', stage: 'discovered' as const } : undefined))
const active = { id: 7 }

describe('buildDndText', () => {
  it('gives Spanish instructions', () => {
    expect(screenReaderInstructions.draggable).toContain('Para levantar')
    expect(screenReaderInstructions.draggable).toContain('Esc')
  })
  it('names the card and the stage', () => {
    expect(a.onDragStart!({ active } as never)).toBe('Levantaste «Backend Engineer». Muévete con las flechas entre etapas.')
    expect(a.onDragOver!({ active, over: { id: 'qualified' } } as never)).toBe('«Backend Engineer» está sobre Calificada.')
    expect(a.onDragEnd!({ active, over: { id: 'qualified' } } as never)).toBe('Soltaste «Backend Engineer» en Calificada: confirma el movimiento.')
    expect(a.onDragCancel!({ active } as never)).toBe('Cancelaste el movimiento de «Backend Engineer».')
  })
  it('says when nothing is under the card', () => {
    expect(a.onDragOver!({ active, over: null } as never)).toBe('«Backend Engineer» no está sobre ninguna etapa.')
    expect(a.onDragEnd!({ active, over: null } as never)).toBe('Soltaste «Backend Engineer» fuera de una etapa: no se movió.')
  })
  it('says nothing moves when dropped on its own stage', () => {
    expect(a.onDragEnd!({ active, over: { id: 'discovered' } } as never)).toBe('Soltaste «Backend Engineer» en Descubierta, donde ya estaba: no se movió.')
  })
  it('falls back for an unknown card', () => {
    expect(a.onDragStart!({ active: { id: 99 } } as never)).toContain('la oportunidad')
  })
})
