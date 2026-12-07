import Link from 'next/link'
import type { TodayLeadItem } from '@/db/repo/today-data'
import { Badge } from '../ui/badge'
import { Empty, TodaySection } from './section'

export function AgentSection() {
  return (
    <TodaySection id="agente" title="Lo que hizo el agente">
      <Empty>Los agentes llegan en una próxima fase.</Empty>
    </TodaySection>
  )
}

export function StalledSection({ leads }: { leads: TodayLeadItem[] }) {
  return (
    <TodaySection id="estancados" title="Estancados" count={leads.length} tone="warn">
      {leads.length === 0 ? (
        <Empty>Ninguna oportunidad lleva más tiempo del esperado en su etapa.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {leads.map((lead) => (
            <li key={lead.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <Link href={`/oportunidades/${lead.id}`} className="font-semibold underline-offset-2 hover:underline">
                  {lead.title}
                </Link>
                <span className="text-ink-soft"> · {lead.companyName}</span>
              </div>
              <Badge tone="warn">
                {lead.daysInStage} días en {lead.stageLabel} · umbral {lead.stallThreshold}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </TodaySection>
  )
}
