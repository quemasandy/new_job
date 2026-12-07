'use client'

import { useState } from 'react'
import { upsertOfferAction } from '@/app/actions/applications'
import type { Offer } from '@/db/schema'
import { OFFER_DECISION_LABELS, SALARY_PERIOD_LABELS } from '@/domain/labels'
import { VALUE_LABELS } from '@/domain/rules'
import { formatDate, formatUsdMonth, toDateInput } from '@/lib/format'
import { Button } from '../ui/button'
import { Field, Input, Select, Textarea } from '../ui/field'
import { Empty, FormError, Section } from './section'
import { useRun } from './use-run'

const MODES = VALUE_LABELS.contract_modes ?? {}

function OfferSummary({ offer }: { offer: Offer }) {
  return (
    <dl className="grid gap-x-4 gap-y-0.5 text-sm sm:grid-cols-[max-content_1fr]">
      <dt className="text-ink-faint">Monto original</dt>
      <dd>
        {offer.originalAmount !== null
          ? `${offer.originalAmount.toLocaleString('es')} ${offer.currency} / ${SALARY_PERIOD_LABELS[offer.period].toLowerCase()}`
          : 'Sin monto'}
        {offer.salaryUsdMonth !== null ? <strong className="ml-2">{formatUsdMonth(offer.salaryUsdMonth)}</strong> : null}
      </dd>
      <dt className="text-ink-faint">Decisión</dt>
      <dd>{OFFER_DECISION_LABELS[offer.decision]}</dd>
      {offer.contractMode ? <><dt className="text-ink-faint">Modalidad</dt><dd>{MODES[offer.contractMode] ?? offer.contractMode}</dd></> : null}
      {offer.deadline ? <><dt className="text-ink-faint">Fecha límite</dt><dd>{formatDate(offer.deadline)}</dd></> : null}
      {offer.benefits ? <><dt className="text-ink-faint">Beneficios</dt><dd>{offer.benefits}</dd></> : null}
      {offer.notes ? <><dt className="text-ink-faint">Notas</dt><dd>{offer.notes}</dd></> : null}
    </dl>
  )
}

function OfferForm({ opportunityId, offer, currencies, onDone }: { opportunityId: number; offer: Offer | null; currencies: string[]; onDone: () => void }) {
  const [v, setV] = useState({
    originalAmount: offer?.originalAmount?.toString() ?? '',
    currency: offer?.currency ?? 'USD',
    period: offer?.period ?? ('month' as Offer['period']),
    benefits: offer?.benefits ?? '',
    contractMode: offer?.contractMode ?? '',
    deadline: offer?.deadline ? toDateInput(offer.deadline) : '',
    notes: offer?.notes ?? '',
    decision: offer?.decision ?? ('pending' as Offer['decision']),
  })
  const { error, pending, run } = useRun()
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }))
  const options = currencies.includes(v.currency) ? currencies : [...currencies, v.currency]

  return (
    <form
      className="flex flex-col gap-3 rounded-md border border-line p-3"
      onSubmit={(e) => { e.preventDefault(); run(() => upsertOfferAction(opportunityId, v), onDone) }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field htmlFor="offer-amount" label="Monto">
          <Input id="offer-amount" inputMode="numeric" value={v.originalAmount} onChange={(e) => set({ originalAmount: e.target.value })} />
        </Field>
        <Field htmlFor="offer-currency" label="Moneda" required>
          <Select id="offer-currency" value={v.currency} onChange={(e) => set({ currency: e.target.value })}>
            {options.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <Field htmlFor="offer-period" label="Periodo" required>
          <Select id="offer-period" value={v.period} onChange={(e) => set({ period: e.target.value as Offer['period'] })}>
            {Object.entries(SALARY_PERIOD_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </Field>
        <Field htmlFor="offer-mode" label="Modalidad">
          <Select id="offer-mode" value={v.contractMode} onChange={(e) => set({ contractMode: e.target.value })}>
            <option value="">Sin dato</option>
            {Object.entries(MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </Field>
        <Field htmlFor="offer-deadline" label="Fecha límite">
          <Input id="offer-deadline" type="date" value={v.deadline} onChange={(e) => set({ deadline: e.target.value })} />
        </Field>
        <Field htmlFor="offer-decision" label="Decisión">
          <Select id="offer-decision" value={v.decision} onChange={(e) => set({ decision: e.target.value as Offer['decision'] })}>
            {Object.entries(OFFER_DECISION_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </Field>
      </div>
      <Field htmlFor="offer-benefits" label="Beneficios">
        <Textarea id="offer-benefits" rows={2} value={v.benefits} onChange={(e) => set({ benefits: e.target.value })} />
      </Field>
      <Field htmlFor="offer-notes" label="Notas">
        <Textarea id="offer-notes" rows={2} value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar oferta'}</Button>
        <Button onClick={onDone}>Cancelar</Button>
      </div>
    </form>
  )
}

export function OfferSection({
  opportunityId, offer, currencies,
}: { opportunityId: number; offer: Offer | null; currencies: string[] }) {
  const [editing, setEditing] = useState(false)
  return (
    <Section id="oferta" title="Oferta">
      <div className="flex flex-col gap-3">
        {offer ? <OfferSummary offer={offer} /> : <Empty>Aún no hay oferta.</Empty>}
        {editing ? (
          <OfferForm opportunityId={opportunityId} offer={offer} currencies={currencies} onDone={() => setEditing(false)} />
        ) : (
          <div><Button onClick={() => setEditing(true)}>{offer ? 'Editar oferta' : 'Registrar oferta'}</Button></div>
        )}
      </div>
    </Section>
  )
}
