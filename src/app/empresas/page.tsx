import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDb } from '@/db/client'
import { listAllCompanyLists, listCompanies } from '@/db/repo/companies'
import { CompanyTable, type CompanyRow } from '@/components/companies/company-table'

async function Companies() {
  await connection()
  const db = getDb()
  const lists = listAllCompanyLists(db)
  const rows: CompanyRow[] = listCompanies(db).map((c) => ({
    ...c,
    lists: lists.filter((l) => l.companyId === c.id),
  }))
  return <CompanyTable rows={rows} />
}

export default function CompaniesPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Empresas</h1>
      <div className="mt-4">
        <Suspense fallback={<p className="text-sm text-ink-faint" role="status">Cargando empresas…</p>}>
          <Companies />
        </Suspense>
      </div>
    </>
  )
}
