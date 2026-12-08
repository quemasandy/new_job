import { formatPercent } from '@/lib/format'
import type { FunnelBar } from '@/lib/dashboard-view'

/** One bar per funnel step: the count, and the share of the previous step ("—" without a base). */
export function FunnelBars({ steps }: { steps: FunnelBar[] }) {
  const max = Math.max(1, ...steps.map((s) => s.count))
  return (
    <div>
      <div className="mb-1 grid grid-cols-[6.5rem_1fr_7rem] gap-3 text-xs text-ink-faint sm:grid-cols-[9rem_1fr_9rem]" aria-hidden="true">
        <span />
        <span />
        <span className="text-right">Cantidad · % del paso anterior</span>
      </div>
      <ol aria-label="Embudo" className="flex flex-col gap-1.5">
        {steps.map((s, i) => (
          <li
            key={s.step}
            className="grid grid-cols-[6.5rem_1fr_7rem] items-center gap-3 text-sm sm:grid-cols-[9rem_1fr_9rem]"
          >
            <span className="text-ink-soft">{s.label}</span>
            <span className="h-5 rounded-r bg-accent-tint/60">
              <span
                className="block h-5 rounded-r-[4px] bg-viz"
                style={{ width: `${(s.count / max) * 100}%`, minWidth: s.count > 0 ? 2 : 0 }}
              />
            </span>
            <span className="text-right tabular-nums">
              <span className="font-semibold">{s.count}</span>
              {i > 0 ? <span className="text-ink-soft"> · {formatPercent(s.rateFromPrevious)}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
