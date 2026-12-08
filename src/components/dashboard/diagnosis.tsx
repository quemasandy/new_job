import { MIN_SAMPLE } from '@/domain/bottleneck'
import type { DashboardView } from '@/lib/dashboard-view'
import { EmptyState } from './empty-state'

export function Diagnosis({ diagnosis }: { diagnosis: DashboardView['funnel']['diagnosis'] }) {
  if (diagnosis.status === 'insufficient_data') {
    return <EmptyState>Las tasas necesitan al menos {MIN_SAMPLE} casos en cada paso para compararse con la referencia.</EmptyState>
  }
  if (diagnosis.status === 'ok') {
    return (
      <p className="rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
        Sin cuellos de botella frente a la referencia.
      </p>
    )
  }
  const [top, ...others] = diagnosis.diagnoses
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg border border-warn bg-warn-tint/50 px-4 py-3">
        <p className="text-xs font-medium text-warn">Cuello de botella principal</p>
        <p className="mt-0.5 text-lg font-semibold">{top.problem}</p>
        <p className="mt-1 text-sm">{top.suggestion}</p>
        <p className="mt-2 text-[13px] text-ink-soft">{top.evidence}</p>
      </div>
      {others.length > 0 ? (
        <div>
          <h4 className="text-sm font-medium text-ink-soft">Otros puntos a revisar</h4>
          <ul className="mt-1 flex flex-col gap-2">
            {others.map((d) => (
              <li key={d.id} className="rounded-lg border border-line bg-surface px-4 py-2 text-sm">
                <span className="font-medium">{d.problem}.</span> {d.suggestion}.
                <span className="block text-[13px] text-ink-soft">{d.evidence}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
