'use client'

import { addTruthRuleAction, removeTruthRuleAction } from '@/app/actions/profile'
import type { TruthRule } from '@/db/schema'
import { TextItemsSection } from './text-items'

export function TruthRulesSection({ rules }: { rules: TruthRule[] }) {
  return (
    <TextItemsSection
      id="veracidad"
      title="Reglas de veracidad"
      intro="Lo que nunca debe afirmarse sobre ti al preparar un CV o un mensaje."
      items={rules.map((r) => ({ id: r.id, text: r.statement }))}
      empty="Aún no tienes reglas. Escribe una afirmación que debe cumplirse siempre."
      fieldLabel="Nueva regla"
      placeholder="Ej.: Soy Software Engineer, no Tech Lead"
      addLabel="Agregar regla"
      removeLabel="Quitar regla"
      onAdd={(value) => addTruthRuleAction({ value })}
      onRemove={removeTruthRuleAction}
    />
  )
}
