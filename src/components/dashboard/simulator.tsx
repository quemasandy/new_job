'use client'

import { useState } from 'react'
import { simulate, type SimRates } from '@/domain/simulator'
import { formatDecimal } from '@/lib/format'
import { Button } from '../ui/button'
import { Field, Input } from '../ui/field'

const CONTROLS = [
  { key: 'toScreening', label: 'Postulación → Screening' },
  { key: 'toInterview', label: 'Screening → Entrevistas' },
  { key: 'toOffer', label: 'Entrevistas → Oferta' },
  { key: 'toHire', label: 'Oferta → Contratación' },
] as const

type Draft = { applications: string; rates: Record<keyof SimRates, string> }

const pct = (rate: number) => String(Math.round(rate * 1000) / 10)

function initialDraft(applications: number, rates: SimRates): Draft {
  return {
    applications: String(applications),
    rates: {
      toScreening: pct(rates.toScreening), toInterview: pct(rates.toInterview),
      toOffer: pct(rates.toOffer), toHire: pct(rates.toHire),
    },
  }
}

/** A typed number clamped to [min, max]; empty or invalid ⇒ NaN (shown as "—"). */
function parse(text: string, min: number, max: number): number {
  const n = text.trim() === '' ? Number.NaN : Number(text)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : Number.NaN
}

export function Simulator({
  applications, rates, fromData,
}: { applications: number; rates: SimRates; fromData: boolean[] }) {
  const [draft, setDraft] = useState(() => initialDraft(applications, rates))

  const result = simulate(parse(draft.applications, 0, 100000), {
    toScreening: parse(draft.rates.toScreening, 0, 100) / 100,
    toInterview: parse(draft.rates.toInterview, 0, 100) / 100,
    toOffer: parse(draft.rates.toOffer, 0, 100) / 100,
    toHire: parse(draft.rates.toHire, 0, 100) / 100,
  })
  const results = [
    { label: 'Screening', value: result.screening },
    { label: 'Entrevistas', value: result.interviews },
    { label: 'Ofertas', value: result.offers },
    { label: 'Contrataciones', value: result.hires },
  ]

  return (
    <form
      onSubmit={(e) => e.preventDefault()}
      aria-label="Simulador de postulaciones"
      className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4"
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Field htmlFor="sim-applications" label="Postulaciones">
          <Input
            id="sim-applications" type="number" inputMode="numeric" min={0} step={1}
            value={draft.applications}
            onChange={(e) => setDraft({ ...draft, applications: e.target.value })}
          />
        </Field>
        {CONTROLS.map((c, i) => (
          <Field
            key={c.key}
            htmlFor={`sim-${c.key}`}
            label={`${c.label} (%)`}
            hint={fromData[i] ? '(tu dato)' : '(referencia)'}
          >
            <Input
              id={`sim-${c.key}`} type="number" inputMode="decimal" min={0} max={100} step={0.1}
              value={draft.rates[c.key]}
              onChange={(e) => setDraft({ ...draft, rates: { ...draft.rates, [c.key]: e.target.value } })}
            />
          </Field>
        ))}
      </div>
      <dl aria-live="polite" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {results.map((r) => (
          <div key={r.label} className="rounded-md bg-sunken px-3 py-2">
            <dt className="text-[13px] text-ink-soft">{r.label}</dt>
            <dd className="text-xl font-semibold tabular-nums">{formatDecimal(r.value, 2)}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-ink-soft">Valores esperados matemáticamente, no resultados garantizados.</p>
        <Button type="button" variant="secondary" onClick={() => setDraft(initialDraft(applications, rates))}>
          Restablecer
        </Button>
      </div>
    </form>
  )
}
