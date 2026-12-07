'use client'

import { useState } from 'react'
import {
  saveAutonomyAction, saveCriteriaAction, saveScheduleAction, saveScoringAction, saveSourcesAction,
} from '@/app/actions/strategies'
import type { StrategyWithRules } from '@/db/repo/strategies'
import { CRITERION_LABELS, SCORE_CRITERIA } from '@/domain/qualification'
import { WEEKDAY_ORDER, weekdayShort } from '@/lib/format'
import { Field, Input, Select, Textarea } from '../ui/field'
import { Section } from '../opportunity/section'
import { SaveBar } from './save-bar'
import { StringList } from './string-list'
import { useSave } from './use-save'

export function CriteriaSection({ strategy }: { strategy: StrategyWithRules }) {
  const [text, setText] = useState(strategy.freeCriteria)
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="criterio" title="Criterio para el agente">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveCriteriaAction(strategy.id, { freeCriteria: text })) }}>
        <Field htmlFor="cr-text" label="Qué busca y qué evita el agente" hint="Texto libre; el agente lo lee junto con las reglas.">
          <Textarea id="cr-text" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar criterio" />
      </form>
    </Section>
  )
}

export function SourcesSection({ strategy }: { strategy: StrategyWithRules }) {
  const [sources, setSources] = useState(strategy.sources)
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="fuentes" title="Fuentes">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveSourcesAction(strategy.id, { sources })) }}>
        <StringList label="Fuente" items={sources} onChange={setSources} addLabel="Agregar fuente" idPrefix="fu" />
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar fuentes" />
      </form>
    </Section>
  )
}

export function ScheduleSection({ strategy }: { strategy: StrategyWithRules }) {
  const [days, setDays] = useState(strategy.schedule.days)
  const [time, setTime] = useState(strategy.schedule.time)
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="horario" title="Horario">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveScheduleAction(strategy.id, { days, time })) }}>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Días de búsqueda</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_ORDER.map((d) => (
              <label key={d} className="flex h-10 min-w-14 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-tint has-[:checked]:font-semibold has-[:checked]:text-accent-strong has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={days.includes(d)}
                  onChange={(e) => setDays(e.target.checked ? [...days, d] : days.filter((x) => x !== d))}
                />
                {weekdayShort(d)}
              </label>
            ))}
          </div>
        </fieldset>
        <Field htmlFor="ho-time" label="Hora (HH:mm)" className="w-36">
          <Input id="ho-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
        </Field>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar horario" />
      </form>
    </Section>
  )
}

export function AutonomySection({ strategy }: { strategy: StrategyWithRules }) {
  const [autoPrepare, setAutoPrepare] = useState(strategy.autonomy.autoPrepare)
  const [max, setMax] = useState(String(strategy.autonomy.maxPerRun))
  const [suggestions, setSuggestions] = useState(strategy.companySuggestions)
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="autonomia" title="Autonomía">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          save(() => saveAutonomyAction(strategy.id, { autoPrepare, maxPerRun: Number(max), companySuggestions: suggestions }))
        }}
      >
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={autoPrepare} onChange={(e) => setAutoPrepare(e.target.checked)} className="size-4 accent-accent" />
          Preparar candidaturas automáticamente
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field htmlFor="au-max" label="Tope por corrida" hint="De 0 a 50 candidaturas por corrida.">
            <Input id="au-max" type="number" inputMode="numeric" min={0} max={50} step={1} value={max} onChange={(e) => setMax(e.target.value)} required />
          </Field>
          <Field htmlFor="au-sug" label="Empresas nuevas">
            <Select id="au-sug" value={suggestions} onChange={(e) => setSuggestions(e.target.value as 'suggest' | 'auto')}>
              <option value="suggest">Sugerir para que apruebes</option>
              <option value="auto">Agregar solas</option>
            </Select>
          </Field>
        </div>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar autonomía" />
      </form>
    </Section>
  )
}

export function ScoringSection({ strategy }: { strategy: StrategyWithRules }) {
  const [weights, setWeights] = useState(() => Object.fromEntries(SCORE_CRITERIA.map((c) => [c, String(strategy.weights[c]).replace('.', ',')])) as Record<(typeof SCORE_CRITERIA)[number], string>)
  const [threshold, setThreshold] = useState(String(strategy.threshold))
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="puntaje" title="Puntaje">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveScoringAction(strategy.id, { weights, threshold })) }}>
        <div className="grid gap-3 sm:grid-cols-3">
          {SCORE_CRITERIA.map((c) => (
            <Field key={c} htmlFor={`pu-${c}`} label={`Peso: ${CRITERION_LABELS[c]}`}>
              <Input id={`pu-${c}`} inputMode="decimal" value={weights[c]} onChange={(e) => setWeights({ ...weights, [c]: e.target.value })} required autoComplete="off" />
            </Field>
          ))}
          <Field htmlFor="pu-threshold" label="Umbral (0 a 100)" hint="Por debajo se propone descartar.">
            <Input id="pu-threshold" inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} required autoComplete="off" />
          </Field>
        </div>
        <p className="text-xs text-ink-faint">Al menos un peso debe ser mayor que 0. Al guardar se reevalúan las oportunidades activas.</p>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar puntaje" />
      </form>
    </Section>
  )
}
