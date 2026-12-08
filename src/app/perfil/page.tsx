import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDb } from '@/db/client'
import { getProfile } from '@/db/repo/profile'
import {
  listCases, listCvVersions, listForbiddenPhrases, listSkills, listTruthRules,
} from '@/db/repo/profile-extras'
import { BasicSection } from '@/components/profile/basic'
import { CasesSection } from '@/components/profile/cases'
import { CvVersionsSection } from '@/components/profile/cv-versions'
import { ForbiddenPhrasesSection } from '@/components/profile/forbidden-phrases'
import { MasterCvSection } from '@/components/profile/master-cv'
import { ModesSection } from '@/components/profile/modes'
import { RoleTypesSection } from '@/components/profile/role-types'
import { SalarySection } from '@/components/profile/salary'
import { SkillsSection } from '@/components/profile/skills'
import { TruthRulesSection } from '@/components/profile/truth-rules'

const SECTIONS = [
  ['datos', 'Datos básicos'], ['salario', 'Salario'], ['modalidades', 'Modalidades'], ['cv', 'CV maestro'],
  ['versiones', 'Versiones de CV'], ['veracidad', 'Reglas de veracidad'], ['frases', 'Frases prohibidas'],
  ['casos', 'Banco de casos'], ['habilidades', 'Habilidades'], ['roles', 'Tipos de rol'],
] as const

async function ProfileSections() {
  await connection()
  const db = getDb()
  const profile = getProfile(db)
  return (
    <>
      <nav aria-label="Secciones del perfil" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {SECTIONS.map(([anchor, label]) => (
          <a key={anchor} href={`#${anchor}`} className="text-accent underline-offset-2 hover:underline">{label}</a>
        ))}
      </nav>
      <div className="mt-4 flex max-w-4xl flex-col gap-4">
        <BasicSection profile={profile} />
        <SalarySection profile={profile} />
        <ModesSection profile={profile} />
        <MasterCvSection masterCv={profile.masterCv} />
        <CvVersionsSection versions={listCvVersions(db)} />
        <TruthRulesSection rules={listTruthRules(db)} />
        <ForbiddenPhrasesSection phrases={listForbiddenPhrases(db)} />
        <CasesSection cases={listCases(db)} />
        <SkillsSection skills={listSkills(db)} />
        <RoleTypesSection roleTypes={profile.roleTypes} />
      </div>
    </>
  )
}

export default function ProfilePage() {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Perfil</h1>
      <Suspense fallback={<p className="mt-4 text-sm text-ink-faint" role="status">Cargando el perfil…</p>}>
        <ProfileSections />
      </Suspense>
    </>
  )
}
