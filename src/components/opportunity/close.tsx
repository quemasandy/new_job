'use client'

import { useState } from 'react'
import { reactivateAction } from '@/app/actions/opportunities'
import type { OpportunityDetail } from '@/db/repo/opportunity-views'
import { CloseDialog } from '../pipeline/close-dialog'
import { Button } from '../ui/button'
import { FormError } from './section'
import { useRun } from './use-run'

/** "Cerrar…" on active leads, "Reactivar" on closed ones; nothing on won leads. Nothing is ever deleted. */
export function CloseControls({ detail }: { detail: OpportunityDetail }) {
  const { opportunity: o, company } = detail
  const [closing, setClosing] = useState(false)
  const { error, pending, run } = useRun()

  if (o.status === 'active') {
    return (
      <>
        <Button variant="danger" onClick={() => setClosing(true)}>Cerrar…</Button>
        <CloseDialog
          card={closing ? { id: o.id, title: o.title, companyName: company.name, companyFeedback: o.companyFeedback, ourHypotheses: o.ourHypotheses, doNotReapply: o.doNotReapply } : null}
          onClose={() => setClosing(false)}
        />
      </>
    )
  }
  if (o.status === 'closed') {
    return (
      <div className="flex flex-col gap-1">
        <Button variant="primary" disabled={pending} onClick={() => run(() => reactivateAction(o.id))}>
          {pending ? 'Reactivando…' : 'Reactivar'}
        </Button>
        <FormError error={error} />
      </div>
    )
  }
  return null
}
