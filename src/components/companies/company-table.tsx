'use client'

import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import type { Company } from '@/db/schema'
import { formatReputation } from '@/lib/format'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Empty } from '../opportunity/section'
import { CompanyDialog } from './company-dialog'
import { LIST_LABELS, type ListKey } from './list-labels'

export type CompanyRow = Company & {
  activeOpportunities: number
  lists: { strategyId: number; strategyName: string; list: ListKey; status: 'accepted' | 'suggested' }[]
}

const ORIGIN_LABELS = { search: 'Búsqueda', manual: 'Manual' } as const

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">{children}</a>
}

export function CompanyTable({ rows }: { rows: CompanyRow[] }) {
  const [editing, setEditing] = useState<Company | 'new' | null>(null)
  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button variant="primary" onClick={() => setEditing('new')}><Plus size={16} aria-hidden="true" className="-ml-0.5 mr-1.5" />Nueva empresa</Button>
      </div>
      {rows.length === 0 ? <Empty>Todavía no hay empresas. Se crean al capturar una oportunidad, o con «Nueva empresa».</Empty> : (
        <div className="relative overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
            <caption className="sr-only">Empresas</caption>
            <thead>
              <tr className="border-b border-line bg-sunken/60 text-[13px] text-ink-soft">
                <th scope="col" className="px-3 py-2 font-medium">Empresa</th>
                <th scope="col" className="px-3 py-2 font-medium">ATS</th>
                <th scope="col" className="px-3 py-2 font-medium">Industria</th>
                <th scope="col" className="px-3 py-2 font-medium">Consultora</th>
                <th scope="col" className="px-3 py-2 font-medium">Reputación</th>
                <th scope="col" className="px-3 py-2 font-medium">Listas</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Activas</th>
                <th scope="col" className="px-3 py-2"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-line/60 align-top last:border-0">
                  <th scope="row" className="px-3 py-2.5 font-medium">
                    {c.website ? <ExternalLink href={c.website}>{c.name}</ExternalLink> : c.name}
                  </th>
                  <td className="px-3 py-2.5">{c.ats ?? '—'}</td>
                  <td className="px-3 py-2.5">{c.industry ?? '—'}</td>
                  <td className="px-3 py-2.5">{c.isConsultancy ? 'Sí' : '—'}</td>
                  <td className="px-3 py-2.5">
                    {c.reputationRating === null ? '—' : (
                      <>
                        <span className="whitespace-nowrap">{formatReputation(c.reputationRating, c.reputationReviews)}</span>
                        <span className="block text-xs text-ink-faint">
                          {c.reputationOrigin ? ORIGIN_LABELS[c.reputationOrigin] : null}
                          {c.reputationSourceUrl ? <>{' · '}<ExternalLink href={c.reputationSourceUrl}>fuente</ExternalLink></> : null}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    {c.lists.length === 0 ? '—' : (
                      <ul className="flex flex-col items-start gap-1">
                        {c.lists.map((l) => (
                          <li key={l.strategyId}>
                            <Badge tone={l.list === 'excluded' ? 'danger' : l.list === 'plan_b' ? 'warn' : 'info'}>
                              {l.strategyName}: {LIST_LABELS[l.list]}
                            </Badge>
                            {l.status === 'suggested' ? <span className="ml-1 text-xs text-ink-faint">sugerida</span> : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.activeOpportunities}</td>
                  <td className="px-3 py-2 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(c)} aria-label={`Editar ${c.name}`}>
                      <Pencil size={14} aria-hidden="true" />Editar
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing !== null ? (
        <CompanyDialog key={editing === 'new' ? 'new' : editing.id} company={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </>
  )
}
