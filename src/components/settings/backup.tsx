'use client'

import { DatabaseBackup } from 'lucide-react'
import { useState } from 'react'
import { backupNowAction, restoreBackupAction, saveBackupSettingsAction } from '@/app/actions/settings'
import type { BackupFile } from '@/db/repo/backup'
import { formatDateTime } from '@/lib/format'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { Field, Input } from '../ui/field'
import { Empty, FormError, Section } from '../opportunity/section'
import { useRun } from '../opportunity/use-run'
import { SaveBar } from '../strategies/save-bar'
import { useSave } from '../strategies/use-save'

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

export function BackupSection({
  backupDir, defaultDir, backupKeep, lastBackupAt, backups,
}: { backupDir: string | null; defaultDir: string; backupKeep: number; lastBackupAt: Date | null; backups: BackupFile[] }) {
  const [dir, setDir] = useState(backupDir ?? '')
  const [keep, setKeep] = useState(String(backupKeep))
  const [restoring, setRestoring] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const settings = useSave()
  const now = useRun()
  const restore = useRun()

  return (
    <Section id="respaldo" title="Respaldo">
      <div className="flex flex-col gap-4">
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); settings.save(() => saveBackupSettingsAction({ backupDir: dir, backupKeep: keep })) }}>
          <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
            <Field
              htmlFor="re-dir"
              label="Carpeta de respaldos"
              hint={dir.trim() === '' ? `Sin elegir: se usa ${defaultDir}` : 'Ruta absoluta. Déjala vacía para usar la carpeta por defecto.'}
            >
              <Input id="re-dir" value={dir} onChange={(e) => setDir(e.target.value)} placeholder={defaultDir} autoComplete="off" spellCheck={false} />
            </Field>
            <Field htmlFor="re-keep" label="Conservar" hint="De 1 a 365 respaldos.">
              <Input id="re-keep" type="number" inputMode="numeric" min={1} max={365} step={1} value={keep} onChange={(e) => setKeep(e.target.value)} required />
            </Field>
          </div>
          <SaveBar pending={settings.pending} error={settings.error} notice={settings.notice} label="Guardar respaldo" />
        </form>

        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              disabled={now.pending}
              onClick={() => { setMessage(null); now.run(() => backupNowAction(), (r) => setMessage(`Respaldo creado: ${r.file}`)) }}
            >
              <DatabaseBackup size={16} aria-hidden="true" />{now.pending ? 'Respaldando…' : 'Respaldar ahora'}
            </Button>
            <p className="text-sm text-ink-soft">
              {lastBackupAt ? `Último respaldo: ${formatDateTime(lastBackupAt)}` : 'Aún no hay respaldos. El primero se hace solo al abrir la app.'}
            </p>
          </div>
          <FormError error={now.error} />
          {message ? <p role="status" className="rounded-md bg-ok-tint px-3 py-2 text-sm text-ok [overflow-wrap:anywhere]">{message}</p> : null}
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold">Respaldos en la carpeta</h3>
          {backups.length === 0 ? <Empty>No hay respaldos en esta carpeta todavía.</Empty> : (
            <ul className="divide-y divide-line rounded-md border border-line">
              {backups.map((b) => (
                <li key={b.file} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
                  <span className="min-w-0 basis-full text-sm font-medium [overflow-wrap:anywhere] sm:flex-1 sm:basis-0">{b.file}</span>
                  <span className="text-xs text-ink-faint">{formatSize(b.size)} · {formatDateTime(b.modifiedAt)}</span>
                  <Button size="sm" onClick={() => { restore.setError(null); setRestoring(b.file) }} aria-label={`Restaurar ${b.file}`}>Restaurar</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Dialog open={restoring !== null} onClose={() => setRestoring(null)} title="Restaurar respaldo">
        <div className="flex flex-col gap-3">
          <p className="text-sm">Vas a reemplazar los datos actuales por los de <strong className="[overflow-wrap:anywhere]">{restoring}</strong>.</p>
          <p className="text-sm text-ink-soft">Antes se copian los datos actuales a un archivo «jas-antes-de-restaurar-…» en la misma carpeta, así que no pierdes nada.</p>
          <FormError error={restore.error} />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setRestoring(null)}>Cancelar</Button>
            <Button
              variant="danger"
              disabled={restore.pending}
              onClick={() => restoring && restore.run(() => restoreBackupAction(restoring), (r) => {
                setRestoring(null)
                setMessage(`Datos restaurados desde ${restoring}. Copia de los datos anteriores: ${r.safetyCopy}`)
              })}
            >
              {restore.pending ? 'Restaurando…' : 'Restaurar'}
            </Button>
          </div>
        </div>
      </Dialog>
    </Section>
  )
}
