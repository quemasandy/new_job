import fs from 'node:fs'
import path from 'node:path'
import { format } from 'date-fns'
import { closeDb, getDb } from '../src/db/client'
import { databaseHasData, seedSampleData } from '../src/db/seed-data'

// Developer tool: fills the database (JAS_DB_PATH or data/jas.db) with fictitious sample data.
// `--reset` first copies the current database next to it, then replaces it. Never run from the UI.

const RESET_FLAG = '--reset'

function dbFile(): string {
  return process.env.JAS_DB_PATH ?? path.join(process.cwd(), 'data', 'jas.db')
}

function main(): number {
  const reset = process.argv.slice(2).includes(RESET_FLAG)
  let db = getDb()

  if (databaseHasData(db)) {
    if (!reset) {
      console.error(`La base ya tiene datos. Usa ${RESET_FLAG} para reemplazarla (se guarda una copia antes).`)
      return 1
    }
    const file = dbFile()
    closeDb()
    const backup = path.join(path.dirname(file), `jas-antes-de-reset-${format(new Date(), 'yyyyMMdd-HHmmss')}.db`)
    fs.copyFileSync(file, backup)
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${file}${suffix}`, { force: true })
    console.log(`Copia de la base anterior: ${backup}`)
    db = getDb()
  }

  const { leads } = seedSampleData(db)
  console.log(`Datos de ejemplo creados: ${leads} oportunidades en ${dbFile()}`)
  return 0
}

let code = 1
try {
  code = main()
} finally {
  closeDb()
}
process.exit(code)
