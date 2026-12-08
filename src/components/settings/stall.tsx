'use client'

import { useState } from 'react'
import { saveStallAction } from '@/app/actions/settings'
import type { StallDays } from '@/domain/today'
import { STAGE_LABELS } from '@/domain/pipeline'
import { SETTINGS_STAGES } from '@/lib/settings-schema'
import { Field, Input } from '../ui/field'
import { Section } from '../opportunity/section'
import { SaveBar } from '../strategies/save-bar'
import { useSave } from '../strategies/use-save'

export function StallSection({ stallDays }: { stallDays: StallDays }) {
  const [days, setDays] = useState(() => Object.fromEntries(SETTINGS_STAGES.map((s) => [s, String(stallDays[s])])) as Record<(typeof SETTINGS_STAGES)[number], string>)
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="estancado" title="Estancado">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveStallAction({ stallDays: days })) }}>
        <p className="text-sm text-ink-soft">Días sin movimiento en cada etapa antes de que una oportunidad aparezca como «Estancada» en Hoy.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SETTINGS_STAGES.map((s) => (
            <Field key={s} htmlFor={`st-${s}`} label={STAGE_LABELS[s]}>
              <Input id={`st-${s}`} type="number" inputMode="numeric" min={1} max={90} step={1} value={days[s]} onChange={(e) => setDays({ ...days, [s]: e.target.value })} required />
            </Field>
          ))}
        </div>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar días" />
      </form>
    </Section>
  )
}
