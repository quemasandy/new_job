'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Copy } from 'lucide-react'
import { useState } from 'react'
import { createFromTemplateAction, duplicateStrategyAction, setStrategyActiveAction } from '@/app/actions/strategies'
import type { Strategy } from '@/db/schema'
import { STRATEGY_TEMPLATES } from '@/domain/strategy-templates'
import { formatSchedule } from '@/lib/format'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Field, Select } from '../ui/field'
import { Empty, FormError } from '../opportunity/section'
import { useRun } from '../opportunity/use-run'

export type StrategyRow = Strategy & { ruleCount: number; activeOpportunities: number }

function NewFromTemplate() {
  const router = useRouter()
  const [name, setName] = useState(STRATEGY_TEMPLATES[0].name)
  const { error, pending, run } = useRun()
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => { e.preventDefault(); run(() => createFromTemplateAction(name), (r) => router.push(`/estrategias/${r.id}`)) }}
    >
      <Field htmlFor="tpl" label="Plantilla">
        <Select id="tpl" value={name} onChange={(e) => setName(e.target.value)} className="w-64!">
          {STRATEGY_TEMPLATES.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
        </Select>
      </Field>
      <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Creando…' : 'Nueva desde plantilla'}</Button>
      <FormError error={error} />
    </form>
  )
}

export function StrategyList({ rows }: { rows: StrategyRow[] }) {
  const router = useRouter()
  const { error, pending, run } = useRun()
  return (
    <div className="flex flex-col gap-4">
      <NewFromTemplate />
      <FormError error={error} />
      {rows.length === 0 ? <Empty>Sin estrategias. Crea una desde una plantilla.</Empty> : (
        <div className="relative overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
            <caption className="sr-only">Estrategias</caption>
            <thead>
              <tr className="border-b border-line bg-sunken/60 text-[13px] text-ink-soft">
                <th scope="col" className="px-3 py-2 font-medium">Estrategia</th>
                <th scope="col" className="px-3 py-2 font-medium">Estado</th>
                <th scope="col" className="px-3 py-2 font-medium">Horario</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Reglas</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Leads activos</th>
                <th scope="col" className="px-3 py-2"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-b border-line/60 align-middle last:border-0">
                  <th scope="row" className="px-3 py-2.5 font-medium">
                    <Link href={`/estrategias/${s.id}`} className="text-accent underline-offset-2 hover:underline">{s.name}</Link>
                  </th>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <Badge tone={s.active ? 'success' : 'neutral'}>{s.active ? 'Activa' : 'Pausada'}</Badge>
                      <Button
                        size="sm"
                        disabled={pending}
                        onClick={() => run(() => setStrategyActiveAction(s.id, !s.active))}
                        aria-label={`${s.active ? 'Pausar' : 'Activar'} ${s.name}`}
                      >
                        {s.active ? 'Pausar' : 'Activar'}
                      </Button>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{formatSchedule(s.schedule)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{s.ruleCount}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{s.activeOpportunities}</td>
                  <td className="px-3 py-2 text-right">
                    <Button
                      size="sm"
                      disabled={pending}
                      onClick={() => run(() => duplicateStrategyAction(s.id), (r) => router.push(`/estrategias/${r.id}`))}
                      aria-label={`Duplicar ${s.name}`}
                    >
                      <Copy size={14} aria-hidden="true" />Duplicar
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
