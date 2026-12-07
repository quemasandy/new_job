import type { ReactNode } from 'react'
import { Badge, type BadgeTone } from '../ui/badge'
import { Card } from '../ui/card'

/** A titled card of the lead page; `id` is also its anchor. */
export function Section({
  id, title, count, tone = 'neutral', action, children,
}: { id: string; title: string; count?: number; tone?: BadgeTone; action?: ReactNode; children: ReactNode }) {
  return (
    <Card as="section" aria-labelledby={`${id}-title`} id={id} className="scroll-mt-4 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 id={`${id}-title`} className="font-display text-xl font-semibold tracking-tight">{title}</h2>
        {count ? <Badge tone={tone}>{count}</Badge> : null}
        {action ? <div className="ml-auto">{action}</div> : null}
      </div>
      {children}
    </Card>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line-strong px-3 py-3 text-sm text-ink-faint">{children}</p>
}

export function FormError({ error }: { error: string | null }) {
  return error ? <p role="alert" className="text-sm font-medium text-danger">{error}</p> : null
}
