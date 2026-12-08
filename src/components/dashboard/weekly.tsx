import Link from 'next/link'
import { formatPercent } from '@/lib/format'
import type { DashboardView, WeekMetric } from '@/lib/dashboard-view'

type Row = { note?: string; label: string; metric: WeekMetric; format: (n: number | null) => string; targetLabel: string }

const count = (n: number | null) => (n === null ? '—' : String(n))

/** `cohortLabel`: set when the period is not "todo"; the rate is then that of the period's leads, not of the week. */
export function Weekly({ week, cohortLabel }: { week: DashboardView['funnel']['week']; cohortLabel?: string }) {
  const rows: Row[] = [
    { label: 'Postulaciones (7 días)', metric: week.applications, format: count, targetLabel: 'meta' },
    { label: 'Entrevistas (7 días)', metric: week.interviews, format: count, targetLabel: 'línea base' },
    {
      label: 'Postulación → Screening', note: cohortLabel, metric: week.appliedToScreening,
      format: (n) => formatPercent(n), targetLabel: 'línea base',
    },
  ]
  return (
    <ul className="grid gap-3 sm:grid-cols-3">
      {rows.map((r) => {
        const { value, target } = r.metric
        const fill = value !== null && target !== null && target > 0 ? Math.min(1, value / target) : 0
        return (
          <li key={r.label} className="rounded-lg border border-line bg-surface px-4 py-3">
            <p className="text-[13px] text-ink-soft">{r.label}</p>
            <p className="mt-0.5 text-2xl font-semibold tabular-nums">{r.format(value)}</p>
            {r.note ? <p className="text-[13px] text-ink-soft">{r.note}</p> : null}
            {target === null ? (
              <p className="mt-1 text-[13px] text-ink-soft">
                Sin línea base — <Link href="/ajustes" className="text-accent-strong underline">defínela en Ajustes</Link>
              </p>
            ) : (
              <>
                <div className="mt-2 h-1.5 rounded-full bg-accent-tint" aria-hidden="true">
                  <div className="h-1.5 rounded-full bg-viz" style={{ width: `${fill * 100}%` }} />
                </div>
                <p className="mt-1 text-[13px] text-ink-soft">{r.targetLabel}: {r.format(target)}</p>
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}
