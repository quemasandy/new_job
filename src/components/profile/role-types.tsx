'use client'

import { useState } from 'react'
import { saveRoleTypesAction } from '@/app/actions/profile'
import { Section } from '../opportunity/section'
import { SaveBar } from '../strategies/save-bar'
import { StringList } from '../strategies/string-list'
import { useSave } from '../strategies/use-save'

export function RoleTypesSection({ roleTypes }: { roleTypes: string[] }) {
  const [items, setItems] = useState(roleTypes)
  const { error, pending, notice, save } = useSave()
  return (
    <Section id="roles" title="Tipos de rol">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(() => saveRoleTypesAction({ roleTypes: items })) }}>
        <p className="text-sm text-ink-soft">Los roles que quieres, por ejemplo «Backend Engineer».</p>
        {items.length === 0 ? <p className="text-sm text-ink-faint">Aún no agregas tipos de rol.</p> : null}
        <StringList label="Tipo de rol" items={items} onChange={setItems} addLabel="Agregar tipo de rol" idPrefix="rt" />
        <SaveBar pending={pending} error={error} notice={notice} label="Guardar tipos de rol" />
      </form>
    </Section>
  )
}
