'use client'

import { useState, useTransition } from 'react'
import type { ActionError } from '@/app/actions/local-date'

/** Runs a server action in a transition, keeping its Spanish error for inline display. */
export function useRun() {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function run(action: () => Promise<{ ok: true } | ActionError>, onOk?: () => void) {
    setError(null)
    start(async () => {
      const r = await action()
      if (r.ok) onOk?.()
      else setError(r.error)
    })
  }
  return { error, setError, pending, run }
}
