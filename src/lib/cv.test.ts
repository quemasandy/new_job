import { describe, expect, it } from 'vitest'
import { extractCvText } from './cv'

/** A hand-written one-page PDF 1.4 with a single text object. */
function tinyPdf(phrase: string): Uint8Array {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '', // content stream, below
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  const stream = `BT /F1 18 Tf 20 100 Td (${phrase}) Tj ET`
  objects[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((o, i) => {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new TextEncoder().encode(out)
}

describe('extractCvText', () => {
  it('extracts the text of a valid PDF', async () => {
    const r = await extractCvText(tinyPdf('Ingeniero de software'))
    expect(r).toEqual({ ok: true, text: expect.stringContaining('Ingeniero de software') })
  })

  it('rejects bytes that are not a PDF', async () => {
    const r = await extractCvText(new Uint8Array([1, 2, 3, 4, 5]))
    expect(r).toEqual({ ok: false, error: 'No se pudo extraer texto del PDF. Pega tu CV como texto.' })
  })

  it('rejects a PDF without text', async () => {
    const r = await extractCvText(tinyPdf('   '))
    expect(r).toEqual({ ok: false, error: 'No se pudo extraer texto del PDF. Pega tu CV como texto.' })
  })

  it('rejects more than 5 MB before parsing and accepts exactly 5 MB to the parser', async () => {
    const big = await extractCvText(new Uint8Array(5 * 1024 * 1024 + 1))
    expect(big).toEqual({ ok: false, error: 'El archivo supera 5 MB.' })
    const edge = await extractCvText(new Uint8Array(5 * 1024 * 1024))
    expect(edge).toEqual({ ok: false, error: 'No se pudo extraer texto del PDF. Pega tu CV como texto.' })
  })
})
