'use client'

import { useState, type FormEvent } from 'react'
import {
  markResponseAction, recordApplicationAction, recordFollowUpAction, setAckAction,
} from '@/app/actions/applications'
import type { Application, Contact } from '@/db/schema'
import { CHANNEL_LABELS, CHANNELS, SUBSTATE_LABELS, type Channel } from '@/domain/pipeline'
import { formatDateTime, toLocalInput } from '@/lib/format'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Field, Input, Select, Textarea } from '../ui/field'
import { Empty, FormError, Section } from './section'
import { useRun } from './use-run'

function AckForm({ opportunityId, application }: { opportunityId: number; application: Application }) {
  const [open, setOpen] = useState(false)
  const [type, setType] = useState<'generic' | 'role'>('generic')
  const [evidence, setEvidence] = useState('')
  const [at, setAt] = useState('')
  const { error, pending, run } = useRun()
  const p = `ack-${application.id}`
  if (!open) {
    return <Button size="sm" onClick={() => { setAt(toLocalInput(new Date())); setOpen(true) }}>Registrar acuse</Button>
  }
  return (
    <form
      className="flex flex-col gap-2 rounded-md border border-line p-3"
      onSubmit={(e) => { e.preventDefault(); run(() => setAckAction(opportunityId, application.id, { type, evidence, at }), () => setOpen(false)) }}
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <Field htmlFor={`${p}-type`} label="Tipo de acuse">
          <Select id={`${p}-type`} value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="generic">Genérico</option>
            <option value="role">Con cargo</option>
          </Select>
        </Field>
        <Field htmlFor={`${p}-at`} label="Fecha" required>
          <Input id={`${p}-at`} type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} required />
        </Field>
      </div>
      <Field htmlFor={`${p}-evidence`} label="Evidencia" required hint="Cita del correo, enlace…">
        <Textarea id={`${p}-evidence`} rows={2} value={evidence} onChange={(e) => setEvidence(e.target.value)} required />
      </Field>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={pending}>{pending ? 'Guardando…' : 'Guardar acuse'}</Button>
        <Button size="sm" onClick={() => setOpen(false)}>Cancelar</Button>
      </div>
    </form>
  )
}

function ResponseForm({ opportunityId, application }: { opportunityId: number; application: Application }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState('')
  const { error, pending, run } = useRun()
  const id = `resp-${application.id}-at`
  if (!open) {
    return <Button size="sm" onClick={() => { setAt(toLocalInput(new Date())); setOpen(true) }}>Marcar respuesta</Button>
  }
  return (
    <form
      className="flex flex-wrap items-end gap-2 rounded-md border border-line p-3"
      onSubmit={(e) => { e.preventDefault(); run(() => markResponseAction(opportunityId, application.id, at), () => setOpen(false)) }}
    >
      <Field htmlFor={id} label="Respondió el" required>
        <Input id={id} type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} required />
      </Field>
      <Button type="submit" variant="primary" size="sm" disabled={pending} className="mb-1">{pending ? 'Guardando…' : 'Guardar'}</Button>
      <Button size="sm" onClick={() => setOpen(false)} className="mb-1">Cancelar</Button>
      <FormError error={error} />
    </form>
  )
}

function ApplicationItem({
  application, opportunityId, active, cvLabels, contactName,
}: { application: Application; opportunityId: number; active: boolean; cvLabels: Record<number, string>; contactName: string | null }) {
  const a = application
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{CHANNEL_LABELS[a.channel]}</span>
        <Badge tone="info">{SUBSTATE_LABELS[a.substate]}</Badge>
        <span className="text-sm text-ink-soft">Enviada el {formatDateTime(a.sentAt)}</span>
      </div>
      <dl className="grid gap-x-4 gap-y-0.5 text-sm sm:grid-cols-[max-content_1fr]">
        <dt className="text-ink-faint">CV usado</dt>
        <dd>{a.cvVersionId !== null ? cvLabels[a.cvVersionId] ?? `CV ${a.cvVersionId}` : 'Sin CV'}</dd>
        {contactName ? <><dt className="text-ink-faint">Contacto</dt><dd>{contactName}</dd></> : null}
        {a.ackAt ? (
          <>
            <dt className="text-ink-faint">Acuse</dt>
            <dd>{formatDateTime(a.ackAt)}{a.ackEvidence ? <> — <span className="text-ink-soft">{a.ackEvidence}</span></> : null}</dd>
          </>
        ) : null}
        {a.respondedAt ? <><dt className="text-ink-faint">Respuesta</dt><dd>{formatDateTime(a.respondedAt)}</dd></> : null}
        {a.note ? <><dt className="text-ink-faint">Nota</dt><dd>{a.note}</dd></> : null}
      </dl>
      {active ? (
        <div className="flex flex-wrap items-start gap-2">
          <AckForm opportunityId={opportunityId} application={a} />
          <ResponseForm opportunityId={opportunityId} application={a} />
        </div>
      ) : null}
    </li>
  )
}

