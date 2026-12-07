import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDb } from '@/db/client'
import { listPipeline } from '@/db/repo/opportunity-views'
import { getSettings } from '@/db/repo/settings'
import { listStrategies } from '@/db/repo/strategies'
import { defaultTaskFor, STAGES } from '@/domain/pipeline'
import { ArchiveList } from '@/components/pipeline/archive-list'
import { Board } from '@/components/pipeline/board'
import { Filters } from '@/components/pipeline/filters'
import type { StageDefaults } from '@/components/pipeline/types'
import { toLocalInput } from '@/lib/format'
import { parsePipelineParams } from '@/lib/pipeline-params'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

async function PipelineData({ searchParams }: { searchParams: SearchParams }) {
  await connection()
  const filter = parsePipelineParams(await searchParams)
  const db = getDb()
  const now = new Date()
  const cards = listPipeline(db, filter)

  if (filter.archived) return <ArchiveList cards={cards} />

  const settings = getSettings(db)
  const defaults = Object.fromEntries(STAGES.map((stage) => {
    const draft = defaultTaskFor(stage, now, { cadence: settings.followUpCadence, assignees: settings.stageAssignees })
    return [stage, draft ? { title: draft.title, kind: draft.kind, assignee: draft.assignee, dueAt: toLocalInput(draft.dueAt) } : null]
  })) as StageDefaults
  return <Board cards={cards} defaults={defaults} now={now} />
}

async function FilterBar() {
  await connection()
  const strategies = listStrategies(getDb()).map((s) => ({ id: s.id, name: s.name }))
  return <Filters strategies={strategies} />
}

export default function PipelinePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Pipeline</h1>
      <div className="mt-4 flex flex-col gap-5">
        <Suspense fallback={<p className="text-sm text-ink-faint" role="status">Cargando filtros…</p>}>
          <FilterBar />
        </Suspense>
        <Suspense fallback={<p className="text-sm text-ink-faint" role="status">Cargando el pipeline…</p>}>
          <PipelineData searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  )
}
