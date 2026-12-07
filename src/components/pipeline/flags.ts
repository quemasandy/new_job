import type { PipelineCard } from '@/db/repo/opportunity-views'
import type { Priority } from '@/domain/pipeline'
import type { BadgeTone } from '../ui/badge'

export const PRIORITY_TONE: Record<Priority, BadgeTone> = { exception: 'danger', high: 'warn', medium: 'info', low: 'neutral' }

export const FLAGS: { key: keyof PipelineCard['flags']; label: string; tone: BadgeTone }[] = [
  { key: 'fraud', label: 'Posible fraude', tone: 'danger' },
  { key: 'verified', label: 'Verificada', tone: 'success' },
  { key: 'needsValidation', label: 'Por validar', tone: 'warn' },
  { key: 'readyToApply', label: 'Lista para postular', tone: 'success' },
  { key: 'readyWithoutAsking', label: 'Lista sin consultar', tone: 'info' },
  { key: 'planB', label: 'Plan B', tone: 'neutral' },
]
