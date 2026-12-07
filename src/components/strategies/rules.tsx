'use client'

import { ArrowDown, ArrowUp, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { moveRuleAction, reevaluateStrategyAction, removeRuleAction, setRuleEnabledAction } from '@/app/actions/strategies'
import type { Effect, Rule } from '@/domain/rules'
import { EFFECT_LABELS, describeRule } from '@/domain/rules'
import { Badge, type BadgeTone } from '../ui/badge'
import { Button } from '../ui/button'
import { Empty, Section } from '../opportunity/section'
import { Notice } from './save-bar'
import { RuleDialog } from './rule-dialog'
import { useSave } from './use-save'

const EFFECT_TONES: Record<Effect, BadgeTone> = {
  discard: 'danger',
  needs_validation: 'warn',
  requires_approval: 'warn',
  alert: 'warn',
  points: 'info',
  low_priority: 'neutral',
  plan_b: 'neutral',
  ready_without_asking: 'success',
}

export function RulesSection({ strategyId, rules }: { strategyId: number; rules: Rule[] }) {
  const [editing, setEditing] = useState<Rule | 'new' | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const { error, pending, notice, save } = useSave()

  const act = (action: Parameters<typeof save>[0], then?: () => void, prefix?: string) => { setSaved(null); save(action, then, prefix) }

  return (
    <Section
      id="reglas"
      title="Reglas"
      count={rules.length}
      action={<Button variant="primary" size="sm" onClick={() => { setSaved(null); setEditing('new') }}><Plus size={14} aria-hidden="true" />Agregar regla</Button>}
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-soft">
          Cada regla se evalúa en orden. Los cambios reevalúan las oportunidades activas, pero nunca las cierran: si una regla
          las descartaría, quedan con un bloqueo para que confirmes.
        </p>
        {rules.length === 0 ? <Empty>Sin reglas. Agrega la primera con «Agregar regla».</Empty> : (
          <ol className="flex flex-col divide-y divide-line/60 rounded-md border border-line">
            {rules.map((r, i) => (
              <li key={r.id} className={`flex flex-col gap-2 px-3 py-2.5 ${r.enabled ? '' : 'bg-sunken/50'}`}>
                <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
                  <p className={`min-w-0 flex-1 basis-60 text-sm font-medium ${r.enabled ? '' : 'text-ink-faint line-through decoration-1'}`}>
                    {describeRule(r)}
                  </p>
                  <Badge tone={EFFECT_TONES[r.effect]}>{EFFECT_LABELS[r.effect]}</Badge>
                  {r.onMissing === 'block' ? <Badge>Bloquea si falta el dato</Badge> : null}
                </div>
                {r.note ? <p className="text-sm text-ink-soft">{r.note}</p> : null}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="mr-1 flex items-center gap-1.5 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-accent"
                      checked={r.enabled}
                      disabled={pending}
                      onChange={(e) => act(() => setRuleEnabledAction(strategyId, r.id, e.target.checked))}
                    />
                    Activa
                  </label>
                  <Button size="sm" disabled={pending || i === 0} onClick={() => act(() => moveRuleAction(strategyId, r.id, i - 1))} aria-label={`Subir la regla ${i + 1}`}>
                    <ArrowUp size={14} aria-hidden="true" />Subir
                  </Button>
                  <Button size="sm" disabled={pending || i === rules.length - 1} onClick={() => act(() => moveRuleAction(strategyId, r.id, i + 1))} aria-label={`Bajar la regla ${i + 1}`}>
                    <ArrowDown size={14} aria-hidden="true" />Bajar
                  </Button>
                  <Button size="sm" onClick={() => { setSaved(null); setEditing(r) }} aria-label={`Editar la regla ${i + 1}`}>
                    <Pencil size={14} aria-hidden="true" />Editar
                  </Button>
                  {confirming === r.id ? (
                    <span className="flex items-center gap-2 text-sm">
                      <span>¿Quitar esta regla?</span>
                      <Button size="sm" variant="danger" disabled={pending} onClick={() => act(() => removeRuleAction(strategyId, r.id), () => setConfirming(null))}>Sí, quitar</Button>
                      <Button size="sm" onClick={() => setConfirming(null)}>Cancelar</Button>
                    </span>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setConfirming(r.id)} aria-label={`Quitar la regla ${i + 1}`}>Quitar regla</Button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={pending} onClick={() => act(() => reevaluateStrategyAction(strategyId), undefined, '')}>
            {pending ? 'Aplicando…' : 'Aplicar a leads activos'}
          </Button>
        </div>
        <Notice error={error} notice={saved ?? notice} />
      </div>
      {editing !== null ? (
        <RuleDialog
          key={editing === 'new' ? 'new' : editing.id}
          strategyId={strategyId}
          rule={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={setSaved}
        />
      ) : null}
    </Section>
  )
}
