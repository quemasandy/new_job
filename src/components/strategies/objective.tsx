'use client'

import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { saveObjectiveAction } from '@/app/actions/strategies'
import type { StrategyWithRules } from '@/db/repo/strategies'
import { PRIORITIES, PRIORITY_LABELS, type Priority } from '@/domain/pipeline'
import { Button } from '../ui/button'
import { Field, Input, Select, Textarea } from '../ui/field'
import { Section } from '../opportunity/section'
import { SaveBar } from './save-bar'
import { StringList } from './string-list'
import { useSave } from './use-save'

export function ObjectiveSection({ strategy }: { strategy: StrategyWithRules }) {
  const [name, setName] = useState(strategy.name)
  const [description, setDescription] = useState(strategy.description)
  const [roles, setRoles] = useState(strategy.goal.roles)
  const [industries, setIndustries] = useState(strategy.goal.industries)
  const [avoid, setAvoid] = useState(strategy.goal.avoidIndustries)
  const [planB, setPlanB] = useState(strategy.goal.planBNote)
  const { error, pending, notice, save } = useSave()

  return (
    <Section id="objetivo" title="Objetivo">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          save(() => saveObjectiveAction(strategy.id, { name, description, roles, industries, avoidIndustries: avoid, planBNote: planB }))
        }}
      >
        <Field htmlFor="ob-name" label="Nombre" required>
          <Input id="ob-name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="off" />
        </Field>
        <Field htmlFor="ob-desc" label="Descripción">
          <Textarea id="ob-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[13px] font-medium text-ink-soft">Roles objetivo</legend>
          {roles.map((r, i) => (
            <div key={i} className="flex flex-wrap gap-2 sm:flex-nowrap">
              <Input
                aria-label={`Rol ${i + 1}`}
                value={r.name}
                onChange={(e) => setRoles(roles.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                className="min-w-0 flex-1 basis-full sm:basis-auto"
                autoComplete="off"
              />
              <Select
                aria-label={`Prioridad del rol ${i + 1}`}
                value={r.priority}
                onChange={(e) => setRoles(roles.map((x, j) => (j === i ? { ...x, priority: e.target.value as Priority } : x)))}
                className="w-36!"
              >
                {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
              </Select>
              <Button variant="ghost" onClick={() => setRoles(roles.filter((_, j) => j !== i))} aria-label={`Quitar rol ${i + 1}`}>
                <X size={16} aria-hidden="true" />
              </Button>
            </div>
          ))}
          <div>
            <Button size="sm" onClick={() => setRoles([...roles, { name: '', priority: 'medium' }])}>
              <Plus size={14} aria-hidden="true" />Agregar rol
            </Button>
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <StringList label="Industrias" items={industries} onChange={setIndustries} addLabel="Agregar industria" idPrefix="ob-ind" />
          <StringList label="Industrias a evitar" items={avoid} onChange={setAvoid} addLabel="Agregar industria a evitar" idPrefix="ob-avoid" />
        </div>
        <Field htmlFor="ob-planb" label="Nota del plan B">
          <Textarea id="ob-planb" rows={2} value={planB} onChange={(e) => setPlanB(e.target.value)} />
        </Field>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar objetivo" />
      </form>
    </Section>
  )
}
