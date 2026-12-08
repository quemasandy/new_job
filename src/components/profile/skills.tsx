'use client'

import { Pencil, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { removeSkillAction, saveSkillAction } from '@/app/actions/profile'
import type { Skill } from '@/db/schema'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Field, Input, Select } from '../ui/field'
import { Empty, FormError, Section } from '../opportunity/section'
import { useRun } from '../opportunity/use-run'

const LEVEL_LABELS = { have: 'Tengo', learning: 'Aprendiendo' } as const

function SkillRow({ skill, onEdit }: { skill: Skill; onEdit: () => void }) {
  const { error, pending, run } = useRun()
  return (
    <li className="flex flex-col py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-sm font-medium">{skill.name}</span>
        <Badge tone={skill.level === 'have' ? 'success' : 'info'}>{LEVEL_LABELS[skill.level]}</Badge>
        {skill.years !== null ? <span className="text-xs text-ink-faint">{skill.years} {skill.years === 1 ? 'año' : 'años'}</span> : null}
        <span className="ml-auto flex gap-1">
          <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Editar habilidad: ${skill.name}`}><Pencil size={15} aria-hidden="true" />Editar</Button>
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => removeSkillAction(skill.id))} aria-label={`Quitar habilidad: ${skill.name}`}>
            <X size={16} aria-hidden="true" />
          </Button>
        </span>
      </div>
      <FormError error={error} />
    </li>
  )
}

function SkillForm({ skill, onDone }: { skill: Skill | null; onDone: () => void }) {
  const [name, setName] = useState(skill?.name ?? '')
  const [level, setLevel] = useState<Skill['level']>(skill?.level ?? 'have')
  const [years, setYears] = useState(skill?.years === null || skill === null ? '' : String(skill.years))
  const { error, pending, run } = useRun()

  function submit(e: FormEvent) {
    e.preventDefault()
    run(() => saveSkillAction(skill?.id ?? null, { name, level, years }), () => {
      setName(''); setYears(''); setLevel('have'); onDone()
    })
  }
  return (
    <form onSubmit={submit} className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_7rem]">
        <Field htmlFor="sk-name" label={skill ? 'Editar habilidad' : 'Nueva habilidad'} required>
          <Input id="sk-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej.: PostgreSQL" autoComplete="off" required />
        </Field>
        <Field htmlFor="sk-level" label="Nivel">
          <Select id="sk-level" value={level} onChange={(e) => setLevel(e.target.value as Skill['level'])}>
            <option value="have">Tengo</option>
            <option value="learning">Aprendiendo</option>
          </Select>
        </Field>
        <Field htmlFor="sk-years" label="Años">
          <Input id="sk-years" type="number" inputMode="numeric" min={0} max={60} step={1} value={years} onChange={(e) => setYears(e.target.value)} />
        </Field>
      </div>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{skill ? 'Guardar habilidad' : 'Agregar habilidad'}</Button>
        {skill ? <Button onClick={onDone}>Cancelar</Button> : null}
      </div>
    </form>
  )
}

export function SkillsSection({ skills }: { skills: Skill[] }) {
  const [editing, setEditing] = useState<Skill | null>(null)
  return (
    <Section id="habilidades" title="Habilidades" count={skills.length}>
      {skills.length === 0
        ? <Empty>Aún no listas habilidades. Agrega las que tienes y las que estás aprendiendo.</Empty>
        : <ul className="divide-y divide-line">{skills.map((s) => <SkillRow key={s.id} skill={s} onEdit={() => setEditing(s)} />)}</ul>}
      <SkillForm key={editing?.id ?? 'new'} skill={editing} onDone={() => setEditing(null)} />
    </Section>
  )
}
