import Link from 'next/link'
import { CAUSALITY_NOTE, GROUP_DIMENSION_LABELS, GROUP_DIMENSIONS } from '@/domain/insights'
import { dashboardHref, type DashboardParams } from '@/lib/dashboard-params'
import { formatPercent, formatPoints } from '@/lib/format'
import type { DashboardView } from '@/lib/dashboard-view'
import { EmptyState } from './empty-state'

export function WhatWorks({ works, params }: { works: DashboardView['works']; params: DashboardParams }) {
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Dimensión" className="flex flex-wrap gap-1.5">
        {GROUP_DIMENSIONS.map((d) => {
          const active = d === works.dim
          return (
            <Link
              key={d}
              href={dashboardHref(params, { dim: d })}
              aria-current={active ? 'true' : undefined}
              className={`rounded-md border px-2.5 py-1 text-sm ${
                active ? 'border-accent bg-accent-tint font-semibold text-accent-strong' : 'border-line text-ink-soft hover:bg-sunken'
              }`}
            >
              {GROUP_DIMENSION_LABELS[d]}
            </Link>
          )
        })}
      </nav>
      {works.n === 0 ? (
        <EmptyState>Cuando tengas postulaciones podrás comparar qué grupos llegan más a screening.</EmptyState>
      ) : (
        <>
          <p className="text-sm text-ink-soft">
            En promedio, {formatPercent(works.overallRate)} de tus {works.n} postulaciones llegó a screening.
          </p>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <caption className="sr-only">Llegada a screening por {GROUP_DIMENSION_LABELS[works.dim]}</caption>
              <thead className="border-b border-line text-[13px] text-ink-soft">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">{GROUP_DIMENSION_LABELS[works.dim]}</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">n</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Llegaron a screening</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Tasa</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Diferencia vs promedio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {works.groups.map((g) => (
                  <tr key={g.value} className={g.enough ? '' : 'text-ink-faint'}>
                    <th scope="row" className="px-3 py-2 font-normal">
                      {g.value}
                      {g.enough ? null : <span className="ml-2 text-xs italic">muestra chica (n &lt; 5)</span>}
                    </th>
                    <td className="px-3 py-2 text-right tabular-nums">{g.n}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{g.successes}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatPercent(g.rate)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatPoints(g.lift)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="text-sm text-ink-soft">{CAUSALITY_NOTE}</p>
    </div>
  )
}
