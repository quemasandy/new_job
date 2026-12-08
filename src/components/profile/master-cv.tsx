'use client'

import { FileUp } from 'lucide-react'
import { useRef, useState } from 'react'
import { extractCvPdfAction, saveMasterCvAction } from '@/app/actions/profile'
import { cvSizeError } from '@/lib/cv-limits'
import { Button } from '../ui/button'
import { Field, Textarea } from '../ui/field'
import { FormError, Section } from '../opportunity/section'
import { useRun } from '../opportunity/use-run'
import { SaveBar } from '../strategies/save-bar'
import { useSave } from '../strategies/use-save'

export function MasterCvSection({ masterCv }: { masterCv: string }) {
  const [text, setText] = useState(masterCv)
  const [imported, setImported] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { error, pending, notice, save } = useSave()
  const upload = useRun()

  function importPdf(file: File | undefined) {
    if (!file) return
    const tooBig = cvSizeError(file.size)
    if (tooBig) {
      setImported(false)
      upload.setError(tooBig)
      if (input.current) input.current.value = ''
      return
    }
    const data = new FormData()
    data.set('file', file)
    setImported(false)
    upload.run(() => extractCvPdfAction(data), (r) => { setText(r.text); setImported(true) })
    if (input.current) input.current.value = ''
  }

  return (
    <Section id="cv" title="CV maestro">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveMasterCvAction({ masterCv: text })) }}>
        <Field
          htmlFor="cv-text"
          label="Texto del CV"
          hint="Usa estas secciones: Summary, Experience, Skills, Education, Languages."
        >
          <Textarea id="cv-text" rows={14} value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-[13px] leading-relaxed" />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={input}
            id="cv-pdf"
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            tabIndex={-1}
            aria-label="Archivo PDF del CV"
            onChange={(e) => importPdf(e.target.files?.[0])}
          />
          <Button onClick={() => input.current?.click()} disabled={upload.pending}>
            <FileUp size={16} aria-hidden="true" />{upload.pending ? 'Leyendo el PDF…' : 'Importar desde PDF'}
          </Button>
          <p className="text-xs text-ink-faint">Máximo 5 MB. El texto se carga arriba para que lo revises; no se guarda hasta que guardes.</p>
        </div>
        <FormError error={upload.error} />
        {imported ? <p role="status" className="rounded-md bg-accent-tint px-3 py-2 text-sm text-accent-strong">Texto importado. Revísalo y guarda el CV.</p> : null}
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar CV maestro" />
      </form>
    </Section>
  )
}
