import type { ReactNode } from 'react'

/** Shared empty state: says there is not enough data yet, then what will fill the space. */
export function EmptyState({ children }: { children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line-strong bg-surface px-4 py-6">
      <p className="font-medium">Aún no hay datos suficientes</p>
      {children ? <p className="mt-1 text-sm text-ink-soft">{children}</p> : null}
    </div>
  )
}
