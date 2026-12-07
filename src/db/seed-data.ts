import { addDays, setHours, startOfDay, subDays } from 'date-fns'
import type {
  Assignee, Channel, CloseReason, OpportunityKind, Stage, Substate,
} from '../domain/pipeline'
import type { Criterion, SubScores } from '../domain/score-criteria'
import type { DB } from './client'
import { companies, cvVersions, opportunities } from './schema'
import type { Blocker, Contact, Offer } from './schema'
import { addNote } from './repo/activities'
import { markResponse, recordApplication, recordFollowUp, setAck } from './repo/applications'
import { addManualBlocker } from './repo/blockers'
import { findOrCreateCompany, setCompanyList, updateCompany } from './repo/companies'
import { addContact } from './repo/contacts'
import { upsertOffer } from './repo/offers'
import {
  closeOpportunity, createOpportunity, moveStage, setScores, setSubstate, updateFacts,
  type OpportunityFacts,
} from './repo/opportunities'
import { openTasksOf } from './repo/opportunity-tasks'
import { getSettings, updateSettings } from './repo/settings'
import { listStrategies } from './repo/strategies'
import { addTask, rescheduleTask } from './repo/tasks'

// Sample data for development and screenshots: a believable job search, built only through the
// repository functions with backdated timestamps (relative to `now`) so that stage history,
// stalls, overdue tasks and the dashboard look real. Fictitious companies and people only.

type StrategyKey = 'general' | 'nubank' | 'partners'
const STRATEGY_NAMES: Record<StrategyKey, string> = {
  general: 'Búsqueda general',
  nubank: 'Nubank',
  partners: 'Socios Anthropic (plan B)',
}

const CV_GENERAL = 'CV general'
const CV_IA = 'CV IA aplicada'
const CV_INTERNAL = 'CV interno de la consultora'
type CvKey = 'general' | 'ia'
const CV_LABELS: Record<CvKey, string> = { general: CV_GENERAL, ia: CV_IA }

type CompanySeed = {
  industry: string
  size: string
  slug: string
  ats: string
  isConsultancy?: boolean
  rating: number
  reviews: number
}
const COMPANIES: Record<string, CompanySeed> = {
  'Nimbus Labs': { industry: 'IA', size: '51-200', slug: 'nimbus-labs', ats: 'Greenhouse', rating: 4.4, reviews: 212 },
  'Orbital Pay': { industry: 'Pagos', size: '201-500', slug: 'orbital-pay', ats: 'Lever', rating: 4.1, reviews: 340 },
  'Quantia Health': { industry: 'Salud digital', size: '51-200', slug: 'quantia-health', ats: 'Ashby', rating: 3.9, reviews: 95 },
  'Lumen Data': {
    industry: 'Consultoría tecnológica', size: '201-500', slug: 'lumen-data', ats: 'Lever',
    isConsultancy: true, rating: 3.6, reviews: 48,
  },
  'Atlas Robotics': { industry: 'IA', size: '11-50', slug: 'atlas-robotics', ats: 'Greenhouse', rating: 4.2, reviews: 160 },
  'Verde Energy': { industry: 'Energía', size: '501-1000', slug: 'verde-energy', ats: 'Ashby', rating: 3.2, reviews: 30 },
}

type ContactSeed = {
  company: string
  name: string
  role: string
  kind: Contact['kind']
  email?: string
}
const CONTACTS: Record<string, ContactSeed> = {
  ivan: { company: 'Nimbus Labs', name: 'Iván Soto', role: 'Staff Engineer', kind: 'referral' },
  lucia: { company: 'Nimbus Labs', name: 'Lucía Ferrer', role: 'Talent Partner', kind: 'recruiter', email: 'talento@nimbus-labs.example' },
  camila: { company: 'Atlas Robotics', name: 'Camila Reyes', role: 'Ingeniera de ML', kind: 'referral' },
  tomas: { company: 'Orbital Pay', name: 'Tomás Aguilar', role: 'Ingeniero de plataforma', kind: 'referral' },
  paula: { company: 'Orbital Pay', name: 'Paula Medina', role: 'Engineering Manager', kind: 'hiring_manager' },
  nicolas: { company: 'Lumen Data', name: 'Nicolás Prieto', role: 'Reclutador técnico', kind: 'recruiter', email: 'talento@lumen-data.example' },
  sofia: { company: 'Quantia Health', name: 'Sofía Barrios', role: 'Talent Partner', kind: 'recruiter', email: 'talento@quantia-health.example' },
}

