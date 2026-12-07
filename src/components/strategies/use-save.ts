'use client'

import { useState } from 'react'
import type { ActionError } from '@/app/actions/local-date'
import type { Reevaluation } from '@/db/repo/opportunities'
import { formatReevaluation } from '@/lib/format'
import { useRun } from '../opportunity/use-run'

export type Saved = { ok: true; reevaluation: Reevaluation | null }

/** Saves one editor section; the notice carries the re-evaluation counts when the change triggered one. */
export function useSave() {
  const { error, pending, run } = useRun()
  const [notice, setNotice] = useState<string | null>(null)

  function save(action: () => Promise<Saved | ActionError>, then?: (notice: string) => void, prefix = 'Guardado. ') {
    setNotice(null)
    run(action, (r) => {
      const text = r.reevaluation ? `${prefix}${formatReevaluation(r.reevaluation)}` : 'Guardado.'
      setNotice(text)
      then?.(text)
    })
  }
  return { error, pending, notice, save, clearNotice: () => setNotice(null) }
}
