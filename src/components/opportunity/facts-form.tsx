'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import type { FactsFormValues } from '@/app/actions/facts-schema'
import { previewRulesAction, updateFactsAction } from '@/app/actions/opportunity-detail'
import type { FactsPreview, FactKey } from '@/db/repo/opportunities'
import type { Opportunity } from '@/db/schema'
import { SALARY_PERIOD_LABELS, SALARY_TYPE_LABELS } from '@/domain/labels'
import { KIND_LABELS, OPPORTUNITY_KINDS, PRIORITIES, PRIORITY_LABELS } from '@/domain/pipeline'
import type { Qualification } from '@/domain/qualification'
import { ruleOutcomeMode } from '@/domain/rule-scope'
import { VALUE_LABELS } from '@/domain/rules'
import { factsToFormValues } from '@/lib/facts-form'
import { formatUsdMonth } from '@/lib/format'
import { Button } from '../ui/button'
import { Field, Input, Select, Textarea } from '../ui/field'
import { Section, FormError } from './section'

const CONTRACT_MODE_LABELS = VALUE_LABELS.contract_modes ?? {}

export function outcomeText(q: Qualification): string {
  if (q.kind === 'ready') return 'Cumple las reglas'
  if (q.kind === 'needs_validation') return 'Por validar'
  return `La descartaría: ${q.reason}`
}

function salaryLine(values: FactsFormValues, usd: number | null): string {
  if (usd !== null) return formatUsdMonth(usd)
  const hasAmount = values.salaryMin.trim() !== '' || values.salaryMax.trim() !== ''
  if (hasAmount && values.salaryCurrency.trim() !== '' && values.salaryPeriod !== '') {
    return `Sin tipo de cambio para ${values.salaryCurrency.trim().toUpperCase()} — agrégalo en Ajustes`
  }
  return 'Sin salario calculado'
}

/** What saving would do to the lead, by its stage (see ruleOutcomeMode). */
function consequence(o: Opportunity, q: Qualification): string | null {
  if (o.status !== 'active') return null
  const mode = ruleOutcomeMode(o.stage)
  if (mode === 'record') return 'Ya postulaste: las reglas se muestran como referencia y no cambian la oportunidad'
  if (q.kind !== 'discard') return null
  return mode === 'full'
    ? `Al guardar se cerrará como Descartada: ${q.reason}`
    : 'Al guardar quedará un bloqueo para que confirmes el descarte'
}

function Preview({ values, preview, stale, note }: { values: FactsFormValues; preview: FactsPreview; stale: boolean; note: string | null }) {
  const { ruleResult: r, qualification: q } = preview
  const tone = q.kind === 'ready' ? 'text-ok' : q.kind === 'discard' ? 'text-danger' : 'text-warn'
  return (
    <aside aria-label="Vista previa de las reglas" className={`rounded-md border border-line bg-sunken/50 p-3 text-sm ${stale ? 'opacity-60' : ''}`}>
      <p className="text-[13px] font-medium text-ink-soft">Vista previa en vivo</p>
      <p className="mt-1 font-medium">{salaryLine(values, preview.salaryUsdMonth)}</p>
      <p className={`font-semibold ${tone}`} aria-live="polite">{outcomeText(q)}</p>
      {note ? <p className="mt-1 text-ink-soft">{note}</p> : null}
      {r.blockers.length > 0 ? (
        <ul className="mt-2 list-disc pl-5 text-warn">
          {r.blockers.map((b) => <li key={`${b.ruleId}-${b.description}`}>{b.description}</li>)}
        </ul>
      ) : null}
      {r.alerts.length > 0 ? (
        <ul className="mt-2 list-disc pl-5 text-ink-soft">
          {r.alerts.map((a) => <li key={a}>Alerta: {a}</li>)}
        </ul>
      ) : null}
      {r.fired.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-0.5 text-ink-soft">
          {r.fired.map((f) => <li key={f.ruleId}>{f.label}</li>)}
        </ul>
      ) : null}
    </aside>
  )
}

