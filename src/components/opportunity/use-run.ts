'use client'

import { useState, useTransition } from 'react'
import type { ActionError } from '@/app/actions/local-date'

/** Runs a server action in a transition, keeping its Spanish error for inline display. */
export function useRun() {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function run<T extends { ok: true }>(action: () => Promise<T | ActionError>, onOk?: (result: T) => void) {
    setError(null)
    start(async () => {
      try {
        const r = await action()
        if (r.ok) onOk?.(r)
        else setError(r.error)
      } catch {
        // A rejected action (e.g. a request over the body limit) must not reach the error boundary.
        setError('No se pudo completar la acción. Intenta de nuevo.')
      }
    })
  }
  return { error, setError, pending, run }
}
