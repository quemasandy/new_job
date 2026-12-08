'use client'

import { useRef, useState, type FormEvent } from 'react'
import { addCvVersionAction, setCvStatusAction } from '@/app/actions/profile'
import type { CvVersion } from '@/db/schema'
import { cvSizeError } from '@/lib/cv-limits'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Field, Input } from '../ui/field'
import { Empty, FormError, Section } from '../opportunity/section'
import { useRun } from '../opportunity/use-run'

function VersionRow({ version }: { version: CvVersion }) {
  const { error, pending, run } = useRun()
  const forbidden = version.status === 'forbidden'
  return (
    <li className="flex flex-col gap-1 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <strong className="text-sm">{version.label}</strong>
        {forbidden ? <Badge tone="danger">Prohibida — nunca se usa</Badge> : <Badge tone="success">Permitida</Badge>}
        {version.fileName ? <span className="min-w-0 truncate text-xs text-ink-faint">{version.fileName}</span> : null}
        <Button
          size="sm"
          className="ml-auto"
          disabled={pending}
          onClick={() => run(() => setCvStatusAction(version.id, forbidden ? 'allowed' : 'forbidden'))}
        >
          {forbidden ? 'Marcar como permitida' : 'Marcar como prohibida'}
        </Button>
      </div>
      <FormError error={error} />
    </li>
  )
}

export function CvVersionsSection({ versions }: { versions: CvVersion[] }) {
  const [label, setLabel] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const { error, setError, pending, run } = useRun()

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData()
    data.set('label', label)
    const chosen = file.current?.files?.[0]
    const tooBig = chosen ? cvSizeError(chosen.size) : null
    if (tooBig) return setError(tooBig)
    if (chosen) data.set('file', chosen)
    run(() => addCvVersionAction(data), () => {
      setLabel('')
      if (file.current) file.current.value = ''
    })
  }

  return (
    <Section id="versiones" title="Versiones de CV" count={versions.length}>
      <p className="mb-3 text-sm text-ink-soft">Una versión prohibida nunca se ofrece al postular.</p>
      {versions.length === 0
        ? <Empty>Aún no subes versiones. Sube un PDF y ponle una etiqueta, por ejemplo «Backend».</Empty>
        : <ul className="divide-y divide-line">{versions.map((v) => <VersionRow key={v.id} version={v} />)}</ul>}
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field htmlFor="cvv-label" label="Etiqueta" required>
            <Input id="cvv-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ej.: Backend" autoComplete="off" required />
          </Field>
          <Field htmlFor="cvv-file" label="Archivo PDF" required hint="Máximo 5 MB.">
            <input id="cvv-file" ref={file} type="file" accept="application/pdf,.pdf" required className="w-full rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-sm file:mr-3 file:rounded file:border-0 file:bg-sunken file:px-2 file:py-1 file:text-[13px]" />
          </Field>
        </div>
        <FormError error={error} />
        <div><Button type="submit" variant="primary" disabled={pending}>{pending ? 'Leyendo el PDF…' : 'Agregar versión'}</Button></div>
      </form>
    </Section>
  )
}
