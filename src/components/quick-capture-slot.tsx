import { connection } from 'next/server'
import { getDb } from '@/db/client'
import { listStrategies } from '@/db/repo/strategies'
import { QuickCapture } from './quick-capture'

/** Reads the active strategies at request time (SQLite is request-time data). */
export async function QuickCaptureSlot() {
  await connection()
  const strategies = listStrategies(getDb())
    .filter((s) => s.active)
    .map((s) => ({ id: s.id, name: s.name }))
  return <QuickCapture strategies={strategies} />
}
