'use client'

import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { saveRuleAction } from '@/app/actions/strategies'
import {
  EFFECTS, EFFECT_LABELS, FIELD_KINDS, FIELD_LABELS, OPERATOR_LABELS, RULE_FIELDS, VALUE_LABELS,
  describeRule, operatorsFor, type Condition, type Effect, type OnMissing, type Operator, type Rule, type RuleField,
} from '@/domain/rules'
import { defaultOnMissing, parseDecimal } from '@/lib/rule-schema'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { Field, Input, Select, Textarea } from '../ui/field'
import { FormError } from '../opportunity/section'
import { useSave } from './use-save'

type Draft = { field: RuleField; operator: Operator; value: string | string[] }

const VALUELESS: Operator[] = ['is_true', 'is_false']
const isMany = (op: Operator) => op === 'in' || op === 'not_in' || op === 'any_in' || op === 'none_in'

function toDraft(c: Condition): Draft {
  const many = isMany(c.operator)
  const kind = FIELD_KINDS[c.field]
  const v = c.value
  if (v === undefined) return { field: c.field, operator: c.operator, value: many && kind !== 'text' ? [] : '' }
  if (kind === 'text' && many) return { field: c.field, operator: c.operator, value: [v].flat().join(', ') }
  if (many) return { field: c.field, operator: c.operator, value: Array.isArray(v) ? v.map(String) : [String(v)] }
  return { field: c.field, operator: c.operator, value: String(Array.isArray(v) ? v[0] : v).replace('.', ',') }
}

function emptyDraft(field: RuleField): Draft {
  const operator = operatorsFor(field)[0]
  return { field, operator, value: isMany(operator) && FIELD_KINDS[field] !== 'text' ? [] : '' }
}

/** Looks like the value the user typed, even when it does not parse yet, for the live preview. */
function previewCondition(d: Draft): Condition {
  if (VALUELESS.includes(d.operator)) return { field: d.field, operator: d.operator }
  const kind = FIELD_KINDS[d.field]
  if (kind === 'number') return { field: d.field, operator: d.operator, value: parseDecimal(String(d.value)) ?? String(d.value) }
  const value = Array.isArray(d.value) ? d.value : d.value.trim()
  return { field: d.field, operator: d.operator, value: kind === 'text' && isMany(d.operator) && typeof value === 'string' ? value.split(',').map((s) => s.trim()).filter(Boolean) : value }
}

