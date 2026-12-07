'use client'

import { useState } from 'react'
import { addContactAction, linkContactAction } from '@/app/actions/contacts'
import type { Contact } from '@/db/schema'
import { CONTACT_KIND_LABELS } from '@/domain/labels'
import { Button } from '../ui/button'
import { Field, Input, Select, Textarea } from '../ui/field'
import { Empty, FormError, Section } from './section'
import { useRun } from './use-run'

function LinkContact({ opportunityId, options }: { opportunityId: number; options: Contact[] }) {
  const [contactId, setContactId] = useState('')
  const { error, pending, run } = useRun()
  if (options.length === 0) return null
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => { e.preventDefault(); run(() => linkContactAction(opportunityId, Number(contactId)), () => setContactId('')) }}
    >
      <Field htmlFor="link-contact" label="Contactos de la empresa">
        <Select id="link-contact" value={contactId} onChange={(e) => setContactId(e.target.value)} className="w-56" required>
          <option value="">Elige un contacto</option>
          {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <Button type="submit" disabled={pending || contactId === ''}>{pending ? 'Vinculando…' : 'Vincular contacto'}</Button>
      <FormError error={error} />
    </form>
  )
}

function NewContact({ opportunityId }: { opportunityId: number }) {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState({ name: '', role: '', kind: 'recruiter' as Contact['kind'], sourceUrl: '', email: '', emailSourceUrl: '', notes: '' })
  const { error, pending, run } = useRun()
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }))

  if (!open) return <Button onClick={() => setOpen(true)}>Nuevo contacto</Button>
  return (
    <form
      className="flex flex-col gap-3 rounded-md border border-line p-3"
      onSubmit={(e) => { e.preventDefault(); run(() => addContactAction(opportunityId, v), () => setOpen(false)) }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field htmlFor="nc-name" label="Nombre" required>
          <Input id="nc-name" value={v.name} onChange={(e) => set({ name: e.target.value })} required autoComplete="off" />
        </Field>
        <Field htmlFor="nc-role" label="Cargo">
          <Input id="nc-role" value={v.role} onChange={(e) => set({ role: e.target.value })} autoComplete="off" />
        </Field>
        <Field htmlFor="nc-kind" label="Tipo">
          <Select id="nc-kind" value={v.kind} onChange={(e) => set({ kind: e.target.value as Contact['kind'] })}>
            {Object.entries(CONTACT_KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </Field>
        <Field htmlFor="nc-source" label="Dónde lo encontraste">
          <Input id="nc-source" type="url" value={v.sourceUrl} onChange={(e) => set({ sourceUrl: e.target.value })} placeholder="https://" />
        </Field>
        <Field htmlFor="nc-email" label="Correo publicado" hint="Solo se guardan correos publicados.">
          <Input id="nc-email" type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <Field htmlFor="nc-email-source" label="Fuente del correo" hint="Obligatoria con un correo.">
          <Input id="nc-email-source" type="url" value={v.emailSourceUrl} onChange={(e) => set({ emailSourceUrl: e.target.value })} placeholder="https://" />
        </Field>
      </div>
      <Field htmlFor="nc-notes" label="Notas">
        <Textarea id="nc-notes" rows={2} value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar contacto'}</Button>
        <Button onClick={() => setOpen(false)}>Cancelar</Button>
      </div>
    </form>
  )
}

export function ContactsSection({
  opportunityId, contacts, companyContacts,
}: { opportunityId: number; contacts: Contact[]; companyContacts: Contact[] }) {
  return (
    <Section id="contactos" title="Contactos" count={contacts.length}>
      <div className="flex flex-col gap-3">
        {contacts.length === 0 ? <Empty>Sin contactos vinculados.</Empty> : (
          <ul className="flex flex-col divide-y divide-line/60">
            {contacts.map((c) => (
              <li key={c.id} className="py-2">
                <p className="font-medium">
                  {c.sourceUrl ? (
                    <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">{c.name}</a>
                  ) : c.name}
                </p>
                <p className="text-sm text-ink-soft">{[c.role, CONTACT_KIND_LABELS[c.kind]].filter(Boolean).join(' · ')}</p>
                {c.email && c.emailSourceUrl ? (
                  <p className="text-sm">
                    {c.email}{' '}
                    <a href={c.emailSourceUrl} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">fuente</a>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <LinkContact opportunityId={opportunityId} options={companyContacts} />
        <div><NewContact opportunityId={opportunityId} /></div>
      </div>
    </Section>
  )
}
