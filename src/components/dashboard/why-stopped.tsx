import Link from 'next/link'
import { CLOSE_REASON_LABELS, CLOSE_REASONS } from '@/domain/pipeline'
import { formatDate } from '@/lib/format'
import type { DashboardView } from '@/lib/dashboard-view'
import { Badge } from '../ui/badge'
import { EmptyState } from './empty-state'

function TopReasons({ reasons }: { reasons: DashboardView['whyStopped']['topDiscardReasons'] }) {
  const max = Math.max(1, ...reasons.map((r) => r.count))
  return (
    <section aria-labelledby="ws-rules" className="flex flex-col gap-2">
      <h3 id="ws-rules" className="font-medium">Motivos de descarte más frecuentes</h3>
      {reasons.length === 0 ? (
        <EmptyState>Aquí verás los motivos de descarte que más se repiten.</EmptyState>
      ) : (
        <ol className="flex flex-col gap-1.5">
          {reasons.map((r) => (
            <li key={r.label} className="grid grid-cols-[minmax(0,9rem)_1fr_2rem] items-center gap-3 text-sm sm:grid-cols-[minmax(0,16rem)_1fr_2rem]">
              <span className="truncate text-ink-soft" title={r.label}>{r.label}</span>
              <span className="h-4 rounded-r bg-accent-tint/60">
                <span className="block h-4 rounded-r-[4px] bg-viz" style={{ width: `${(r.count / max) * 100}%` }} />
              </span>
              <span className="text-right font-semibold tabular-nums">{r.count}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function ByStage({ rows }: { rows: DashboardView['whyStopped']['byStage'] }) {
  return (
    <section aria-labelledby="ws-stage" className="flex flex-col gap-2">
      <h3 id="ws-stage" className="font-medium">Motivos de cierre por etapa</h3>
      {rows.length === 0 ? (
        <EmptyState>Aquí verás en qué etapa se cierran tus oportunidades y por qué.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <caption className="sr-only">Cierres por etapa más avanzada y motivo</caption>
            <thead className="border-b border-line text-[13px] text-ink-soft">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Etapa alcanzada</th>
                {CLOSE_REASONS.map((r) => (
                  <th key={r} scope="col" className="px-3 py-2 text-right font-medium">{CLOSE_REASON_LABELS[r]}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.stage}>
                  <th scope="row" className="px-3 py-2 font-normal">{row.stageLabel}</th>
                  {CLOSE_REASONS.map((r) => (
                    <td key={r} className="px-3 py-2 text-right tabular-nums">
                      {row.counts[r] ?? <span aria-label="ninguno">·</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function Feedback({ items }: { items: DashboardView['whyStopped']['feedback'] }) {
  return (
    <section aria-labelledby="ws-feedback" className="flex flex-col gap-2">
      <h3 id="ws-feedback" className="font-medium">Últimos comentarios</h3>
      {items.length === 0 ? (
        <EmptyState>Aquí verás lo que dijo la empresa y tus hipótesis al cerrar una oportunidad.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((f) => (
            <li key={f.id} className="rounded-lg border border-line bg-surface">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2 text-sm">
                <Link href={`/oportunidades/${f.id}`} className="font-medium text-accent-strong underline-offset-2 hover:underline">
                  {f.title}
                </Link>
                <span className="text-ink-soft">{f.companyName}</span>
                <Badge>{CLOSE_REASON_LABELS[f.reason]}</Badge>
                <span className="text-[13px] text-ink-faint">{formatDate(f.closedAt)}</span>
              </div>
              <div className="grid divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                <div className="px-4 py-3">
                  <h4 className="text-[13px] font-medium text-ink-soft">Lo que dijo la empresa</h4>
                  <p className="mt-1 whitespace-pre-line text-sm">{f.companyFeedback ?? '—'}</p>
                </div>
                <div className="px-4 py-3">
                  <h4 className="text-[13px] font-medium text-ink-soft">Nuestras hipótesis</h4>
                  <p className="mt-1 whitespace-pre-line text-sm">{f.ourHypotheses ?? '—'}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function WhyStopped({ data }: { data: DashboardView['whyStopped'] }) {
  return (
    <div className="flex flex-col gap-6">
      <TopReasons reasons={data.topDiscardReasons} />
      <ByStage rows={data.byStage} />
      <Feedback items={data.feedback} />
    </div>
  )
}
