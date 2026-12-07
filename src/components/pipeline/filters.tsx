'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { KIND_LABELS, OPPORTUNITY_KINDS, PRIORITIES, PRIORITY_LABELS } from '@/domain/pipeline'
import { Field, Select } from '../ui/field'

/** Filters live in the URL: every change navigates, so back/forward and reload keep them. */
export function Filters({ strategies }: { strategies: { id: number; name: string }[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const archived = params.get('archivo') === '1'

  function href(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k)
      else next.set(k, v)
    }
    const qs = next.toString()
    return qs ? `${pathname}?${qs}` : pathname
  }

  const set = (key: string, value: string | null) => router.push(href({ [key]: value }))
  const tab = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm ${active ? 'bg-accent-tint font-semibold text-accent-strong' : 'text-ink-soft hover:bg-sunken'}`

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Vista del pipeline" className="flex gap-1">
        <Link href={href({ archivo: null })} aria-current={archived ? undefined : 'page'} className={tab(!archived)}>Tablero</Link>
        <Link href={href({ archivo: '1' })} aria-current={archived ? 'page' : undefined} className={tab(archived)}>Archivo</Link>
      </nav>
      <div className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[repeat(3,minmax(0,12rem))_auto]">
        <Field htmlFor="f-strategy" label="Estrategia">
          <Select id="f-strategy" value={params.get('estrategia') ?? ''} onChange={(e) => set('estrategia', e.target.value)}>
            <option value="">Todas</option>
            {strategies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Field htmlFor="f-priority" label="Prioridad">
          <Select id="f-priority" value={params.get('prioridad') ?? ''} onChange={(e) => set('prioridad', e.target.value)}>
            <option value="">Todas</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
          </Select>
        </Field>
        <Field htmlFor="f-kind" label="Tipo" className="col-span-2 sm:col-span-1">
          <Select id="f-kind" value={params.get('tipo') ?? ''} onChange={(e) => set('tipo', e.target.value)}>
            <option value="">Todos</option>
            {OPPORTUNITY_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
          </Select>
        </Field>
        <label className="col-span-2 flex h-10 items-center gap-2 text-sm lg:col-span-1">
          <input
            type="checkbox"
            checked={params.get('porValidar') === '1'}
            onChange={(e) => set('porValidar', e.target.checked ? '1' : null)}
            className="size-4 accent-accent"
          />
          Solo Por validar
        </label>
      </div>
    </div>
  )
}
