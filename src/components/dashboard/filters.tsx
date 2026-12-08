'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  dashboardHref, PERIOD_LABELS, PERIODS, VIEW_LABELS, VIEWS, type DashboardParams, type Period,
} from '@/lib/dashboard-params'
import { Field, Select } from '../ui/field'

/** Filters and tabs live in the URL: every change navigates, so reload and back/forward keep them. */
export function Filters({ params, strategies }: { params: DashboardParams; strategies: { id: number; name: string }[] }) {
  const router = useRouter()

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(2,minmax(0,12rem))]">
        <Field htmlFor="d-strategy" label="Estrategia">
          <Select
            id="d-strategy"
            value={params.strategyId ?? ''}
            onChange={(e) => router.push(dashboardHref(params, {
              strategyId: e.target.value === '' ? undefined : Number(e.target.value),
            }))}
          >
            <option value="">Todas</option>
            {strategies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Field htmlFor="d-period" label="Período" hint="Por fecha de descubrimiento">
          <Select
            id="d-period"
            value={params.period}
            onChange={(e) => router.push(dashboardHref(params, { period: e.target.value as Period }))}
          >
            {PERIODS.map((p) => <option key={p} value={p}>{PERIOD_LABELS[p]}</option>)}
          </Select>
        </Field>
      </div>
      <nav aria-label="Secciones del dashboard" className="flex gap-1 overflow-x-auto border-b border-line">
        {VIEWS.map((v) => {
          const active = v === params.view
          return (
            <Link
              key={v}
              href={dashboardHref(params, { view: v })}
              aria-current={active ? 'page' : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
                active ? 'border-accent text-accent-strong' : 'border-transparent text-ink-soft hover:text-ink'
              }`}
            >
              {VIEW_LABELS[v]}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
