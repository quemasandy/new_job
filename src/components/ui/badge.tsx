import type { HTMLAttributes } from 'react'

export type BadgeTone = 'neutral' | 'info' | 'warn' | 'danger' | 'success'

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-sunken text-ink-soft',
  info: 'bg-accent-tint text-accent-strong',
  warn: 'bg-warn-tint text-warn',
  danger: 'bg-danger-tint text-danger',
  success: 'bg-ok-tint text-ok',
}

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }

export function Badge({ tone = 'neutral', className = '', ...props }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[tone]} ${className}`}
      {...props}
    />
  )
}
