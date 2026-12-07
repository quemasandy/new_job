'use client'

import { Plus } from 'lucide-react'
import { useState } from 'react'
import { createContactAction } from '@/app/actions/contacts'
import type { ContactListItem } from '@/db/repo/contacts'
import { CONTACT_KIND_LABELS } from '@/domain/labels'
import { formatDate, formatDue } from '@/lib/format'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { Field, Input, Select } from '../ui/field'
import { Empty, FormError } from '../opportunity/section'
import { useRun } from '../opportunity/use-run'

export type ContactRow = ContactListItem

function Source({ href }: { href: string | null }) {
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">fuente</a>
    : <span className="text-ink-faint">—</span>
}

function NewContactDialog({ companies, onClose }: { companies: { id: number; name: string }[]; onClose: () => void }) {
  const [v, setV] = useState({ companyId: '', name: '', role: '', kind: 'recruiter', sourceUrl: '', email: '', emailSourceUrl: '' })
  const { error, pending, run } = useRun()
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }))
  return (
    <Dialog open onClose={onClose} title="Nuevo contacto" wide>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          run(() => createContactAction({ ...v, companyId: Number(v.companyId), kind: v.kind as keyof typeof CONTACT_KIND_LABELS }), onClose)
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field htmlFor="ct-company" label="Empresa" required>
            <Select id="ct-company" value={v.companyId} onChange={(e) => set({ companyId: e.target.value })} required>
              <option value="">Elige una empresa</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field htmlFor="ct-name" label="Nombre" required>
            <Input id="ct-name" value={v.name} onChange={(e) => set({ name: e.target.value })} required autoComplete="off" />
          </Field>
          <Field htmlFor="ct-role" label="Cargo">
            <Input id="ct-role" value={v.role} onChange={(e) => set({ role: e.target.value })} autoComplete="off" />
          </Field>
          <Field htmlFor="ct-kind" label="Tipo">
            <Select id="ct-kind" value={v.kind} onChange={(e) => set({ kind: e.target.value })}>
              {Object.entries(CONTACT_KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
          </Field>
          <Field htmlFor="ct-source" label="Dónde lo encontraste" className="sm:col-span-2">
            <Input id="ct-source" type="url" value={v.sourceUrl} onChange={(e) => set({ sourceUrl: e.target.value })} placeholder="https://" />
          </Field>
          <Field htmlFor="ct-email" label="Correo publicado" hint="Solo se guardan correos publicados.">
            <Input id="ct-email" type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field htmlFor="ct-email-source" label="Fuente del correo" hint="Obligatoria con un correo.">
            <Input id="ct-email-source" type="url" value={v.emailSourceUrl} onChange={(e) => set({ emailSourceUrl: e.target.value })} placeholder="https://" />
          </Field>
        </div>
        <FormError error={error} />
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar contacto'}</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}

export function ContactTable({
  rows, companies, now,
}: { rows: ContactRow[]; companies: { id: number; name: string }[]; now: Date }) {
  const [creating, setCreating] = useState(false)
  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button variant="primary" onClick={() => setCreating(true)} disabled={companies.length === 0}>
          <Plus size={16} aria-hidden="true" className="-ml-0.5 mr-1.5" />Nuevo contacto
        </Button>
      </div>
      {rows.length === 0 ? (
        <Empty>Sin contactos todavía. Agrega recruiters o personas del equipo con «Nuevo contacto», o desde una oportunidad.</Empty>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[60rem] border-collapse text-left text-sm">
            <caption className="sr-only">Contactos</caption>
            <thead>
              <tr className="border-b border-line bg-sunken/60 text-[13px] text-ink-soft">
                <th scope="col" className="px-3 py-2 font-medium">Nombre</th>
                <th scope="col" className="px-3 py-2 font-medium">Cargo</th>
                <th scope="col" className="px-3 py-2 font-medium">Tipo</th>
                <th scope="col" className="px-3 py-2 font-medium">Empresa</th>
                <th scope="col" className="px-3 py-2 font-medium">Fuente</th>
                <th scope="col" className="px-3 py-2 font-medium">Correo</th>
                <th scope="col" className="px-3 py-2 font-medium">Último contacto</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Oportunidades</th>
                <th scope="col" className="px-3 py-2 font-medium">Próxima tarea</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const overdue = c.nextTask !== null && c.nextTask.dueAt < now
                return (
                  <tr key={c.id} className="border-b border-line/60 align-top last:border-0">
                    <th scope="row" className="px-3 py-2.5 font-medium">{c.name}</th>
                    <td className="px-3 py-2.5">{c.role ?? '—'}</td>
                    <td className="px-3 py-2.5">{CONTACT_KIND_LABELS[c.kind]}</td>
                    <td className="px-3 py-2.5">{c.companyName}</td>
                    <td className="px-3 py-2.5"><Source href={c.sourceUrl} /></td>
                    <td className="px-3 py-2.5">
                      {c.email && c.emailSourceUrl ? (
                        <>
                          <span className="break-all">{c.email}</span>{' '}
                          <Source href={c.emailSourceUrl} />
                        </>
                      ) : <span className="text-ink-faint">—</span>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{c.lastContactAt ? formatDate(c.lastContactAt) : '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{c.opportunities}</td>
                    <td className="px-3 py-2.5">
                      {c.nextTask ? (
                        <span className={overdue ? 'text-danger' : undefined}>
                          {c.nextTask.title} · {c.nextTask.assignee === 'me' ? 'Yo' : 'Agente'} · {formatDue(c.nextTask.dueAt)}
                          {overdue ? <Badge tone="danger" className="ml-1.5">Atrasada</Badge> : null}
                        </span>
                      ) : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {creating ? <NewContactDialog companies={companies} onClose={() => setCreating(false)} /> : null}
    </>
  )
}
