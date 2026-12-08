import { startOfDay, subDays } from 'date-fns'
import { Suspense, type ReactNode } from 'react'
import { connection } from 'next/server'
import { Attribution } from '@/components/dashboard/attribution'
import { Diagnosis } from '@/components/dashboard/diagnosis'
import { Filters } from '@/components/dashboard/filters'
import { FunnelBars } from '@/components/dashboard/funnel-bars'
import { JourneyTable } from '@/components/dashboard/journey-table'
import { KeyRates } from '@/components/dashboard/key-rates'
import { Simulator } from '@/components/dashboard/simulator'
import { WhatWorks } from '@/components/dashboard/what-works'
import { Weekly } from '@/components/dashboard/weekly'
import { WhyStopped } from '@/components/dashboard/why-stopped'
import { getDb } from '@/db/client'
import { loadDashboardData } from '@/db/repo/dashboard'
import { listStrategies } from '@/db/repo/strategies'
import { parseDashboardParams, PERIOD_LABELS, type Period } from '@/lib/dashboard-params'
import { buildDashboardView, type DashboardView } from '@/lib/dashboard-view'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-medium">{title}</h3>
      {children}
    </section>
  )
}

function Funnel({ funnel, period }: { funnel: DashboardView['funnel']; period: Period }) {
  const { simulator } = funnel
  return (
    <div className="flex flex-col gap-6">
      <Section title="Esta semana"><Weekly week={funnel.week} cohortLabel={period === 'todo' ? undefined : `del período: ${PERIOD_LABELS[period]}`} /></Section>
      <Section title="Embudo"><FunnelBars steps={funnel.steps} /></Section>
      <Section title="Tasas clave"><KeyRates rates={funnel.keyRates} /></Section>
      <Section title="Diagnóstico"><Diagnosis diagnosis={funnel.diagnosis} /></Section>
      <Section title="Simulador">
        <Simulator
          key={JSON.stringify([simulator.applications, simulator.rates])}
          applications={simulator.applications}
          rates={simulator.rates}
          fromData={simulator.fromData}
        />
      </Section>
      <Section title="Atribución"><Attribution sources={funnel.sources} channels={funnel.channels} /></Section>
    </div>
  )
}

async function DashboardData({ searchParams }: { searchParams: SearchParams }) {
  await connection()
  const params = parseDashboardParams(await searchParams)
  const db = getDb()
  const now = new Date()
  const from = params.period === 'todo' ? undefined : startOfDay(subDays(now, Number(params.period)))
  const data = loadDashboardData(db, { strategyId: params.strategyId, from }, now)
  const view = buildDashboardView(data, params.dim, now)
  const strategies = listStrategies(db).map((s) => ({ id: s.id, name: s.name }))

  return (
    <div className="flex flex-col gap-5">
      <Filters params={params} strategies={strategies} />
      {params.view === 'recorrido' ? <JourneyTable rows={view.journey.rows} /> : null}
      {params.view === 'embudo' ? <Funnel funnel={view.funnel} period={params.period} /> : null}
      {params.view === 'que-funciona' ? <WhatWorks works={view.works} params={params} /> : null}
      {params.view === 'por-que' ? <WhyStopped data={view.whyStopped} /> : null}
    </div>
  )
}

export default function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Dashboard</h1>
      <div className="mt-4">
        <Suspense fallback={<p className="text-sm text-ink-faint" role="status">Cargando el dashboard…</p>}>
          <DashboardData searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  )
}
