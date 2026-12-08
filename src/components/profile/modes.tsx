'use client'

import { useState } from 'react'
import { saveModesAction } from '@/app/actions/profile'
import type { Profile } from '@/db/schema'
import { VALUE_LABELS } from '@/domain/rules'
import { Section } from '../opportunity/section'
import { SaveBar } from '../strategies/save-bar'
import { useSave } from '../strategies/use-save'

const MODES = Object.entries(VALUE_LABELS.contract_modes ?? {})

export function ModesSection({ profile }: { profile: Profile }) {
  const [modes, setModes] = useState(profile.contractModes)
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="modalidades" title="Modalidades">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveModesAction({ contractModes: modes as ('direct' | 'contractor' | 'eor')[] })) }}>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Formas de contratación que aceptas</legend>
          <div className="flex flex-wrap gap-2">
            {MODES.map(([value, label]) => (
              <label key={value} className="flex h-10 cursor-pointer items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-tint has-[:checked]:font-semibold has-[:checked]:text-accent-strong has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={modes.includes(value)}
                  onChange={(e) => setModes(e.target.checked ? [...modes, value] : modes.filter((m) => m !== value))}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar modalidades" />
      </form>
    </Section>
  )
}
