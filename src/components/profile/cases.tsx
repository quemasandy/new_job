'use client'

import { Pencil, Plus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { removeCaseAction, saveCaseAction } from '@/app/actions/profile'
import type { Case } from '@/db/schema'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { Field, Input, Textarea } from '../ui/field'
import { Empty, FormError, Section } from '../opportunity/section'
import { useRun } from '../opportunity/use-run'

function CaseForm({ item, onDone, onCancel }: { item: Case | null; onDone: () => void; onCancel: () => void }) {
  const [v, setV] = useState({
    title: item?.title ?? '', context: item?.context ?? '', actions: item?.actions ?? '', result: item?.result ?? '',
    skills: item?.skills.join(', ') ?? '', evidenceUrl: item?.evidenceUrl ?? '',
  })
  const { error, pending, run } = useRun()
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })

  function submit(e: FormEvent) {
    e.preventDefault()
    run(() => saveCaseAction(item?.id ?? null, v), onDone)
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field htmlFor="ca-title" label="Título" required>
        <Input id="ca-title" value={v.title} onChange={set('title')} placeholder="Ej.: Migración de pagos a eventos" autoComplete="off" required />
      </Field>
      <Field htmlFor="ca-context" label="Contexto"><Textarea id="ca-context" value={v.context} onChange={set('context')} /></Field>
      <Field htmlFor="ca-actions" label="Acciones"><Textarea id="ca-actions" value={v.actions} onChange={set('actions')} /></Field>
      <Field htmlFor="ca-result" label="Resultado" hint="Con números si los tienes."><Textarea id="ca-result" value={v.result} onChange={set('result')} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field htmlFor="ca-skills" label="Habilidades" hint="Separadas por comas.">
          <Input id="ca-skills" value={v.skills} onChange={set('skills')} autoComplete="off" />
        </Field>
        <Field htmlFor="ca-url" label="Enlace de evidencia">
          <Input id="ca-url" type="url" inputMode="url" value={v.evidenceUrl} onChange={set('evidenceUrl')} placeholder="https://" autoComplete="off" />
        </Field>
      </div>
      <FormError error={error} />
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar caso'}</Button>
      </div>
    </form>
  )
}

function CaseCard({ item, onEdit }: { item: Case; onEdit: () => void }) {
  const { error, pending, run } = useRun()
  return (
    <li className="flex flex-col gap-1.5 py-3">
      <div className="flex items-start gap-2">
        <strong className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">{item.title}</strong>
        <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Editar caso: ${item.title}`}><Pencil size={15} aria-hidden="true" />Editar</Button>
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => removeCaseAction(item.id))} aria-label={`Quitar caso: ${item.title}`}>
          <X size={16} aria-hidden="true" />
        </Button>
      </div>
      {item.context ? <p className="text-sm text-ink-soft">{item.context}</p> : null}
      {item.actions ? <p className="text-sm text-ink-soft"><span className="font-medium text-ink">Acciones: </span>{item.actions}</p> : null}
      {item.result ? <p className="text-sm text-ink-soft"><span className="font-medium text-ink">Resultado: </span>{item.result}</p> : null}
      <div className="flex flex-wrap items-center gap-1.5">
        {item.skills.map((s) => <Badge key={s}>{s}</Badge>)}
        {item.evidenceUrl ? <a href={item.evidenceUrl} target="_blank" rel="noreferrer" className="text-xs text-accent underline-offset-2 hover:underline">Evidencia</a> : null}
      </div>
      <FormError error={error} />
    </li>
  )
}

export function CasesSection({ cases }: { cases: Case[] }) {
  // undefined: closed; null: adding; a case: editing it.
  const [editing, setEditing] = useState<Case | null | undefined>(undefined)
  return (
    <Section
      id="casos"
      title="Banco de casos"
      count={cases.length}
      action={<Button size="sm" onClick={() => setEditing(null)}><Plus size={14} aria-hidden="true" />Agregar caso</Button>}
    >
      <p className="mb-3 text-sm text-ink-soft">Historias reales con contexto, acciones y resultado, para citar en postulaciones y entrevistas.</p>
      {cases.length === 0
        ? <Empty>Aún no tienes casos. Agrega uno con el botón «Agregar caso».</Empty>
        : <ul className="divide-y divide-line">{cases.map((c) => <CaseCard key={c.id} item={c} onEdit={() => setEditing(c)} />)}</ul>}
      <Dialog open={editing !== undefined} onClose={() => setEditing(undefined)} title={editing ? 'Editar caso' : 'Agregar caso'} wide>
        {editing !== undefined ? <CaseForm key={editing?.id ?? 'new'} item={editing} onDone={() => setEditing(undefined)} onCancel={() => setEditing(undefined)} /> : null}
      </Dialog>
    </Section>
  )
}
