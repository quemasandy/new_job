'use client'

import { useState } from 'react'
import { saveCadenceAction } from '@/app/actions/settings'
import { Field, Input } from '../ui/field'
import { Section } from '../opportunity/section'
import { SaveBar } from '../strategies/save-bar'
import { useSave } from '../strategies/use-save'

export function FollowUpSection({ cadence }: { cadence: number[] }) {
  const [text, setText] = useState(cadence.join(', '))
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="seguimiento" title="Seguimiento">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveCadenceAction({ cadence: text })) }}>
        <Field
          htmlFor="se-cadence"
          label="Días entre seguimientos"
          hint="Después de postular, el sistema crea una tarea de seguimiento a estos días. De 1 a 60, separados por comas."
          className="max-w-sm"
        >
          <Input id="se-cadence" value={text} onChange={(e) => setText(e.target.value)} placeholder="5, 7" inputMode="numeric" autoComplete="off" required />
        </Field>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar seguimiento" />
      </form>
    </Section>
  )
}