/** Amount, currency (default USD) and period (default month). */
type Pay = [amount: number, currency?: string, period?: 'hour' | 'month' | 'year']

type OfferStep = {
  amount: number
  currency: string
  period: Offer['period']
  benefits?: string
  contractMode?: string
  /** Days from today to the deadline. */
  deadlineIn?: number
  decision?: Offer['decision']
}

/** One thing that happened to a lead, `d` days ago. Steps of a lead go from oldest to newest. */
type Step =
  | { d: number; move: Stage; substate?: Substate }
  | { d: number; apply: Channel; cv?: CvKey; contact?: string; note?: string }
  | { d: number; ack: 'generic' | 'role' }
  | { d: number; respond: true }
  | { d: number; followUp: true }
  | { d: number; substate: Substate; evidence: string }
  | { d: number; block: string; resolver?: Blocker['resolver']; next?: string }
  | { d: number; offer: OfferStep }
  | { d: number; note: string }
  | {
    d: number
    close: CloseReason
    note?: string
    companyFeedback?: string
    ourHypotheses?: string
    doNotReapply?: boolean
    /** Days from today; negative = already due (shows up in Hoy). */
    reactivateIn?: number
  }

type ExtraTask = { title: string; assignee: Assignee; due: number }

type LeadSpec = {
  company: string
  title: string
  strategy: StrategyKey
  /** Days ago it was found. */
  born: number
  source?: string
  kind?: OpportunityKind
  role?: string
  /** Salary of the posting; null = unpublished. Omit `pay` and set `facts: false` to leave it unevaluated. */
  pay?: Pay | null
  facts?: false
  remote?: 'yes' | 'no'
  verified?: boolean
  /** Days the posting was already up when found. */
  posted?: number
  /** Average sub-score. */
  score?: number
  steps?: Step[]
  /** Days from today of the lead's stage task (negative = overdue). */
  due?: number
  tasks?: ExtraTask[]
}

const RESPONSE_EVIDENCE = {
  generic: 'Correo automático: «Hemos recibido tu postulación y la revisaremos pronto».',
  role: 'Correo del equipo de talento: «Recibimos tu postulación para este cargo».',
} as const

