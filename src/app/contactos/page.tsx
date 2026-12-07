import { Suspense } from 'react'
import { connection } from 'next/server'
import { getDb } from '@/db/client'
import { listCompanies } from '@/db/repo/companies'
import { listContacts } from '@/db/repo/contacts'
import { ContactTable } from '@/components/contacts/contact-table'

async function Contacts() {
  await connection()
  const db = getDb()
  const companies = listCompanies(db).map((c) => ({ id: c.id, name: c.name }))
  return <ContactTable rows={listContacts(db)} companies={companies} now={new Date()} />
}

export default function ContactsPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Contactos</h1>
      <div className="mt-4">
        <Suspense fallback={<p className="text-sm text-ink-faint" role="status">Cargando contactos…</p>}>
          <Contacts />
        </Suspense>
      </div>
    </>
  )
}
