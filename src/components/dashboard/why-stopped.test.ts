import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { WhyStopped } from './why-stopped'

describe('WhyStopped', () => {
  it('titles the discard list "Motivos de descarte más frecuentes" (it includes manual notes, not only rules)', () => {
    const html = renderToStaticMarkup(createElement(WhyStopped, {
      data: {
        topDiscardReasons: [{ label: 'Salario bajo el piso', count: 2 }, { label: 'No me interesa la industria', count: 1 }],
        byStage: [],
        feedback: [],
      },
    }))
    expect(html).toContain('Motivos de descarte más frecuentes')
    expect(html).not.toContain('Reglas que más descartan')
  })
})
