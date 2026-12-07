'use client'

import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { setSubstateAction } from '@/app/actions/opportunity-detail'
import type { OpportunityDetail, PipelineCard } from '@/db/repo/opportunity-views'
import {
  CLOSE_REASON_LABELS, PRIORITY_LABELS, STAGE_LABELS, STAGES, SUBSTATE_LABELS, SUBSTATES, type Stage, type Substate,
} from '@/domain/pipeline'
import { formatDate } from '@/lib/format'
import type { StageDefaults } from '@/lib/stage-defaults'
import { FLAGS, PRIORITY_TONE } from '../pipeline/flags'
import { MoveDialog, type MoveRequest } from '../pipeline/move-dialog'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Field, Input, Select } from '../ui/field'
import { CloseControls } from './close'
import { FormError } from './section'
import { useRun } from './use-run'

type Props = {
  detail: OpportunityDetail
  openBlockers: number
  flags: PipelineCard['flags']
  moveDefaults: StageDefaults
}

function MoveControl({ detail, moveDefaults }: { detail: OpportunityDetail; moveDefaults: StageDefaults }) {
  const { opportunity: o, company } = detail
  const [to, setTo] = useState<Stage | ''>('')
  const [request, setRequest] = useState<MoveRequest | null>(null)
  return (
    <>
      <div className="flex items-end gap-2">
        <Field htmlFor="move-to" label="Mover a…">
          <Select id="move-to" value={to} onChange={(e) => setTo(e.target.value as Stage | '')} className="w-44">
            <option value="">Elige la etapa</option>
            {STAGES.filter((s) => s !== o.stage).map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
          </Select>
        </Field>
        <Button
          disabled={to === ''}
          onClick={() => to && setRequest({ card: { id: o.id, title: o.title, companyName: company.name, stage: o.stage }, to })}
        >
          Mover a…
        </Button>
      </div>
      <MoveDialog request={request} defaults={request ? moveDefaults[request.to] : null} onClose={() => setRequest(null)} />
    </>
  )
}

function SubstateControl({ id, stage, current }: { id: number; stage: Stage; current: Substate | null }) {
  const options: readonly Substate[] = SUBSTATES[stage as keyof typeof SUBSTATES] ?? []
  const [substate, setSubstate] = useState<Substate>(current ?? options[0])
  const [evidence, setEvidence] = useState('')
  const { error, pending, run } = useRun()
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => setSubstateAction(id, substate, evidence), () => setEvidence(''))
      }}
    >
      <Field htmlFor="substate" label="Subestado">
        <Select id="substate" value={substate} onChange={(e) => setSubstate(e.target.value as Substate)} className="w-48">
          {options.map((s) => <option key={s} value={s}>{SUBSTATE_LABELS[s]}</option>)}
        </Select>
      </Field>
      <Field htmlFor="substate-evidence" label="Evidencia (opcional)">
        <Input id="substate-evidence" value={evidence} onChange={(e) => setEvidence(e.target.value)} className="w-56" autoComplete="off" />
      </Field>
      <Button type="submit" disabled={pending || substate === current}>{pending ? 'Guardando…' : 'Guardar subestado'}</Button>
      <FormError error={error} />
    </form>
  )
}

export function Header({ detail, openBlockers, flags, moveDefaults }: Props) {
  const { opportunity: o, company, strategy } = detail
  const active = o.status === 'active'
  const hasSubstates = o.stage in SUBSTATES && o.status !== 'closed'
  const marks = FLAGS.filter((f) => flags[f.key])

  return (
    <header className="rounded-lg border border-line bg-surface p-4 sm:p-5">
      <p className="text-sm text-ink-soft">{company.name}</p>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight">{o.title}</h1>
        {o.url ? (
          <a
            href={o.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2.5 text-[13px] font-medium hover:bg-sunken"
          >
            Abrir vacante <ExternalLink size={13} aria-hidden="true" />
          </a>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <Badge tone="info">{o.substate && SUBSTATE_LABELS[o.substate] !== STAGE_LABELS[o.stage] ? `${STAGE_LABELS[o.stage]} · ${SUBSTATE_LABELS[o.substate]}` : STAGE_LABELS[o.stage]}</Badge>
        {o.status === 'won' ? <Badge tone="success">Contratado</Badge> : null}
        {o.status === 'closed' && o.closeReason ? <Badge tone="danger">Cerrada: {CLOSE_REASON_LABELS[o.closeReason]}</Badge> : null}
        <Badge tone={PRIORITY_TONE[o.priority]}>Prioridad {PRIORITY_LABELS[o.priority].toLowerCase()}</Badge>
        {strategy ? <span className="text-ink-soft">Estrategia: {strategy.name}</span> : <span className="text-ink-faint">Sin estrategia</span>}
        <span className="font-medium text-ink-soft">{o.score !== null ? `Puntaje ${o.score}` : 'Sin puntaje'}</span>
        {openBlockers > 0 ? <span className="font-medium text-warn">{openBlockers === 1 ? '1 bloqueo' : `${openBlockers} bloqueos`}</span> : null}
      </div>
      {marks.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1" aria-label="Marcas">
          {marks.map((f) => <li key={f.key}><Badge tone={f.tone}>{f.label}</Badge></li>)}
        </ul>
      ) : null}

      {o.status === 'closed' ? (
        <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
          {o.closedAt ? <><dt className="text-ink-faint">Cerrada el</dt><dd>{formatDate(o.closedAt)}</dd></> : null}
          {o.closeNote ? <><dt className="text-ink-faint">Nota</dt><dd>{o.closeNote}</dd></> : null}
          {o.companyFeedback ? <><dt className="text-ink-faint">Lo que dijo la empresa</dt><dd>{o.companyFeedback}</dd></> : null}
          {o.ourHypotheses ? <><dt className="text-ink-faint">Nuestras hipótesis</dt><dd>{o.ourHypotheses}</dd></> : null}
          {o.reactivateAt ? <><dt className="text-ink-faint">Reactivar el</dt><dd>{formatDate(o.reactivateAt)}</dd></> : null}
          {o.doNotReapply ? <><dt className="text-ink-faint">Postulación</dt><dd>No volver a postular</dd></> : null}
        </dl>
      ) : null}

      {active || hasSubstates || o.status === 'closed' ? (
        <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-line pt-4">
          {active ? <MoveControl detail={detail} moveDefaults={moveDefaults} /> : null}
          {hasSubstates ? <SubstateControl key={`${o.stage}-${o.substate}`} id={o.id} stage={o.stage} current={o.substate} /> : null}
          <CloseControls detail={detail} />
        </div>
      ) : null}

      <nav aria-label="Secciones" className="mt-4 flex gap-x-4 gap-y-1 overflow-x-auto border-t border-line pt-3 text-sm">
        {[
          ['datos', 'Datos'], ['reglas', 'Reglas'], ['bloqueos', 'Bloqueos'], ['puntaje', 'Puntaje'], ['tareas', 'Tareas'],
          ['postulaciones', 'Postulaciones'], ['contactos', 'Contactos'], ['oferta', 'Oferta'],
          ['documentos', 'Documentos'], ['bitacora', 'Bitácora'],
        ].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="whitespace-nowrap text-accent underline-offset-2 hover:underline">{label}</a>
        ))}
      </nav>
    </header>
  )
}