function RecordForm({
  opportunityId, cvVersions, contacts, onDone,
}: { opportunityId: number; cvVersions: { id: number; label: string }[]; contacts: Contact[]; onDone: () => void }) {
  const [channel, setChannel] = useState<Channel | ''>('')
  const [sentAt, setSentAt] = useState(() => toLocalInput(new Date()))
  const [contactId, setContactId] = useState('')
  const [cvId, setCvId] = useState('')
  const [note, setNote] = useState('')
  const { error, pending, run } = useRun()

  function submit(e: FormEvent) {
    e.preventDefault()
    run(() => recordApplicationAction(opportunityId, {
      channel: channel as Channel,
      sentAt,
      contactId: contactId ? Number(contactId) : undefined,
      cvVersionId: cvId ? Number(cvId) : undefined,
      note,
    }), onDone)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-md border border-line p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field htmlFor="app-channel" label="Canal" required>
          <Select id="app-channel" value={channel} onChange={(e) => setChannel(e.target.value as Channel | '')} required>
            <option value="">Elige el canal</option>
            {CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}
          </Select>
        </Field>
        <Field htmlFor="app-sent" label="Enviada el" required>
          <Input id="app-sent" type="datetime-local" value={sentAt} onChange={(e) => setSentAt(e.target.value)} required />
        </Field>
        <Field htmlFor="app-contact" label="Contacto">
          <Select id="app-contact" value={contactId} onChange={(e) => setContactId(e.target.value)}>
            <option value="">Sin contacto</option>
            {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field htmlFor="app-cv" label="CV usado">
          <Select id="app-cv" value={cvId} onChange={(e) => setCvId(e.target.value)}>
            <option value="">Sin CV</option>
            {cvVersions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </Select>
        </Field>
      </div>
      <Field htmlFor="app-note" label="Nota">
        <Textarea id="app-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Registrando…' : 'Registrar postulación'}</Button>
        <Button onClick={onDone}>Cancelar</Button>
      </div>
    </form>
  )
}

export function ApplicationsSection({
  opportunityId, applications, active, cvLabels, cvVersions, contacts, companyContacts,
}: {
  opportunityId: number
  applications: Application[]
  active: boolean
  cvLabels: Record<number, string>
  cvVersions: { id: number; label: string }[]
  contacts: Contact[]
  companyContacts: Contact[]
}) {
  const [recording, setRecording] = useState(false)
  const followUp = useRun()
  const names = new Map([...contacts, ...companyContacts].map((c) => [c.id, c.name]))
  return (
    <Section id="postulaciones" title="Postulaciones" count={applications.length}>
      <div className="flex flex-col gap-3">
        {applications.length === 0 ? <Empty>Aún no registras ninguna postulación.</Empty> : (
          <ul className="flex flex-col divide-y divide-line/60">
            {applications.map((a) => (
              <ApplicationItem
                key={a.id} application={a} opportunityId={opportunityId} active={active} cvLabels={cvLabels}
                contactName={a.contactId !== null ? names.get(a.contactId) ?? null : null}
              />
            ))}
          </ul>
        )}
        {active ? (
          recording ? (
            <RecordForm
              opportunityId={opportunityId} cvVersions={cvVersions} contacts={[...contacts, ...companyContacts]}
              onDone={() => setRecording(false)}
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setRecording(true)}>Registrar postulación</Button>
              {applications.length > 0 ? (
                <Button disabled={followUp.pending} onClick={() => followUp.run(() => recordFollowUpAction(opportunityId))}>
                  {followUp.pending ? 'Registrando…' : 'Registrar seguimiento'}
                </Button>
              ) : null}
            </div>
          )
        ) : null}
        <FormError error={followUp.error} />
      </div>
    </Section>
  )
}
