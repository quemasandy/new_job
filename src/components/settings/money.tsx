'use client'

import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { saveMoneyAction } from '@/app/actions/settings'
import { Button } from '../ui/button'
import { Field, Input } from '../ui/field'
import { Section } from '../opportunity/section'
import { useRun } from '../opportunity/use-run'
import { SaveBar } from '../strategies/save-bar'

type Row = { currency: string; rate: string }

export function MoneySection({ fxRates, hoursPerMonth }: { fxRates: Record<string, number>; hoursPerMonth: number }) {
  const [rows, setRows] = useState<Row[]>(() => Object.entries(fxRates).map(([currency, rate]) => ({ currency, rate: String(rate).replace('.', ',') })))
  const [hours, setHours] = useState(String(hoursPerMonth))
  const [notice, setNotice] = useState<string | null>(null)
  const { error, pending, run } = useRun()
  const edit = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  return (
    <Section id="dinero" title="Dinero">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          setNotice(null)
          run(() => saveMoneyAction({ fxRates: rows, hoursPerMonth: hours }), (r) => setNotice(
            r.recompute
              ? `Guardado. Se recalcularon ${r.recompute.updated} montos en USD/mes · ${r.recompute.wouldDiscard} quedarían descartadas (tienen un bloqueo para que confirmes)`
              : 'Guardado. Los montos en USD/mes ya estaban al día.',
          ))
        }}
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[13px] font-medium text-ink-soft">Tipos de cambio a USD</legend>
          {rows.length === 0 ? <p className="text-sm text-ink-faint">Sin tipos de cambio. Los salarios en otra moneda quedan sin monto en USD hasta que agregues uno.</p> : null}
          {rows.map((row, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
              <span>1</span>
              <div className="w-24"><Input aria-label={`Moneda ${i + 1}`} value={row.currency} onChange={(e) => edit(i, { currency: e.target.value.toUpperCase() })} maxLength={3} placeholder="EUR" className="uppercase" autoComplete="off" /></div>
              <span>=</span>
              <div className="w-28"><Input aria-label={`Tipo de cambio ${i + 1}`} inputMode="decimal" value={row.rate} onChange={(e) => edit(i, { rate: e.target.value })} placeholder="1,08" autoComplete="off" /></div>
              <span>USD</span>
              <Button variant="ghost" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Quitar tipo de cambio ${i + 1}`}><X size={16} aria-hidden="true" /></Button>
            </div>
          ))}
          <div><Button size="sm" onClick={() => setRows([...rows, { currency: '', rate: '' }])}><Plus size={14} aria-hidden="true" />Agregar moneda</Button></div>
        </fieldset>
        <Field htmlFor="di-hours" label="Horas por mes" hint="Convierte salarios por hora a mensuales. De 1 a 744." className="max-w-xs">
          <Input id="di-hours" type="number" inputMode="numeric" min={1} max={744} step={1} value={hours} onChange={(e) => setHours(e.target.value)} required />
        </Field>
        <p className="text-xs text-ink-faint">Al guardar un cambio se recalculan los montos en USD/mes de las oportunidades y ofertas, y se reevalúan las activas en Descubierta y Calificada.</p>
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar dinero" />
      </form>
    </Section>
  )
}
