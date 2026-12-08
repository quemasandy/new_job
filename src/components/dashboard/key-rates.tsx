import { formatPercent } from '@/lib/format'
import type { DashboardView } from '@/lib/dashboard-view'

const TILES = [
  { key: 'appliedToScreening', label: 'Postulación → Screening' },
  { key: 'appliedToOffer', label: 'Postulación → Oferta' },
  { key: 'appliedToHired', label: 'Postulación → Contratación' },
] as const

export function KeyRates({ rates }: { rates: DashboardView['funnel']['keyRates'] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-3">
      {TILES.map((t) => (
        <div key={t.key} className="rounded-lg border border-line bg-surface px-4 py-3">
          <dt className="text-[13px] text-ink-soft">{t.label}</dt>
          <dd className="mt-0.5 text-2xl font-semibold tabular-nums">{formatPercent(rates[t.key])}</dd>
        </div>
      ))}
    </dl>
  )
}
