'use client'

import { addForbiddenPhraseAction, removeForbiddenPhraseAction } from '@/app/actions/profile'
import type { ForbiddenPhrase } from '@/db/schema'
import { TextItemsSection } from './text-items'

export function ForbiddenPhrasesSection({ phrases }: { phrases: ForbiddenPhrase[] }) {
  return (
    <TextItemsSection
      id="frases"
      title="Frases prohibidas"
      intro="Expresiones que no quieres ver en tus CV, cartas ni mensajes."
      items={phrases.map((p) => ({ id: p.id, text: p.phrase }))}
      empty="Aún no tienes frases prohibidas. Agrega las que quieras evitar."
      fieldLabel="Nueva frase"
      placeholder="Ej.: apasionado por la tecnología"
      addLabel="Agregar frase"
      removeLabel="Quitar frase"
      onAdd={(value) => addForbiddenPhraseAction({ value })}
      onRemove={removeForbiddenPhraseAction}
    />
  )
}
