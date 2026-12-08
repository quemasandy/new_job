'use client'

import { useState } from 'react'
import { saveSalaryAction } from '@/app/actions/profile'
import type { Profile } from '@/db/schema'
import { Field, Input } from '../ui/field'
import { Section } from '../opportunity/section'
import { SaveBar } from '../strategies/save-bar'
import { useSave } from '../strategies/use-save'

export function SalarySection({ profile }: { profile: Profile }) {
  const [target, setTarget] = useState(String(profile.targetSalaryUsdMonth))
  const [floor, setFloor] = useState(String(profile.floorSalaryUsdMonth))
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="salario" title="Salario">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveSalaryAction({ target, floor })) }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field htmlFor="sa-target" label="Meta (USD/mes)" hint="Lo que buscas ganar.">
            <Input id="sa-target" type="number" inputMode="numeric" min={1} step={1} value={target} onChange={(e) => setTarget(e.target.value)} required />
          </Field>
          <Field htmlFor="sa-floor" label="Piso (USD/mes)" hint="Por debajo de esto no aceptas.">
            <Input id="sa-floor" type="number" inputMode="numeric" min={1} step={1} value={floor} onChange={(e) => setFloor(e.target.value)} required />
          </Field>
        </div>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar salario" />
      </form>
    </Section>
  )
}
