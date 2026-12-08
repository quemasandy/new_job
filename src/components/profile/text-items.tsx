'use client'

import { Plus, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { ActionError } from '@/app/actions/local-date'
import { Button } from '../ui/button'
import { Field, Input } from '../ui/field'
import { Empty, FormError, Section } from '../opportunity/section'
import { useRun } from '../opportunity/use-run'

type Item = { id: number; text: string }
type Result = { ok: true } | ActionError

/** A section that is a list of one-line texts: add one, remove one. Shared by truth rules and forbidden phrases. */
export function TextItemsSection({
  id, title, intro, items, empty, fieldLabel, placeholder, addLabel, removeLabel, onAdd, onRemove,
}: {
  id: string
  title: string
  intro: ReactNode
  items: Item[]
  empty: string
  fieldLabel: string
  placeholder: string
  addLabel: string
  removeLabel: string
  onAdd: (value: string) => Promise<Result>
  onRemove: (id: number) => Promise<Result>
}) {
  const [value, setValue] = useState('')
  const { error, pending, run } = useRun()
  return (
    <Section id={id} title={title} count={items.length}>
      <p className="mb-3 text-sm text-ink-soft">{intro}</p>
      {items.length === 0 ? <Empty>{empty}</Empty> : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-2 py-2">
              <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">{item.text}</span>
              <Button variant="ghost" size="sm" disabled={pending} aria-label={`${removeLabel}: ${item.text}`} onClick={() => run(() => onRemove(item.id))}>
                <X size={16} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-3 flex flex-col gap-2 border-t border-line pt-3"
        onSubmit={(e) => { e.preventDefault(); run(() => onAdd(value), () => setValue('')) }}
      >
        <Field htmlFor={`${id}-new`} label={fieldLabel}>
          <div className="flex gap-2">
            <Input id={`${id}-new`} value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} autoComplete="off" />
            <Button type="submit" variant="primary" disabled={pending || value.trim() === ''}><Plus size={16} aria-hidden="true" />{addLabel}</Button>
          </div>
        </Field>
        <FormError error={error} />
      </form>
    </Section>
  )
}