const LEADS: LeadSpec[] = [
  // ---- Descubierta
  { company: 'Nimbus Labs', title: 'Ingeniero/a de IA aplicada', strategy: 'general', born: 1, source: 'greenhouse', facts: false },
  { company: 'Quantia Health', title: 'Backend Engineer (Historias clínicas)', strategy: 'general', born: 4, source: 'ashby', role: 'Backend', pay: null },
  { company: 'Orbital Pay', title: 'Integrations Engineer', strategy: 'general', born: 3, source: 'lever', role: 'Integraciones', pay: [2800] },
  { company: 'Atlas Robotics', title: 'Forward Deployed Engineer (Robótica)', strategy: 'partners', born: 9, source: 'greenhouse', facts: false, due: -2 },
  {
    company: 'Verde Energy', title: 'Ingeniero/a de plataforma de datos', strategy: 'partners', born: 0, source: 'ashby',
    role: 'Plataforma', pay: [3800], verified: false,
    tasks: [{ title: 'Verificar la vacante en el sitio oficial', assignee: 'agent', due: 0 }],
  },
  // ---- Calificada
  { company: 'Nimbus Labs', title: 'Staff Backend (Plataforma)', strategy: 'general', born: 8, source: 'greenhouse', role: 'Plataforma', pay: [5200], score: 82, due: -1 },
  { company: 'Lumen Data', title: 'Ingeniero/a de datos senior', strategy: 'partners', born: 5, source: 'lever', role: 'Datos', pay: [3600], score: 68, due: 0 },
  {
    company: 'Quantia Health', title: 'Platform Engineer', strategy: 'general', born: 3, source: 'ashby', role: 'Plataforma', pay: [4300], score: 74, due: 2,
    steps: [{ d: 1, block: 'Esperar la respuesta de la empresa sobre la modalidad de contrato', resolver: 'company', next: 'Reenviar la consulta a talento si no responden el viernes' }],
  },
  {
    company: 'Orbital Pay', title: 'Backend Engineer (Pagos)', strategy: 'nubank', born: 2, source: 'lever', role: 'Backend', pay: [4800], score: 91, due: 1,
    tasks: [{ title: 'Redactar el borrador del mensaje de postulación', assignee: 'agent', due: 1 }],
  },
  // ---- Preparación
  { company: 'Nimbus Labs', title: 'Solutions Engineer (IA)', strategy: 'general', born: 10, source: 'greenhouse', role: 'IA aplicada', pay: [4600], score: 88, steps: [{ d: 4, move: 'preparing' }], due: 0 },
  {
    company: 'Atlas Robotics', title: 'Applied AI Engineer', strategy: 'partners', born: 9, source: 'greenhouse', role: 'IA aplicada', pay: [4100], score: 79,
    steps: [{ d: 7, move: 'preparing' }], due: -2,
  },
  {
    company: 'Orbital Pay', title: 'Senior Backend (Open Banking)', strategy: 'nubank', born: 6, source: 'lever', role: 'Backend', pay: [5000], score: 85,
    steps: [{ d: 1, move: 'preparing' }], due: 1,
    tasks: [{ title: 'Preparar el CV adaptado a Open Banking', assignee: 'agent', due: 0 }],
  },
  {
    company: 'Quantia Health', title: 'Ingeniero/a de integraciones HL7', strategy: 'general', born: 7, source: 'ashby', role: 'Integraciones', pay: [3900], score: 72,
    steps: [
      { d: 2, move: 'preparing' },
      { d: 1, block: 'Falta aprobar la carta de presentación', resolver: 'me', next: 'Revisar el borrador y aprobarlo' },
    ],
  },
  // ---- Postulada
  {
    company: 'Nimbus Labs', title: 'Backend Engineer (Core API)', strategy: 'general', born: 22, source: 'greenhouse', role: 'Backend', pay: [5500], score: 90,
    steps: [
      { d: 20, move: 'preparing' },
      { d: 18, apply: 'ats', cv: 'general' },
      { d: 15, ack: 'generic' },
      { d: 12, followUp: true },
    ],
    due: -3,
  },
  {
    company: 'Atlas Robotics', title: 'Ingeniero/a FDE', strategy: 'partners', born: 14, source: 'lever', role: 'IA aplicada', pay: [4700], score: 77,
    steps: [
      { d: 12, move: 'preparing' },
      { d: 10, apply: 'referral', cv: 'ia', contact: 'camila' },
      { d: 8, ack: 'role' },
    ],
    due: 1,
  },
  {
    company: 'Lumen Data', title: 'Data Platform Engineer', strategy: 'partners', born: 12, source: 'lever', role: 'Datos', pay: [3400], score: 66,
    steps: [{ d: 9, move: 'preparing' }, { d: 7, apply: 'recruiter', cv: 'general', contact: 'nicolas' }],
  },
  {
    company: 'Orbital Pay', title: 'Staff Integrations Engineer', strategy: 'nubank', born: 10, source: 'lever', role: 'Integraciones', pay: [5600], score: 93,
    steps: [
      { d: 6, move: 'preparing' },
      { d: 4, apply: 'direct_message', cv: 'ia', contact: 'paula', note: 'Mensaje directo a la responsable del equipo' },
    ],
  },
  {
    company: 'Nimbus Labs', title: 'ML Platform Engineer', strategy: 'general', born: 5, source: 'greenhouse', role: 'Plataforma', pay: [4900], score: 84,
    steps: [{ d: 3, move: 'preparing' }, { d: 2, apply: 'ats', cv: 'general' }],
  },
  {
    company: 'Quantia Health', title: 'Backend Engineer (Telemedicina)', strategy: 'general', born: 6, source: 'ashby', role: 'Backend', pay: [4400], score: 71,
    steps: [{ d: 1, move: 'preparing' }, { d: 0, apply: 'direct_message', cv: 'ia', contact: 'sofia' }],
  },
  // ---- Screening
  {
    company: 'Nimbus Labs', title: 'Senior Backend Engineer (Inferencia)', strategy: 'general', born: 30, source: 'greenhouse', role: 'Backend', pay: [5800], score: 88,
    steps: [
      { d: 27, move: 'preparing' },
      { d: 24, apply: 'recruiter', cv: 'ia', contact: 'lucia' },
      { d: 21, ack: 'role' },
      { d: 19, respond: true },
      { d: 18, move: 'screening' },
      { d: 17, note: 'Llamada de 30 minutos con talento: el equipo trabaja en inglés y en zona horaria de Europa.' },
    ],
    due: 0,
  },
  {
    company: 'Atlas Robotics', title: 'Ingeniero/a de IA aplicada (Robótica)', strategy: 'partners', born: 26, source: 'greenhouse', role: 'IA aplicada', pay: [4500], score: 81,
    steps: [
      { d: 23, move: 'preparing' },
      { d: 20, apply: 'ats', cv: 'general' },
      { d: 19, ack: 'generic' },
      { d: 12, respond: true },
      { d: 10, move: 'screening' },
    ],
    due: -3,
  },
  {
    company: 'Orbital Pay', title: 'Integration Architect', strategy: 'nubank', born: 21, source: 'lever', role: 'Integraciones', pay: [5300], score: 86,
    steps: [
      { d: 18, move: 'preparing' },
      { d: 16, apply: 'referral', cv: 'ia', contact: 'tomas' },
      { d: 9, respond: true },
      { d: 8, move: 'screening' },
    ],
    due: 1,
  },
  // ---- Entrevistas
  {
    company: 'Nimbus Labs', title: 'Forward Deployed Engineer', strategy: 'general', born: 40, source: 'greenhouse', role: 'IA aplicada', pay: [6000], score: 92,
    steps: [
      { d: 36, move: 'preparing' },
      { d: 33, apply: 'referral', cv: 'ia', contact: 'ivan' },
      { d: 31, ack: 'role' },
      { d: 29, respond: true },
      { d: 22, move: 'screening' },
      { d: 6, move: 'interviewing' },
      { d: 3, substate: 'technical_test', evidence: 'Correo con el enlace a la prueba técnica de 3 horas.' },
    ],
    due: 2,
  },
  {
    company: 'Quantia Health', title: 'Principal Backend Engineer', strategy: 'general', born: 35, source: 'ashby', role: 'Backend', pay: [5100], score: 83,
    steps: [
      { d: 31, move: 'preparing' },
      { d: 28, apply: 'ats', cv: 'general' },
      { d: 24, respond: true },
      { d: 20, move: 'screening' },
      { d: 12, move: 'interviewing' },
      { d: 3, substate: 'final_evaluation', evidence: 'Agendaron la entrevista con el CTO.' },
    ],
    due: -1,
  },
  {
    company: 'Lumen Data', title: 'Staff Data Engineer (IA)', strategy: 'partners', born: 33, source: 'lever', role: 'Datos', pay: [4400], score: 76,
    steps: [
      { d: 29, move: 'preparing' },
      { d: 26, apply: 'recruiter', cv: 'general', contact: 'nicolas' },
      { d: 19, move: 'screening' },
      { d: 9, move: 'interviewing' },
      { d: 2, block: 'Esperar las fechas de la ronda final', resolver: 'company', next: 'Escribir a la reclutadora si no hay fechas el lunes' },
    ],
    due: 1,
  },
  // ---- Oferta
  {
    company: 'Atlas Robotics', title: 'Senior Applied AI Engineer', strategy: 'partners', born: 55, source: 'greenhouse', role: 'IA aplicada', pay: [5200], score: 89,
    steps: [
      { d: 50, move: 'preparing' },
      { d: 45, apply: 'referral', cv: 'ia', contact: 'camila' },
      { d: 40, respond: true },
      { d: 36, move: 'screening' },
      { d: 28, move: 'interviewing' },
      {
        d: 3,
        offer: {
          amount: 62000, currency: 'EUR', period: 'year', benefits: '25 días de vacaciones y presupuesto para equipo remoto',
          contractMode: 'contractor', deadlineIn: 4, decision: 'negotiating',
        },
      },
    ],
    due: 0,
  },
  {
    company: 'Orbital Pay', title: 'Lead Backend Engineer', strategy: 'nubank', born: 48, source: 'lever', role: 'Backend', pay: [5900], score: 87,
    steps: [
      { d: 44, move: 'preparing' },
      { d: 38, apply: 'recruiter', cv: 'general', contact: 'paula' },
      { d: 31, move: 'screening' },
      { d: 22, move: 'interviewing' },
      { d: 6, offer: { amount: 6200, currency: 'USD', period: 'month', contractMode: 'contractor', deadlineIn: 9, decision: 'pending' } },
    ],
    due: 2,
  },
  // ---- Contratado
  {
    company: 'Verde Energy', title: 'Proyecto: tablero de eficiencia energética', strategy: 'partners', born: 70, kind: 'project', source: 'manual',
    role: 'Datos', pay: [4000], score: 78,
    steps: [
      { d: 65, move: 'preparing' },
      { d: 62, apply: 'direct_message', cv: 'general', note: 'Propuesta enviada al gerente de operaciones' },
      { d: 58, respond: true },
      { d: 55, move: 'screening' },
      { d: 49, move: 'interviewing' },
      { d: 38, offer: { amount: 4000, currency: 'USD', period: 'month', contractMode: 'contractor', decision: 'accepted' } },
      { d: 30, move: 'hired', substate: 'onboarding' },
    ],
  },
  // ---- Cerradas: descartadas por las reglas
  { company: 'Verde Energy', title: 'Backend Engineer (Medición)', strategy: 'general', born: 12, source: 'ashby', role: 'Backend', pay: [4200], score: 70 },
  { company: 'Quantia Health', title: 'Backend Jr (solo con residencia)', strategy: 'general', born: 15, source: 'ashby', role: 'Backend', pay: [3500], remote: 'no' },
  { company: 'Nimbus Labs', title: 'Ingeniero/a de soporte técnico', strategy: 'general', born: 20, source: 'greenhouse', role: 'Soporte', pay: [1800] },
  { company: 'Lumen Data', title: 'Desarrollador/a junior', strategy: 'partners', born: 16, source: 'lever', role: 'Backend', pay: [2200] },
  { company: 'Lumen Data', title: 'Analista de datos', strategy: 'partners', born: 18, source: 'lever', role: 'Datos', pay: [3300], score: 52 },
  // ---- Cerradas: con historia
  {
    company: 'Quantia Health', title: 'Backend Engineer (Facturación clínica)', strategy: 'general', born: 45, source: 'ashby', role: 'Backend', pay: [4600], score: 80,
    steps: [
      { d: 41, move: 'preparing' },
      { d: 38, apply: 'ats', cv: 'general' },
      { d: 32, respond: true },
      { d: 30, move: 'screening' },
      {
        d: 22, close: 'rejected', note: 'Rechazo por correo tras el screening',
        companyFeedback: 'Buscan más experiencia en HL7 y despliegues on-premise.',
        ourHypotheses: 'Mi caso de integraciones no se explicó con suficiente detalle en la primera llamada.',
      },
    ],
  },
  {
    company: 'Orbital Pay', title: 'Senior Platform Engineer', strategy: 'nubank', born: 60, source: 'lever', role: 'Plataforma', pay: [5400], score: 84,
    steps: [
      { d: 56, move: 'preparing' },
      { d: 52, apply: 'direct_message', cv: 'ia', contact: 'tomas' },
      { d: 50, ack: 'role' },
      { d: 48, respond: true },
      { d: 44, move: 'screening' },
      { d: 36, move: 'interviewing' },
      {
        d: 25, close: 'rejected', note: 'Rechazo tras la ronda de entrevistas',
        companyFeedback: 'Cubrieron la vacante con una candidatura interna; piden no volver a postular por 12 meses.',
        doNotReapply: true,
      },
    ],
  },
  {
    company: 'Lumen Data', title: 'Ingeniero/a de datos (consultoría)', strategy: 'partners', born: 50, source: 'lever', role: 'Datos', pay: [3200], score: 64,
    steps: [
      { d: 46, move: 'preparing' },
      { d: 42, apply: 'ats', cv: 'general' },
      { d: 37, followUp: true },
      { d: 30, followUp: true },
      {
        d: 23, close: 'no_response', note: 'Sin respuesta tras dos seguimientos',
        ourHypotheses: 'Postulé 18 días después de la publicación y por el portal, sin contacto interno.',
      },
    ],
  },
  {
    company: 'Atlas Robotics', title: 'Research Engineer', strategy: 'partners', born: 40, source: 'greenhouse', role: 'IA aplicada', pay: [4800], score: 80,
    steps: [
      { d: 36, move: 'preparing' },
      { d: 32, apply: 'referral', cv: 'ia', contact: 'camila' },
      { d: 26, respond: true },
      { d: 24, move: 'screening' },
      {
        d: 20, close: 'paused', note: 'Pausaron la contratación hasta el próximo trimestre',
        companyFeedback: 'Congelamiento de contrataciones; retomarán la búsqueda en el nuevo trimestre.',
        reactivateIn: -3,
      },
    ],
  },
  {
    company: 'Nimbus Labs', title: 'Backend Engineer (Facturación)', strategy: 'general', born: 35, source: 'greenhouse', role: 'Backend', pay: [4900], score: 75,
    steps: [{ d: 20, close: 'expired', note: 'La publicación fue retirada del sitio de empleo' }],
  },
  {
    company: 'Quantia Health', title: 'Ingeniero/a de plataforma (con reubicación)', strategy: 'general', born: 62, source: 'ashby', role: 'Plataforma', pay: [4000], score: 73,
    steps: [
      { d: 58, move: 'preparing' },
      { d: 52, apply: 'recruiter', cv: 'general', contact: 'sofia' },
      { d: 45, move: 'screening' },
      { d: 38, move: 'interviewing' },
      { d: 28, offer: { amount: 3300, currency: 'USD', period: 'month', contractMode: 'direct', decision: 'declined' } },
      {
        d: 24, close: 'declined', note: 'Declinamos la oferta',
        ourHypotheses: 'La oferta exigía reubicación y quedaba por debajo de mi piso salarial.',
      },
    ],
  },
]

