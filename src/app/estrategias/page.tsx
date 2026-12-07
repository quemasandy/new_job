import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDb } from '@/db/client'
import { listStrategies } from '@/db/repo/strategies'
import { StrategyList } from '@/components/strategies/strategy-list'

async function Strategies() {
  await connection()
  return <StrategyList rows={listStrategies(getDb())} />
}

export default function StrategiesPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Estrategias</h1>
      <div className="mt-4">
        <Suspense fallback={<p className="text-sm text-ink-faint" role="status">Cargando estrategias…</p>}>
          <Strategies />
        </Suspense>
      </div>
    </>
  )
}
