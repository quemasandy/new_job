import { eq } from 'drizzle-orm'
import { toUsdMonth } from '../../domain/money'
import { stageIndex } from '../../domain/pipeline'
import type { DB } from '../client'
import { offers } from '../schema'
import type { Offer } from '../schema'
import { leadRefs, logActivity, type AuthorOpts } from './activities'
import { moveStage } from './opportunities'
import { atomically, loadOpportunity } from './opportunity-tasks'
import { getSettings } from './settings'

// The offer of a lead (one per lead), kept in its original currency and normalized to USD/month.

export type OfferInput = {
  /** A number needs its currency and period in the same input. */
  originalAmount?: number | null
  /** Left out ⇒ the stored one (USD on a new offer). */
  currency?: string
  /** Left out ⇒ the stored one (month on a new offer). */
  period?: Offer['period']
  benefits?: string | null
  contractMode?: string | null
  deadline?: Date | null
  notes?: string | null
  decision?: Offer['decision']
}

const PERIOD_LABELS: Record<Offer['period'], string> = { hour: 'hora', month: 'mes', year: 'año' }

function amountText(o: Offer): string {
  if (o.salaryUsdMonth !== null) return `${o.salaryUsdMonth} USD/mes`
  if (o.originalAmount !== null) return `${o.originalAmount} ${o.currency}/${PERIOD_LABELS[o.period]}`
  return 'sin monto'
}

/**
 * Records the lead's offer, or updates it (optional fields left out keep their value), with the
 * amount normalized to USD/month. An active lead before Oferta moves there. An amount always comes
 * with its currency and period, and a stored amount is never reinterpreted under a new currency or
 * period given without it.
 */
export function upsertOffer(
  db: DB,
  opportunityId: number,
  input: OfferInput,
  opts: AuthorOpts = {},
  now = new Date(),
): Offer {
  const author = opts.author ?? 'me'
  return atomically(db, () => {
    const opp = loadOpportunity(db, opportunityId)
    const existing = db.select().from(offers).where(eq(offers.opportunityId, opportunityId)).get()
    if (typeof input.originalAmount === 'number' && (input.currency === undefined || input.period === undefined)) {
      throw new Error('Indica la moneda y el periodo del monto')
    }
    const currency = input.currency?.trim().toUpperCase() ?? existing?.currency ?? 'USD'
    const period = input.period ?? existing?.period ?? 'month'
    if (input.originalAmount === undefined && existing?.originalAmount != null
      && (currency !== existing.currency || period !== existing.period)) {
      throw new Error('Para cambiar la moneda o el periodo, indica también el monto')
    }
    const keep = <K extends keyof OfferInput & keyof Offer>(key: K, fallback: Offer[K]): Offer[K] =>
      (input[key] !== undefined ? input[key] : existing ? existing[key] : fallback) as Offer[K]
    const values = {
      originalAmount: keep('originalAmount', null),
      currency,
      period,
      benefits: keep('benefits', null),
      contractMode: keep('contractMode', null),
      deadline: keep('deadline', null),
      notes: keep('notes', null),
      decision: keep('decision', 'pending'),
    }
    const settings = getSettings(db)
    const salaryUsdMonth = toUsdMonth(
      { min: values.originalAmount, max: null, currency: values.currency, period: values.period },
      settings.fxRates,
      settings.hoursPerMonth,
    )
    const offer = existing
      ? db.update(offers).set({ ...values, salaryUsdMonth, updatedAt: now }).where(eq(offers.id, existing.id)).returning().get()
      : db.insert(offers).values({ opportunityId, ...values, salaryUsdMonth, createdAt: now, updatedAt: now }).returning().get()
    logActivity(db, {
      ...leadRefs(opp),
      type: 'offer_recorded',
      author,
      summary: `Oferta ${existing ? 'actualizada' : 'registrada'}: ${amountText(offer)}`,
      data: { offerId: offer.id, salaryUsdMonth, decision: offer.decision },
    }, now)
    if (opp.status === 'active' && stageIndex(opp.stage) < stageIndex('offer')) {
      moveStage(db, opp.id, 'offer', { author }, now)
    }
    return offer
  })
}
