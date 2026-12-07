'use client'

import { Plus, X } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/field'

/** Editable list of strings: one input per row, remove per row, and an add button. */
export function StringList({
  label, items, onChange, addLabel, idPrefix,
}: { label: string; items: string[]; onChange: (items: string[]) => void; addLabel: string; idPrefix: string }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-[13px] font-medium text-ink-soft">{label}</legend>
      {items.map((item, i) => (
        <div key={i} className="flex gap-2">
          <Input
            id={`${idPrefix}-${i}`}
            aria-label={`${label} ${i + 1}`}
            value={item}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
            autoComplete="off"
          />
          <Button variant="ghost" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Quitar ${label.toLowerCase()} ${i + 1}`}>
            <X size={16} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <div>
        <Button size="sm" onClick={() => onChange([...items, ''])}><Plus size={14} aria-hidden="true" />{addLabel}</Button>
      </div>
    </fieldset>
  )
}
