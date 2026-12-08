'use client'

import { useState } from 'react'
import { saveAssigneesAction } from '@/app/actions/settings'
import type { Assignee, Stage } from '@/domain/pipeline'
import { STAGE_LABELS } from '@/domain/pipeline'
import { SETTINGS_STAGES } from '@/lib/settings-schema'
import { Field, Select } from '../ui/field'
import { Section } from '../opportunity/section'
import { SaveBar } from '../strategies/save-bar'
import { useSave } from '../strategies/use-save'

export function AssigneesSection({ stageAssignees }: { stageAssignees: Partial<Record<Stage, Assignee>> }) {
  const [owners, setOwners] = useState(() => Object.fromEntries(SETTINGS_STAGES.map((s) => [s, stageAssignees[s] ?? 'me'])) as Record<(typeof SETTINGS_STAGES)[number], Assignee>)
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="responsable" title="Responsable por etapa">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveAssigneesAction({ stageAssignees: owners })) }}>
        <p className="text-sm text-ink-soft">Quién hace la tarea que se crea al entrar una oportunidad en cada etapa.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SETTINGS_STAGES.map((s) => (
            <Field key={s} htmlFor={`rs-${s}`} label={STAGE_LABELS[s]}>
              <Select id={`rs-${s}`} value={owners[s]} onChange={(e) => setOwners({ ...owners, [s]: e.target.value as Assignee })}>
                <option value="me">Yo</option>
                <option value="agent">Agente</option>
              </Select>
            </Field>
          ))}
        </div>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar responsables" />
      </form>
    </Section>
  )
}
