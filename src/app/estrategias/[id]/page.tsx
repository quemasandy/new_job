import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { getDb } from '@/db/client'
import { listCompanies, listCompanyLists } from '@/db/repo/companies'
import { getStrategy } from '@/db/repo/strategies'
import { CompaniesSection } from '@/components/strategies/companies'
import { ObjectiveSection } from '@/components/strategies/objective'
import { RulesSection } from '@/components/strategies/rules'
import {
  AutonomySection, CriteriaSection, ScheduleSection, ScoringSection, SourcesSection,
} from '@/components/strategies/simple-sections'
import { Badge } from '@/components/ui/badge'

type Params = Promise<{ id: string }>

const SECTIONS = [
  ['objetivo', 'Objetivo'], ['empresas', 'Empresas'], ['reglas', 'Reglas'], ['criterio', 'Criterio para el agente'],
  ['fuentes', 'Fuentes'], ['horario', 'Horario'], ['autonomia', 'Autonomía'], ['puntaje', 'Puntaje'],
] as const

async function Editor({ params }: { params: Params }) {
  await connection()
  const { id: raw } = await params
  const id = /^\d+$/.test(raw) ? Number(raw) : 0
  if (!Number.isSafeInteger(id) || id <= 0) notFound()
  const db = getDb()
  const strategy = getStrategy(db, id)
  if (!strategy) notFound()

  return (
    <>
      <p className="text-sm"><Link href="/estrategias" className="text-accent underline-offset-2 hover:underline">Estrategias</Link></p>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold tracking-tight">{strategy.name}</h1>
        <Badge tone={strategy.active ? 'success' : 'neutral'}>{strategy.active ? 'Activa' : 'Pausada'}</Badge>
      </div>
      <nav aria-label="Secciones de la estrategia" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {SECTIONS.map(([anchor, label]) => (
          <a key={anchor} href={`#${anchor}`} className="text-accent underline-offset-2 hover:underline">{label}</a>
        ))}
      </nav>
      <div className="mt-4 flex max-w-4xl flex-col gap-4">
        <ObjectiveSection strategy={strategy} />
        <CompaniesSection
          strategyId={id}
          entries={listCompanyLists(db, id)}
          companyNames={listCompanies(db).map((c) => c.name)}
        />
        <RulesSection strategyId={id} rules={strategy.rules} />
        <CriteriaSection strategy={strategy} />
        <SourcesSection strategy={strategy} />
        <ScheduleSection strategy={strategy} />
        <AutonomySection strategy={strategy} />
        <ScoringSection strategy={strategy} />
      </div>
    </>
  )
}

export default function StrategyPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="text-sm text-ink-faint" role="status">Cargando la estrategia…</p>}>
      <Editor params={params} />
    </Suspense>
  )
}