const SUB_SCORE_OFFSETS: Record<Criterion, [number, string]> = {
  fit: [4, 'Coincide con mi experiencia en integraciones y backend'],
  compensation: [-3, 'Dentro del rango esperado'],
  growth: [2, 'Posibilidad de crecer hacia IA aplicada'],
  company_quality: [-2, 'Reputación razonable según las reseñas'],
  hire_probability: [-1, 'Perfil cercano al que piden'],
}

function subScores(avg: number): SubScores {
  const clamp = (n: number) => Math.min(100, Math.max(0, n))
  return Object.fromEntries(
    (Object.keys(SUB_SCORE_OFFSETS) as Criterion[]).map((c) => {
      const [offset, reason] = SUB_SCORE_OFFSETS[c]
      return [c, { score: clamp(avg + offset), reason }]
    }),
  ) as SubScores
}

/** Whether the database already holds leads or companies (the default strategies, settings and profile do not count). */
export function databaseHasData(db: DB): boolean {
  return db.select({ id: opportunities.id }).from(opportunities).limit(1).get() !== undefined
    || db.select({ id: companies.id }).from(companies).limit(1).get() !== undefined
}

/**
 * Fills an empty database with ~40 fictitious leads across the three default strategies and every
 * stage, with blockers, tasks, applications, an offer and closed leads. Everything goes through the
 * repo functions in one transaction. Returns the number of leads created.
 */