function ValueInput({ id, draft, onChange }: { id: string; draft: Draft; onChange: (v: string | string[]) => void }) {
  const kind = FIELD_KINDS[draft.field]
  const options = Object.entries(VALUE_LABELS[draft.field] ?? {})
  if (VALUELESS.includes(draft.operator)) return <p className="flex h-10 items-center text-sm text-ink-faint">Sin valor</p>
  if (kind === 'number') {
    return <Input id={id} aria-label="Valor" inputMode="decimal" value={String(draft.value)} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
  }
  if ((kind === 'enum' || kind === 'list') && !isMany(draft.operator)) {
    return (
      <Select id={id} aria-label="Valor" value={String(draft.value)} onChange={(e) => onChange(e.target.value)}>
        <option value="">Elige un valor</option>
        {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </Select>
    )
  }
  if (kind === 'enum' || kind === 'list') {
    const checked = Array.isArray(draft.value) ? draft.value : []
    return (
      <div role="group" aria-label="Valores" className="flex flex-wrap gap-x-4 gap-y-1.5 py-1.5">
        {options.map(([k, l]) => (
          <label key={k} className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={checked.includes(k)}
              onChange={(e) => onChange(e.target.checked ? [...checked, k] : checked.filter((x) => x !== k))}
            />
            {l}
          </label>
        ))}
      </div>
    )
  }
  return (
    <Input
      id={id}
      aria-label="Valor"
      value={String(draft.value)}
      onChange={(e) => onChange(e.target.value)}
      placeholder={isMany(draft.operator) ? 'Separa con comas' : undefined}
      autoComplete="off"
    />
  )
}

/** Add (rule null) or edit a rule: conditions joined by "y", effect, points, note and the missing-data policy. */
export function RuleDialog({ strategyId, rule, onClose, onSaved }: { strategyId: number; rule: Rule | null; onClose: () => void; onSaved: (notice: string) => void }) {
  const [conditions, setConditions] = useState<Draft[]>(() => (rule ? rule.conditions.map(toDraft) : [emptyDraft('days_since_posted')]))
  const [effect, setEffect] = useState<Effect>(rule?.effect ?? 'discard')
  const [points, setPoints] = useState(rule?.points === undefined ? '' : String(rule.points))
  const [note, setNote] = useState(rule?.note ?? '')
  const [enabled] = useState(rule?.enabled ?? true)
  const [missing, setMissing] = useState<OnMissing | null>(rule?.onMissing ?? null)
  const { error, pending, save } = useSave()

  const fields = conditions.map((c) => c.field)
  const onMissing = missing ?? defaultOnMissing(fields)
  const setCond = (i: number, patch: Partial<Draft>) => setConditions(conditions.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const previewPoints = parseDecimal(points) ?? 0
  const preview = conditions.length === 0 ? null : describeRule({
    conditions: conditions.map(previewCondition), effect, points: effect === 'points' ? previewPoints : undefined,
  })

  return (
    <Dialog open onClose={onClose} title={rule ? 'Editar regla' : 'Nueva regla'} wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          save(
            () => saveRuleAction(strategyId, rule?.id ?? null, {
              conditions: conditions.map((c) => ({ field: c.field, operator: c.operator, value: c.value })),
              effect, points: effect === 'points' ? points : null, note, enabled, onMissing,
            }),
            (text) => { onSaved(text); onClose() },
          )
        }}
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[13px] font-medium text-ink-soft">Condiciones</legend>
          {conditions.length === 0 ? <p className="text-sm text-ink-faint">Agrega al menos una condición.</p> : null}
          {conditions.map((c, i) => (
            <div key={i} className="flex flex-col gap-1.5">
              {i > 0 ? <span className="text-xs font-medium text-ink-faint">y</span> : null}
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto]">
                <Select
                  aria-label={`Campo de la condición ${i + 1}`}
                  value={c.field}
                  onChange={(e) => setCond(i, emptyDraft(e.target.value as RuleField))}
                  className="col-span-1"
                >
                  {RULE_FIELDS.map((f) => <option key={f} value={f}>{FIELD_LABELS[f]}</option>)}
                </Select>
                <Button variant="ghost" onClick={() => setConditions(conditions.filter((_, j) => j !== i))} aria-label={`Quitar condición ${i + 1}`} className="sm:order-last">
                  <X size={16} aria-hidden="true" />
                </Button>
                <Select
                  aria-label={`Operador de la condición ${i + 1}`}
                  value={c.operator}
                  onChange={(e) => {
                    const operator = e.target.value as Operator
                    const kind = FIELD_KINDS[c.field]
                    const listy = (kind === 'enum' || kind === 'list') && isMany(operator)
                    setCond(i, { operator, value: listy ? (Array.isArray(c.value) ? c.value : []) : Array.isArray(c.value) ? (c.value[0] ?? '') : c.value })
                  }}
                >
                  {operatorsFor(c.field).map((o) => <option key={o} value={o}>{OPERATOR_LABELS[o]}</option>)}
                </Select>
                <div className="col-span-2 sm:col-span-1">
                  <ValueInput id={`rd-value-${i}`} draft={c} onChange={(value) => setCond(i, { value })} />
                </div>
              </div>
            </div>
          ))}
          <div>
            <Button size="sm" onClick={() => setConditions([...conditions, emptyDraft('days_since_posted')])}>
              <Plus size={14} aria-hidden="true" />Agregar condición
            </Button>
          </div>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field htmlFor="rd-effect" label="Entonces">
            <Select id="rd-effect" value={effect} onChange={(e) => setEffect(e.target.value as Effect)}>
              {EFFECTS.map((x) => <option key={x} value={x}>{EFFECT_LABELS[x]}</option>)}
            </Select>
          </Field>
          {effect === 'points' ? (
            <Field htmlFor="rd-points" label="Puntos" hint="Entero distinto de 0; puede ser negativo.">
              <Input id="rd-points" inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value)} autoComplete="off" />
            </Field>
          ) : null}
          <Field htmlFor="rd-missing" label="Si falta el dato" className={effect === 'points' ? 'sm:col-span-2' : ''}>
            <Select id="rd-missing" value={onMissing} onChange={(e) => setMissing(e.target.value as OnMissing)}>
              <option value="block">Bloquear (Por validar)</option>
              <option value="skip">Ignorar la regla</option>
            </Select>
          </Field>
        </div>
        <Field htmlFor="rd-note" label="Nota" hint="Se muestra en vez de la descripción cuando la regla se cumple.">
          <Textarea id="rd-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>

        <p aria-live="polite" className="rounded-md bg-sunken px-3 py-2 text-sm">
          <span className="text-ink-faint">Vista previa: </span>
          <span className="font-medium">{preview ?? 'Sin condiciones'}</span>
        </p>
        <FormError error={error} />
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar regla'}</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}