export function FactsForm({
  opportunity, labels, currencies, initialPreview,
}: {
  opportunity: Opportunity
  labels: Record<FactKey, string>
  currencies: string[]
  initialPreview: FactsPreview
}) {
  const [values, setValues] = useState(() => factsToFormValues(opportunity))
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(initialPreview)
  const [stale, setStale] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<Qualification | null>(null)
  const [pending, start] = useTransition()
  const request = useRef(0)
  const id = opportunity.id

  function set<K extends keyof FactsFormValues>(key: K, value: FactsFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }))
    setDirty(true)
    setStale(true)
    setSaved(null)
  }

  // Follow the server (a blocker resolved, scores saved, priority lowered by a rule…) unless the user is mid-edit.
  const [seen, setSeen] = useState({ opportunity, initialPreview })
  if (seen.opportunity !== opportunity || seen.initialPreview !== initialPreview) {
    setSeen({ opportunity, initialPreview })
    if (!dirty) {
      setValues(factsToFormValues(opportunity))
      setPreview(initialPreview)
      setStale(false)
    }
  }

  useEffect(() => {
    if (!dirty) return
    const mine = ++request.current
    const timer = setTimeout(async () => {
      const r = await previewRulesAction(id, values)
      if (mine !== request.current) return
      setStale(false)
      if (r.ok) {
        setPreview({ salaryUsdMonth: r.salaryUsdMonth, ruleResult: r.ruleResult, qualification: r.qualification })
        setError(null)
      } else setError(r.error)
    }, 400)
    return () => clearTimeout(timer)
  }, [id, values, dirty])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    request.current++
    start(async () => {
      const r = await updateFactsAction(id, values)
      if (r.ok) {
        setSaved(r.qualification)
        setValues(r.values)
        setDirty(false)
      }
      else setError(r.error)
    })
  }

  const currencyOptions = values.salaryCurrency && !currencies.includes(values.salaryCurrency.toUpperCase())
    ? [...currencies, values.salaryCurrency.toUpperCase()]
    : currencies

  return (
    <Section id="datos" title="Datos">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field htmlFor="f-kind" label={labels.kind}>
            <Select id="f-kind" value={values.kind} onChange={(e) => set('kind', e.target.value as typeof values.kind)}>
              {OPPORTUNITY_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
            </Select>
          </Field>
          <Field htmlFor="f-priority" label={labels.priority}>
            <Select id="f-priority" value={values.priority} onChange={(e) => set('priority', e.target.value as typeof values.priority)}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
            </Select>
          </Field>
          <Field htmlFor="f-posted" label={labels.postedAt}>
            <Input id="f-posted" type="date" value={values.postedAt} onChange={(e) => set('postedAt', e.target.value)} />
          </Field>
          <Field htmlFor="f-remote" label={labels.remoteFromCountry}>
            <Select id="f-remote" value={values.remoteFromCountry} onChange={(e) => set('remoteFromCountry', e.target.value as typeof values.remoteFromCountry)}>
              <option value="">Sin dato</option>
              <option value="yes">Sí</option>
              <option value="no">No</option>
            </Select>
          </Field>
          <Field htmlFor="f-remote-note" label={labels.remoteNote} className="sm:col-span-2">
            <Input id="f-remote-note" value={values.remoteNote} onChange={(e) => set('remoteNote', e.target.value)} autoComplete="off" />
          </Field>
        </div>

        <fieldset className="rounded-md border border-line p-3">
          <legend className="px-1 text-[13px] font-medium text-ink-soft">{labels.contractModes}</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {Object.entries(CONTRACT_MODE_LABELS).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-accent"
                  checked={values.contractModes.includes(key)}
                  onChange={(e) => set('contractModes', e.target.checked ? [...values.contractModes, key] : values.contractModes.filter((m) => m !== key))}
                />
                {label}
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-ink-faint">Sin ninguna marcada se guarda como «sin dato».</p>
        </fieldset>

        <fieldset className="rounded-md border border-line p-3">
          <legend className="px-1 text-[13px] font-medium text-ink-soft">Salario</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field htmlFor="f-min" label={labels.salaryMin}>
              <Input id="f-min" inputMode="numeric" value={values.salaryMin} onChange={(e) => set('salaryMin', e.target.value)} />
            </Field>
            <Field htmlFor="f-max" label={labels.salaryMax}>
              <Input id="f-max" inputMode="numeric" value={values.salaryMax} onChange={(e) => set('salaryMax', e.target.value)} />
            </Field>
            <Field htmlFor="f-currency" label={labels.salaryCurrency}>
              <Select id="f-currency" value={values.salaryCurrency.toUpperCase()} onChange={(e) => set('salaryCurrency', e.target.value)}>
                <option value="">Sin dato</option>
                {currencyOptions.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field htmlFor="f-period" label={labels.salaryPeriod}>
              <Select id="f-period" value={values.salaryPeriod} onChange={(e) => set('salaryPeriod', e.target.value as typeof values.salaryPeriod)}>
                <option value="">Sin dato</option>
                {Object.entries(SALARY_PERIOD_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </Field>
            <Field htmlFor="f-type" label={labels.salaryType}>
              <Select id="f-type" value={values.salaryType} onChange={(e) => set('salaryType', e.target.value as typeof values.salaryType)}>
                <option value="">Sin dato</option>
                {Object.entries(SALARY_TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </Field>
            <div className="flex flex-col justify-end pb-2 text-sm">
              <span className="text-[13px] font-medium text-ink-soft">Calculado</span>
              <span className="font-semibold">{salaryLine(values, preview.salaryUsdMonth)}</span>
            </div>
          </div>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field htmlFor="f-seniority" label={labels.seniority}>
            <Input id="f-seniority" value={values.seniority} onChange={(e) => set('seniority', e.target.value)} autoComplete="off" />
          </Field>
          <Field htmlFor="f-role" label={labels.roleType}>
            <Input id="f-role" value={values.roleType} onChange={(e) => set('roleType', e.target.value)} autoComplete="off" />
          </Field>
          <Field htmlFor="f-skills" label={labels.requiredSkills} hint="Separadas por comas." className="sm:col-span-2">
            <Input id="f-skills" value={values.requiredSkills} onChange={(e) => set('requiredSkills', e.target.value)} autoComplete="off" />
          </Field>
          <Field htmlFor="f-description" label={labels.description} className="sm:col-span-2">
            <Textarea id="f-description" rows={4} value={values.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-accent" checked={values.verified} onChange={(e) => set('verified', e.target.checked)} />
            {labels.verified} en el sitio oficial
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-accent" checked={values.fraudFlag} onChange={(e) => set('fraudFlag', e.target.checked)} />
            {labels.fraudFlag}
          </label>
          <Field htmlFor="f-verified-url" label={labels.verifiedUrl} className="sm:col-span-2">
            <Input id="f-verified-url" type="url" value={values.verifiedUrl} onChange={(e) => set('verifiedUrl', e.target.value)} placeholder="https://" />
          </Field>
        </div>

        <Preview values={values} preview={preview} stale={stale} note={consequence(opportunity, preview.qualification)} />

        <FormError error={error} />
        {saved ? <p role="status" className="text-sm font-medium text-ok">Datos guardados. Resultado: {outcomeText(saved)}</p> : null}
        <div>
          <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar datos'}</Button>
        </div>
      </form>
    </Section>
  )
}
