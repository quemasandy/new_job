'use client'

import { useState } from 'react'
import { setScoresAction } from '@/app/actions/opportunity-detail'
import { CRITERION_LABELS, SCORE_CRITERIA, type SubScores, type Weights } from '@/domain/qualification'
import { Button } from '../ui/button'
import { Field, Input } from '../ui/field'
import { FormError, Section } from './section'
import { useRun } from './use-run'

type Draft = Record<(typeof SCORE_CRITERIA)[number], { score: string; reason: string }>

export function ScoresSection({
  opportunityId, subScores, score, weights, threshold,
}: { opportunityId: number; subScores: SubScores | null; score: number | null; weights: Weights; threshold: number }) {
  const [draft, setDraft] = useState<Draft>(() => Object.fromEntries(SCORE_CRITERIA.map((c) => [
    c, { score: subScores?.[c].score.toString() ?? '', reason: subScores?.[c].reason ?? '' },
  ])) as Draft)
  const [saved, setSaved] = useState(false)
  const { error, setError, pending, run } = useRun()

  function change(c: keyof Draft, patch: Partial<Draft[keyof Draft]>) {
    setDraft((d) => ({ ...d, [c]: { ...d[c], ...patch } }))
    setSaved(false)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const incomplete = SCORE_CRITERIA.find((c) => draft[c].score.trim() === '')
    if (incomplete) return setError(`Escribe el puntaje de ${CRITERION_LABELS[incomplete]}`)
    const scores = Object.fromEntries(SCORE_CRITERIA.map((c) => [c, { score: Number(draft[c].score), reason: draft[c].reason }])) as SubScores
    run(() => setScoresAction(opportunityId, scores), () => setSaved(true))
  }

  return (
    <Section id="puntaje" title="Puntaje">
      <p className="mb-3 text-sm text-ink-soft">
        {score !== null ? <>Puntaje total <strong className="text-ink">{score}</strong></> : 'Sin puntaje todavía'} · Umbral {threshold}
        <br />
        Pesos: {SCORE_CRITERIA.map((c) => `${CRITERION_LABELS[c]} ${weights[c]}`).join(' · ')}
      </p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        {SCORE_CRITERIA.map((c) => (
          <div key={c} className="grid gap-2 sm:grid-cols-[7rem_1fr]">
            <Field htmlFor={`score-${c}`} label={CRITERION_LABELS[c]} required>
              <Input
                id={`score-${c}`} type="number" min={0} max={100} step={1} inputMode="numeric"
                value={draft[c].score} onChange={(e) => change(c, { score: e.target.value })}
              />
            </Field>
            <Field htmlFor={`reason-${c}`} label="Razón" required>
              <Input id={`reason-${c}`} aria-label={`Razón de ${CRITERION_LABELS[c]}`} value={draft[c].reason} onChange={(e) => change(c, { reason: e.target.value })} autoComplete="off" />
            </Field>
          </div>
        ))}
        <FormError error={error} />
        {saved ? <p role="status" className="text-sm font-medium text-ok">Puntaje guardado.</p> : null}
        <div><Button type="submit" variant="primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar puntaje'}</Button></div>
      </form>
    </Section>
  )
}