export function seedSampleData(db: DB, now = new Date()): { leads: number } {
  const at = (days: number) => subDays(now, days)
  const dueDate = (days: number) => setHours(addDays(startOfDay(now), days), 17)

  return db.transaction(() => {
    const strategyIds = Object.fromEntries(
      (Object.keys(STRATEGY_NAMES) as StrategyKey[]).map((key) => {
        const strategy = listStrategies(db).find((s) => s.name === STRATEGY_NAMES[key])
        if (!strategy) throw new Error(`Falta la estrategia «${STRATEGY_NAMES[key]}»`)
        return [key, strategy.id]
      }),
    ) as Record<StrategyKey, number>

    // The offer in euros needs a rate to be normalized to USD/month.
    const settings = getSettings(db)
    if (!Object.keys(settings.fxRates).some((c) => c.toUpperCase() === 'EUR')) {
      updateSettings(db, { fxRates: { ...settings.fxRates, EUR: 1.08 } })
    }

    const companyIds = new Map<string, number>()
    for (const [name, c] of Object.entries(COMPANIES)) {
      const company = findOrCreateCompany(db, name)
      updateCompany(db, company.id, {
        industry: c.industry,
        size: c.size,
        website: `https://${c.slug}.example`,
        careersUrl: `https://${c.slug}.example/empleo`,
        ats: c.ats,
        isConsultancy: c.isConsultancy ?? false,
        reputationRating: c.rating,
        reputationReviews: c.reviews,
        reputationSourceUrl: `https://opiniones.example/${c.slug}`,
        reputationOrigin: 'manual',
        source: 'manual',
      })
      companyIds.set(name, company.id)
    }
    const listCompany = (strategy: StrategyKey, name: string, list: 'excluded' | 'exception' | 'plan_b') =>
      setCompanyList(db, strategyIds[strategy], companyIds.get(name)!, list)
    listCompany('general', 'Verde Energy', 'excluded')
    listCompany('general', 'Orbital Pay', 'exception')
    listCompany('partners', 'Atlas Robotics', 'plan_b')
    listCompany('partners', 'Lumen Data', 'plan_b')

    const cvIds = new Map<string, number>()
    const addCv = (label: string, status: 'allowed' | 'forbidden', notes: string) =>
      cvIds.set(label, db.insert(cvVersions).values({
        label, status, notes, fileName: `${label.toLowerCase().replace(/\s+/g, '-')}.pdf`, createdAt: at(90), updatedAt: at(90),
      }).returning().get().id)
    addCv(CV_GENERAL, 'allowed', 'Versión base para postulaciones generales')
    addCv(CV_IA, 'allowed', 'Enfocado en IA aplicada y casos de integración')
    addCv(CV_INTERNAL, 'forbidden', 'Contiene texto interno de la consultora: no usar')

    const contactIds = new Map<string, number>()
    const contactId = (key: string, when: Date): number => {
      const known = contactIds.get(key)
      if (known !== undefined) return known
      const c = CONTACTS[key]
      const slug = COMPANIES[c.company].slug
      const contact = addContact(db, {
        companyId: companyIds.get(c.company)!,
        name: c.name,
        role: c.role,
        kind: c.kind,
        sourceUrl: `https://${slug}.example/equipo`,
        ...(c.email ? { email: c.email, emailSourceUrl: `https://${slug}.example/equipo` } : {}),
      }, {}, when)
      contactIds.set(key, contact.id)
      return contact.id
    }

    LEADS.forEach((spec, index) => {
      const slug = COMPANIES[spec.company].slug
      const source = spec.source ?? 'manual'
      const author = source === 'manual' ? 'me' : 'agent'
      const born = at(spec.born)
      const created = createOpportunity(db, {
        companyName: spec.company,
        title: spec.title,
        url: `https://${slug}.example/empleo/${100 + index}`,
        source,
        externalId: source === 'manual' ? undefined : `${source}-${100 + index}`,
        strategyId: strategyIds[spec.strategy],
        kind: spec.kind,
      }, { author }, born)
      if (!created.ok) throw new Error(`Oportunidad duplicada: ${spec.title}`)
      const id = created.opportunity.id

      if (spec.facts !== false && spec.pay !== undefined) {
        const facts: OpportunityFacts = {
          postedAt: at(spec.born + (spec.posted ?? 3)),
          verified: spec.verified ?? true,
          remoteFromCountry: spec.remote ?? 'yes',
          contractModes: ['contractor'],
          roleType: spec.role ?? null,
          seniority: 'Senior',
          ...(spec.pay
            ? {
              salaryMin: spec.pay[0],
              salaryCurrency: spec.pay[1] ?? 'USD',
              salaryPeriod: spec.pay[2] ?? 'month',
              salaryType: 'published' as const,
            }
            : {}),
        }
        updateFacts(db, id, facts, { author }, born)
      }
      if (spec.score !== undefined) setScores(db, id, subScores(spec.score), { author }, born)

      let lastApplication: number | null = null
      const application = () => {
        if (lastApplication === null) throw new Error(`«${spec.title}» no tiene postulación`)
        return lastApplication
      }
      for (const step of spec.steps ?? []) {
        const when = at(step.d)
        if ('move' in step) {
          moveStage(db, id, step.move, { substate: step.substate }, when)
        } else if ('apply' in step) {
          const app = recordApplication(db, id, {
            channel: step.apply,
            sentAt: when,
            cvVersionId: step.cv ? cvIds.get(CV_LABELS[step.cv]) : undefined,
            contactId: step.contact ? contactId(step.contact, when) : undefined,
            note: step.note,
          }, {}, when)
          lastApplication = app.id
        } else if ('ack' in step) {
          setAck(db, application(), { type: step.ack, evidence: RESPONSE_EVIDENCE[step.ack], at: when }, {}, when)
        } else if ('respond' in step) {
          markResponse(db, application(), when, {}, when)
        } else if ('followUp' in step) {
          recordFollowUp(db, id, {}, when)
        } else if ('substate' in step) {
          setSubstate(db, id, step.substate, { evidence: step.evidence }, when)
        } else if ('block' in step) {
          addManualBlocker(db, id, { description: step.block, resolver: step.resolver ?? 'me', nextStep: step.next }, {}, when)
        } else if ('offer' in step) {
          const o = step.offer
          upsertOffer(db, id, {
            originalAmount: o.amount,
            currency: o.currency,
            period: o.period,
            benefits: o.benefits,
            contractMode: o.contractMode,
            deadline: o.deadlineIn !== undefined ? dueDate(o.deadlineIn) : undefined,
            decision: o.decision,
          }, {}, when)
        } else if ('close' in step) {
          closeOpportunity(db, id, step.close, {
            note: step.note,
            companyFeedback: step.companyFeedback,
            ourHypotheses: step.ourHypotheses,
            doNotReapply: step.doNotReapply,
            reactivateAt: step.reactivateIn !== undefined ? addDays(now, step.reactivateIn) : undefined,
          }, when)
        } else {
          addNote(db, { opportunityId: id, summary: step.note, author: 'me' }, when)
        }
      }

      if (spec.due !== undefined) {
        const stageTask = openTasksOf(db, id).find((t) => t.assignee === 'me' && t.kind !== 'resolve_blockers')
        if (stageTask) rescheduleTask(db, stageTask.id, dueDate(spec.due), {}, now)
      }
      for (const t of spec.tasks ?? []) {
        addTask(db, { opportunityId: id, title: t.title, kind: 'other', assignee: t.assignee, dueAt: dueDate(t.due) }, {
          author: t.assignee,
        }, now)
      }
    })

    return { leads: LEADS.length }
  })
}
