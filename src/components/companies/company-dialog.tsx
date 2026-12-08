'use client'

import { useState } from 'react'
import { createCompanyAction, updateCompanyAction } from '@/app/actions/companies'
import type { Company } from '@/db/schema'
import type { CompanyFormInput } from '@/lib/company-schema'
import { formatReevaluation } from '@/lib/format'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { Field, Input, Select, Textarea } from '../ui/field'
import { FormError } from '../opportunity/section'
import { useRun } from '../opportunity/use-run'

const ATS_OPTIONS = ['Greenhouse', 'Lever', 'Ashby', 'Otro']

type Values = {
  name: string; website: string; careersUrl: string; ats: string; boardToken: string; industry: string; size: string
  isConsultancy: boolean; reputationRating: string; reputationReviews: string; reputationSourceUrl: string
  reputationOrigin: '' | 'search' | 'manual'; notes: string
}

const toValues = (c: Company | null): Values => ({
  name: c?.name ?? '',
  website: c?.website ?? '',
  careersUrl: c?.careersUrl ?? '',
  ats: c?.ats ?? '',
  boardToken: c?.boardToken ?? '',
  industry: c?.industry ?? '',
  size: c?.size ?? '',
  isConsultancy: c?.isConsultancy ?? false,
  reputationRating: c?.reputationRating == null ? '' : String(c.reputationRating).replace('.', ','),
  reputationReviews: c?.reputationReviews == null ? '' : String(c.reputationReviews),
  reputationSourceUrl: c?.reputationSourceUrl ?? '',
  reputationOrigin: c?.reputationOrigin ?? '',
  notes: c?.notes ?? '',
})

/** Create (company null) or edit a company. Saving reputation, industry or consultancy re-evaluates its leads. */
export function CompanyDialog({ company, onClose }: { company: Company | null; onClose: () => void }) {
  const [v, setV] = useState(() => toValues(company))
  const [done, setDone] = useState<string | null>(null)
  const { error, pending, run } = useRun()
  const set = (patch: Partial<Values>) => setV((x) => ({ ...x, ...patch }))
  const atsOptions = v.ats && !ATS_OPTIONS.includes(v.ats) ? [v.ats, ...ATS_OPTIONS] : ATS_OPTIONS

  function submit() {
    const input: CompanyFormInput = { ...v, reputationOrigin: v.reputationOrigin || null }
    if (company === null) run(() => createCompanyAction(input), onClose)
    else {
      run(() => updateCompanyAction(company.id, input), (r) => {
        if (r.reevaluation) setDone(formatReevaluation(r.reevaluation))
        else onClose()
      })
    }
  }

  return (
    <Dialog open onClose={onClose} title={company ? `Editar ${company.name}` : 'Nueva empresa'} wide>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field htmlFor="co-name" label="Nombre" required className="sm:col-span-2">
            <Input id="co-name" value={v.name} onChange={(e) => set({ name: e.target.value })} required autoComplete="off" />
          </Field>
          <Field htmlFor="co-web" label="Sitio web">
            <Input id="co-web" type="url" value={v.website} onChange={(e) => set({ website: e.target.value })} placeholder="https://" />
          </Field>
          <Field htmlFor="co-careers" label="Página de empleo">
            <Input id="co-careers" type="url" value={v.careersUrl} onChange={(e) => set({ careersUrl: e.target.value })} placeholder="https://" />
          </Field>
          <Field htmlFor="co-ats" label="ATS">
            <Select id="co-ats" value={v.ats} onChange={(e) => set({ ats: e.target.value })}>
              <option value="">—</option>
              {atsOptions.map((a) => <option key={a} value={a}>{a}</option>)}
            </Select>
          </Field>
          <Field htmlFor="co-token" label="Token del tablero">
            <Input id="co-token" value={v.boardToken} onChange={(e) => set({ boardToken: e.target.value })} autoComplete="off" />
          </Field>
          <Field htmlFor="co-industry" label="Industria">
            <Input id="co-industry" value={v.industry} onChange={(e) => set({ industry: e.target.value })} autoComplete="off" />
          </Field>
          <Field htmlFor="co-size" label="Tamaño">
            <Input id="co-size" value={v.size} onChange={(e) => set({ size: e.target.value })} placeholder="51-200" autoComplete="off" />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={v.isConsultancy} onChange={(e) => set({ isConsultancy: e.target.checked })} className="size-4 accent-accent" />
          Es una consultora
        </label>
        <fieldset className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-2">
          <legend className="px-1 text-[13px] font-medium text-ink-soft">Reputación</legend>
          <Field htmlFor="co-rating" label="Nota (0 a 5)" hint="Hasta 2 decimales; coma o punto.">
            <Input id="co-rating" inputMode="decimal" value={v.reputationRating} onChange={(e) => set({ reputationRating: e.target.value })} placeholder="4,2" autoComplete="off" />
          </Field>
          <Field htmlFor="co-reviews" label="Reseñas">
            <Input id="co-reviews" inputMode="numeric" value={v.reputationReviews} onChange={(e) => set({ reputationReviews: e.target.value })} autoComplete="off" />
          </Field>
          <Field htmlFor="co-origin" label="Origen" hint="Obligatorio con una nota.">
            <Select id="co-origin" value={v.reputationOrigin} onChange={(e) => set({ reputationOrigin: e.target.value as Values['reputationOrigin'] })}>
              <option value="">—</option>
              <option value="search">Búsqueda</option>
              <option value="manual">Manual</option>
            </Select>
          </Field>
          <Field htmlFor="co-rep-source" label="Enlace de la fuente" hint='Obligatorio si el origen es "Búsqueda".'>
            <Input id="co-rep-source" type="url" value={v.reputationSourceUrl} onChange={(e) => set({ reputationSourceUrl: e.target.value })} placeholder="https://" />
          </Field>
        </fieldset>
        <Field htmlFor="co-notes" label="Notas">
          <Textarea id="co-notes" rows={2} value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
        <FormError error={error} />
        {done ? (
          <p role="status" className="rounded-md bg-ok-tint px-3 py-2 text-sm text-ok">Guardada. {done}</p>
        ) : null}
        <div className="flex gap-2">
          {done ? (
            <Button variant="primary" onClick={onClose}>Cerrar</Button>
          ) : (
            <>
              <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar empresa'}</Button>
              <Button onClick={onClose}>Cancelar</Button>
            </>
          )}
        </div>
      </form>
    </Dialog>
  )
}
