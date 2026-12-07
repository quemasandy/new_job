import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDb } from '@/db/client'
import { loadTodayData } from '@/db/repo/today-data'
import { AgentSection, StalledSection } from '@/components/today/agent-and-stalled'
import { DecisionsSection } from '@/components/today/decisions'
import { formatDay } from '@/components/today/labels'
import { TasksSection } from '@/components/today/tasks'

async function Today() {
  await connection()
  const now = new Date()
  const data = loadTodayData(getDb(), now)
  return (
    <>
      <p className="text-sm text-ink-soft first-letter:uppercase">{formatDay(now)}</p>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <div className="flex flex-col gap-4">
          <DecisionsSection blocked={data.decisions.blocked} reactivate={data.decisions.reactivate} />
          <StalledSection leads={data.stalled} />
          <AgentSection />
        </div>
        <TasksSection {...data.myTasks} now={now} />
      </div>
    </>
  )
}

export default function HoyPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Hoy</h1>
      <Suspense fallback={<p className="mt-4 text-sm text-ink-faint" role="status">Cargando tu día…</p>}>
        <Today />
      </Suspense>
    </>
  )
}
