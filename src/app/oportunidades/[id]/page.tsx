import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { getDb } from '@/db/client'
import { FACT_LABELS, previewFacts } from '@/db/repo/opportunities'
import { loadOpportunityPage } from '@/db/repo/opportunity-page'
import { leadFlags } from '@/db/repo/opportunity-views'
import { ApplicationsSection } from '@/components/opportunity/applications'
import { BlockersSection } from '@/components/opportunity/blockers'
import { ContactsSection } from '@/components/opportunity/contacts'
import { DocumentsSection } from '@/components/opportunity/documents'
import { FactsForm } from '@/components/opportunity/facts-form'
import { Header } from '@/components/opportunity/header'
import { LogSection } from '@/components/opportunity/log'
import { OfferSection } from '@/components/opportunity/offer'
import { RulesSection } from '@/components/opportunity/rules'
import { ScoresSection } from '@/components/opportunity/scores'
import { TasksSection } from '@/components/opportunity/tasks'
import { DEFAULT_THRESHOLD, DEFAULT_WEIGHTS } from '@/domain/qualification'

type Params = Promise<{ id: string }>

async function Lead({ params }: { params: Params }) {
  await connection()
  const { id: raw } = await params
  const id = /^\d+$/.test(raw) ? Number(raw) : 0
  if (!Number.isSafeInteger(id) || id <= 0) notFound()

  const db = getDb()
  const now = new Date()
  const page = loadOpportunityPage(db, id, now)
  if (!page) notFound()
  const { detail } = page
  const o = detail.opportunity
  const active = o.status === 'active'
  const openBlockers = detail.blockers.filter((b) => b.resolvedAt === null).length

  return (
    <div className="flex flex-col gap-4">
      <Header detail={detail} openBlockers={openBlockers} flags={leadFlags(o, openBlockers)} moveDefaults={page.moveDefaults} />
      {/* DOM order = reading order: what needs action first, then the facts behind it. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <div className="flex flex-col gap-4">
          <BlockersSection blockers={detail.blockers} opportunityId={id} active={active} />
          <TasksSection tasks={detail.tasks} opportunityId={id} active={active} now={now} />
          <ApplicationsSection
            opportunityId={id}
            applications={detail.applications}
            active={active}
            cvLabels={page.cvLabels}
            cvVersions={page.cvVersions}
            contacts={detail.contacts}
            companyContacts={page.companyContacts}
          />
          <ContactsSection opportunityId={id} contacts={detail.contacts} companyContacts={page.companyContacts} />
          <OfferSection opportunityId={id} offer={detail.offer} currencies={page.currencies} />
          <DocumentsSection documents={detail.documents} />
        </div>
        <div className="flex flex-col gap-4">
          <FactsForm opportunity={o} labels={FACT_LABELS} currencies={page.currencies} initialPreview={previewFacts(db, id, {}, now)} />
          <RulesSection detail={detail} />
          <ScoresSection
            opportunityId={id}
            subScores={o.subScores}
            score={o.score}
            weights={detail.strategy?.weights ?? DEFAULT_WEIGHTS}
            threshold={detail.strategy?.threshold ?? DEFAULT_THRESHOLD}
          />
          <LogSection opportunityId={id} activities={detail.activities} />
        </div>
      </div>
    </div>
  )
}

export default function OpportunityPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="text-sm text-ink-faint" role="status">Cargando la oportunidad…</p>}>
      <Lead params={params} />
    </Suspense>
  )
}
