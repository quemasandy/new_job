'use client'

import { useState } from 'react'
import { saveBasicAction } from '@/app/actions/profile'
import type { Profile } from '@/db/schema'
import { Field, Input, Select } from '../ui/field'
import { Section } from '../opportunity/section'
import { SaveBar } from '../strategies/save-bar'
import { useSave } from '../strategies/use-save'

const ENGLISH_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Nativo']

export function BasicSection({ profile }: { profile: Profile }) {
  const [v, setV] = useState({
    fullName: profile.fullName, location: profile.location, country: profile.country, englishLevel: profile.englishLevel,
  })
  const { error, pending, notice, save } = useSave()
  const levels = ENGLISH_LEVELS.includes(v.englishLevel) ? ENGLISH_LEVELS : [v.englishLevel, ...ENGLISH_LEVELS]
  return (
    <Section id="datos" title="Datos básicos">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveBasicAction(v)) }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field htmlFor="pf-name" label="Nombre completo">
            <Input id="pf-name" value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} autoComplete="name" />
          </Field>
          <Field htmlFor="pf-location" label="Ciudad" hint="Dónde vives.">
            <Input id="pf-location" value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} autoComplete="off" />
          </Field>
          <Field htmlFor="pf-country" label="País" hint="Lo usan las reglas de «Remoto desde tu país».">
            <Input id="pf-country" value={v.country} onChange={(e) => setV({ ...v, country: e.target.value })} autoComplete="off" />
          </Field>
          <Field htmlFor="pf-english" label="Nivel de inglés">
            <Select id="pf-english" value={v.englishLevel} onChange={(e) => setV({ ...v, englishLevel: e.target.value })}>
              {levels.map((l) => <option key={l} value={l}>{l}</option>)}
            </Select>
          </Field>
        </div>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar datos básicos" />
      </form>
    </Section>
  )
}
