'use client'

import { X } from 'lucide-react'
import Link from 'next/link'
import { useState, useTransition, type FormEvent } from 'react'
import { createOpportunityAction } from '@/app/actions/opportunities'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { Field, Input, Select, Textarea } from './ui/field'

export type CaptureStrategy = { id: number; name: string }

const EMPTY = { companyName: '', title: '', url: '', description: '' }

export function QuickCapture({ strategies, disabled = false }: { strategies: CaptureStrategy[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [strategyId, setStrategyId] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const [duplicateId, setDuplicateId] = useState<number | null>(null)
  const [created, setCreated] = useState<{ id: number; title: string } | null>(null)
  const [pending, startTransition] = useTransition()

  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  function close() {
    setOpen(false)
    setError(null)
    setDuplicateId(null)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setDuplicateId(null)
    startTransition(async () => {
      const result = await createOpportunityAction({
        ...form,
        strategyId: Number(strategyId || strategies[0]?.id) || undefined,
      })
      if (result.ok) {
        setCreated({ id: result.id, title: form.title.trim() })
        setForm(EMPTY)
        close()
      } else if ('duplicateOfId' in result) {
        setDuplicateId(result.duplicateOfId)
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)} disabled={disabled}>
        + Oportunidad
      </Button>

      <Dialog open={open} onClose={close} title="Nueva oportunidad">
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Field htmlFor="qc-company" label="Empresa" required>
            <Input id="qc-company" value={form.companyName} onChange={set('companyName')} required autoComplete="off" />
          </Field>
          <Field htmlFor="qc-title" label="Título" required>
            <Input id="qc-title" value={form.title} onChange={set('title')} required autoComplete="off" />
          </Field>
          <Field htmlFor="qc-url" label="URL">
            <Input id="qc-url" type="url" value={form.url} onChange={set('url')} placeholder="https://" />
          </Field>
          <Field htmlFor="qc-description" label="Descripción">
            <Textarea id="qc-description" value={form.description} onChange={set('description')} />
          </Field>
          <Field htmlFor="qc-strategy" label="Estrategia">
            <Select id="qc-strategy" value={strategyId || String(strategies[0]?.id ?? '')} onChange={(e) => setStrategyId(e.target.value)}>
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </Field>

          {duplicateId !== null ? (
            <p role="alert" className="rounded-md bg-warn-tint px-3 py-2 text-sm text-warn">
              <strong>Ya está en tu pipeline.</strong>{' '}
              <Link href={`/oportunidades/${duplicateId}`} onClick={close} className="font-medium underline">
                Abrir oportunidad
              </Link>
            </p>
          ) : null}
          {error ? <p role="alert" className="text-sm font-medium text-danger">{error}</p> : null}

          <div className="mt-1 flex justify-end gap-2">
            <Button onClick={close}>Cancelar</Button>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? 'Guardando…' : 'Agregar oportunidad'}
            </Button>
          </div>
        </form>
      </Dialog>

      {created ? (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-50 flex w-[min(28rem,calc(100vw-1.5rem))] -translate-x-1/2 items-center gap-3 rounded-lg border border-ok bg-ok-tint px-4 py-3 text-sm text-ok shadow-lg"
        >
          <span className="flex-1">
            Oportunidad agregada:{' '}
            <Link href={`/oportunidades/${created.id}`} className="font-semibold underline">{created.title}</Link>
          </span>
          <button type="button" onClick={() => setCreated(null)} aria-label="Cerrar aviso" className="rounded p-1 hover:bg-white/50">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </>
  )
}
