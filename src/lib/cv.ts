import { extractText, getDocumentProxy } from 'unpdf'

export const MAX_CV_BYTES = 5 * 1024 * 1024
export const CV_SIZE_ERROR = 'El archivo supera 5 MB.'
export const CV_EXTRACT_ERROR = 'No se pudo extraer texto del PDF. Pega tu CV como texto.'

export type CvText = { ok: true; text: string } | { ok: false; error: string }

/** Text of a CV PDF (max 5 MB, checked before parsing); never throws. */
export async function extractCvText(pdf: Uint8Array): Promise<CvText> {
  if (pdf.byteLength > MAX_CV_BYTES) return { ok: false, error: CV_SIZE_ERROR }
  try {
    // unpdf takes ownership of the buffer, so it gets a copy.
    const doc = await getDocumentProxy(new Uint8Array(pdf))
    const { text } = await extractText(doc, { mergePages: true })
    const clean = text.trim()
    return clean ? { ok: true, text: clean } : { ok: false, error: CV_EXTRACT_ERROR }
  } catch {
    return { ok: false, error: CV_EXTRACT_ERROR }
  }
}
