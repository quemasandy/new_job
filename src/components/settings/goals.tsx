'use client'

import { useState } from 'react'
import { saveGoalsAction } from '@/app/actions/settings'
import { Field, Input } from '../ui/field'
import { Section } from '../opportunity/section'
import { SaveBar } from '../strategies/save-bar'
import { useSave } from '../strategies/use-save'

export function GoalsSection({
  weeklyApplicationsGoal, baselineInterviewsPerWeek, baselineAppliedToScreening,
}: { weeklyApplicationsGoal: number; baselineInterviewsPerWeek: number | null; baselineAppliedToScreening: number | null }) {
  const [weekly, setWeekly] = useState(String(weeklyApplicationsGoal))
  const [interviews, setInterviews] = useState(baselineInterviewsPerWeek === null ? '' : String(baselineInterviewsPerWeek))
  const [screening, setScreening] = useState(baselineAppliedToScreening === null ? '' : String(baselineAppliedToScreening))
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="metas" title="Metas y línea base">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          save(() => saveGoalsAction({ weeklyApplicationsGoal: weekly, baselineInterviewsPerWeek: interviews, baselineAppliedToScreening: screening }))
        }}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Field htmlFor="me-weekly" label="Postulaciones por semana" hint="Tu meta semanal.">
            <Input id="me-weekly" type="number" inputMode="numeric" min={1} max={200} step={1} value={weekly} onChange={(e) => setWeekly(e.target.value)} required />
          </Field>
          <Field htmlFor="me-interviews" label="Entrevistas por semana (línea base)" hint="Cómo estabas antes. Déjalo vacío si no lo sabes.">
            <Input id="me-interviews" type="number" inputMode="numeric" min={0} max={100} step={1} value={interviews} onChange={(e) => setInterviews(e.target.value)} />
          </Field>
          <Field htmlFor="me-screening" label="De postulada a screening, % (línea base)" hint="De 0 a 100. Vacío si no lo sabes.">
            <Input id="me-screening" type="number" inputMode="numeric" min={0} max={100} step={1} value={screening} onChange={(e) => setScreening(e.target.value)} />
          </Field>
        </div>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar metas" />
      </form>
    </Section>
  )
}
