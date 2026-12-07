'use client'

import { useState } from 'react'
import { removeCompanyFromListAction, setCompanyListAction } from '@/app/actions/strategies'
import type { CompanyList } from '@/db/schema'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Field, Input, Select } from '../ui/field'
import { Section, Empty } from '../opportunity/section'
import { LIST_KEYS, LIST_LABELS, type ListKey } from '../companies/list-labels'
import { Notice } from './save-bar'
import { useSave } from './use-save'

export type ListEntry = CompanyList & { companyName: string }

export function CompaniesSection({
  strategyId, entries, companyNames,
}: { strategyId: number; entries: ListEntry[]; companyNames: string[] }) {
  const [name, setName] = useState('')
  const [list, setList] = useState<ListKey>('included')
  const { error, pending, notice, save, clearNotice } = useSave()

  return (
    <Section id="empresas" title="Empresas" count={entries.length}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-soft">
          Las listas deciden cómo las reglas ven a cada empresa. Al cambiarlas se reevalúan las oportunidades activas.
        </p>
        {entries.length === 0 ? <Empty>Esta estrategia no tiene empresas en listas.</Empty> : (
          <ul className="flex flex-col divide-y divide-line/60">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
                <span className="min-w-0 flex-1 basis-40 font-medium">
                  {e.companyName}
                  {e.status === 'suggested' ? <Badge tone="warn" className="ml-2">Sugerida</Badge> : null}
                </span>
                <Select
                  aria-label={`Lista de ${e.companyName}`}
                  value={e.list}
                  disabled={pending}
                  onChange={(ev) => save(() => setCompanyListAction(strategyId, { companyId: e.companyId }, ev.target.value as ListKey))}
                  className="w-40!"
                >
                  {LIST_KEYS.map((k) => <option key={k} value={k}>{LIST_LABELS[k]}</option>)}
                </Select>
                {e.status === 'suggested' ? (
                  <Button size="sm" variant="primary" disabled={pending} onClick={() => save(() => setCompanyListAction(strategyId, { companyId: e.companyId }, e.list))}>
                    Aceptar<span className="sr-only">&nbsp;{e.companyName}</span>
                  </Button>
                ) : null}
                <Button size="sm" disabled={pending} onClick={() => save(() => removeCompanyFromListAction(strategyId, e.companyId))}>
                  Quitar de la lista<span className="sr-only">&nbsp;{e.companyName}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex flex-wrap items-end gap-2 rounded-md border border-line p-3"
          onSubmit={(ev) => {
            ev.preventDefault()
            clearNotice()
            save(() => setCompanyListAction(strategyId, { newName: name }, list), () => setName(''))
          }}
        >
          <Field htmlFor="em-name" label="Agregar empresa" hint="Elige una existente o escribe un nombre nuevo.">
            <Input id="em-name" list="em-names" value={name} onChange={(e) => setName(e.target.value)} className="w-64!" required autoComplete="off" />
            <datalist id="em-names">{companyNames.map((n) => <option key={n} value={n} />)}</datalist>
          </Field>
          <Field htmlFor="em-list" label="Lista">
            <Select id="em-list" value={list} onChange={(e) => setList(e.target.value as ListKey)} className="w-40!">
              {LIST_KEYS.map((k) => <option key={k} value={k}>{LIST_LABELS[k]}</option>)}
            </Select>
          </Field>
          <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Agregando…' : 'Agregar a la lista'}</Button>
        </form>
        <Notice error={error} notice={notice} />
      </div>
    </Section>
  )
}
