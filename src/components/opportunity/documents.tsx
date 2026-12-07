import type { Document } from '@/db/schema'
import { Badge } from '../ui/badge'
import { Empty, Section } from './section'

const KIND_LABELS: Record<Document['kind'], string> = {
  cv: 'CV', cover_letter: 'Carta de presentación', answers: 'Respuestas', message: 'Mensaje', brief: 'Brief',
}
const STATUS_LABELS: Record<Document['status'], string> = { draft: 'Borrador', approved: 'Aprobado', sent: 'Enviado' }

export function DocumentsSection({ documents }: { documents: Document[] }) {
  return (
    <Section id="documentos" title="Documentos" count={documents.length}>
      {documents.length === 0 ? (
        <Empty>Aún no hay documentos. El agente Preparador los generará en una próxima fase.</Empty>
      ) : (
        <ul className="flex flex-col gap-1.5 text-sm">
          {documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{d.title}</span>
              <span className="text-ink-soft">{KIND_LABELS[d.kind]}</span>
              <Badge>{STATUS_LABELS[d.status]}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
