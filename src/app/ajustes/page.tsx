import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDb } from '@/db/client'
import { backupDirFor, defaultBackupDir, listBackups } from '@/db/repo/backup'
import { getSettings } from '@/db/repo/settings'
import { AssigneesSection } from '@/components/settings/assignees'
import { BackupSection } from '@/components/settings/backup'
import { FollowUpSection } from '@/components/settings/follow-up'
import { GoalsSection } from '@/components/settings/goals'
import { MoneySection } from '@/components/settings/money'
import { StallSection } from '@/components/settings/stall'

const SECTIONS = [
  ['seguimiento', 'Seguimiento'], ['estancado', 'Estancado'], ['responsable', 'Responsable por etapa'],
  ['dinero', 'Dinero'], ['metas', 'Metas'], ['respaldo', 'Respaldo'],
] as const

async function SettingsSections() {
  await connection()
  const db = getDb()
  const s = getSettings(db)
  const backups = await listBackups(backupDirFor(s))
  return (
    <>
      <nav aria-label="Secciones de ajustes" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {SECTIONS.map(([anchor, label]) => (
          <a key={anchor} href={`#${anchor}`} className="text-accent underline-offset-2 hover:underline">{label}</a>
        ))}
      </nav>
      <div className="mt-4 flex max-w-4xl flex-col gap-4">
        <FollowUpSection cadence={s.followUpCadence} />
        <StallSection stallDays={s.stallDays} />
        <AssigneesSection stageAssignees={s.stageAssignees} />
        <MoneySection fxRates={s.fxRates} hoursPerMonth={s.hoursPerMonth} />
        <GoalsSection
          weeklyApplicationsGoal={s.weeklyApplicationsGoal}
          baselineInterviewsPerWeek={s.baselineInterviewsPerWeek}
          baselineAppliedToScreening={s.baselineAppliedToScreening}
        />
        <BackupSection
          backupDir={s.backupDir}
          defaultDir={defaultBackupDir()}
          backupKeep={s.backupKeep}
          lastBackupAt={s.lastBackupAt}
          backups={backups}
        />
      </div>
    </>
  )
}

export default function SettingsPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Ajustes</h1>
      <Suspense fallback={<p className="mt-4 text-sm text-ink-faint" role="status">Cargando los ajustes…</p>}>
        <SettingsSections />
      </Suspense>
    </>
  )
}
