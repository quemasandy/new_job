import { Archive, Clock, OctagonAlert, Trophy, TrendingUp, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { STAGE_LABELS, STAGES, type Stage } from '@/domain/pipeline'
import type { Situation } from '@/domain/insights'
import type { JourneyRow } from '@/lib/dashboard-view'
import { Badge, type BadgeTone } from '../ui/badge'
import { EmptyState } from './empty-state'

/** One sequential blue ramp, light → dark in stage order (checked with the dataviz ordinal validator). */
const STAGE_COLORS: Record<Stage, string> = {
  discovered: '#7bb8f6', qualified: '#67a3e0', preparing: '#548fcb', applied: '#407cb6',
  screening: '#2d68a1', interviewing: '#17558d', offer: '#14446f', hired: '#113353',
}

const SITUATION_STYLE: Record<Situation, { tone: BadgeTone; Icon: LucideIcon }> = {
  blocked: { tone: 'danger', Icon: OctagonAlert },
  stalled: { tone: 'warn', Icon: Clock },
  advancing: { tone: 'success', Icon: TrendingUp },
  won: { tone: 'info', Icon: Trophy },
  closed: { tone: 'neutral', Icon: Archive },
}

function StageBar({ row }: { row: JourneyRow }) {
  if (row.segments.length === 0) return <span className="text-ink-faint">—</span>
  return (
    <div role="img" aria-label={row.ariaLabel} className="flex h-3 w-40 gap-0.5">
      {row.segments.map((s) => (
        <span
          key={s.stage}
          title={`${s.label} ${s.days} d`}
          style={{ flexGrow: s.days, backgroundColor: STAGE_COLORS[s.stage] }}
          className="min-w-1 rounded-[3px]"
        />
      ))}
    </div>
  )
}

function Legend() {
  return (
    <ul aria-label="Leyenda de etapas" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
      {STAGES.map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ backgroundColor: STAGE_COLORS[s] }} />
          {STAGE_LABELS[s]}
        </li>
      ))}
    </ul>
  )
}

export function JourneyTable({ rows }: { rows: JourneyRow[] }) {
  if (rows.length === 0) {
    return <EmptyState>Aquí aparecerán tus oportunidades activas y las cerradas en los últimos 30 días.</EmptyState>
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">
        Oportunidades activas, contratadas y las cerradas en los últimos 30 días. Cada barra reparte los días vividos en
        cada etapa.
      </p>
      <Legend />
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <caption className="sr-only">Recorrido de las oportunidades</caption>
          <thead className="border-b border-line text-[13px] text-ink-soft">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Oportunidad</th>
              <th scope="col" className="px-3 py-2 font-medium">Etapa</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Días en la etapa</th>
              <th scope="col" className="px-3 py-2 font-medium">Días por etapa</th>
              <th scope="col" className="px-3 py-2 font-medium">Situación</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const { tone, Icon } = SITUATION_STYLE[r.situation]
              return (
                <tr key={r.id}>
                  <td className="px-3 py-2">
                    <Link href={`/oportunidades/${r.id}`} className="font-medium text-accent-strong underline-offset-2 hover:underline">
                      {r.title}
                    </Link>
                    <div className="text-[13px] text-ink-soft">{r.companyName}</div>
                  </td>
                  <td className="px-3 py-2">{r.stageLabel}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.daysInStage}</td>
                  <td className="px-3 py-2"><StageBar row={r} /></td>
                  <td className="px-3 py-2">
                    <Badge tone={tone} className="gap-1">
                      <Icon aria-hidden="true" className="size-3.5" />
                      {r.situationLabel}
                    </Badge>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
