import type { ReactNode } from 'react'
import { Badge } from '../ui/badge'
import { Card } from '../ui/card'

export function TodaySection({
  id, title, count, tone = 'neutral', children,
}: { id: string; title: string; count?: number; tone?: 'neutral' | 'danger' | 'warn'; children: ReactNode }) {
  return (
    <Card as="section" aria-labelledby={id} className="p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2.5">
        <h2 id={id} className="font-display text-xl font-semibold tracking-tight">{title}</h2>
        {count ? <Badge tone={tone}>{count}</Badge> : null}
      </div>
      {children}
    </Card>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line-strong px-3 py-4 text-sm text-ink-faint">{children}</p>
}
