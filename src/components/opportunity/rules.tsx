import type { OpportunityDetail } from '@/db/repo/opportunity-views'
import { EFFECT_LABELS, FIELD_LABELS, describeRule, type RuleField } from '@/domain/rules'
import { Empty, Section } from './section'

const THRESHOLD = 'threshold'
const MISSING = 'missing:'

function approvedLabel(entry: string, detail: OpportunityDetail): string {
  if (entry === THRESHOLD) return 'Umbral de puntaje'
  if (entry.startsWith(MISSING)) {
    const field = entry.slice(MISSING.length) as RuleField
    return `Sin dato aceptado: ${FIELD_LABELS[field] ?? field}`
  }
  const rule = detail.strategy?.rules.find((r) => r.id === entry)
  return rule ? describeRule(rule) : `Regla ${entry} (ya no existe)`
}

export function RulesSection({ detail }: { detail: OpportunityDetail }) {
  const result = detail.opportunity.ruleResult
  const approved = detail.opportunity.approvedRuleIds
  const nothing = detail.firedRules.length === 0 && (result?.alerts.length ?? 0) === 0 && approved.length === 0
  return (
    <Section id="reglas" title="Reglas">
      {!result ? (
        <Empty>Aún no se evalúan las reglas. Guarda los datos para evaluarlas.</Empty>
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          {detail.firedRules.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {detail.firedRules.map((f) => (
                <li key={f.ruleId} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{f.label}</span>
                  <span className="text-ink-soft">{EFFECT_LABELS[f.effect]}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {result.alerts.length > 0 ? (
            <ul className="flex flex-col gap-1 text-warn">
              {result.alerts.map((a) => <li key={a}>Alerta: {a}</li>)}
            </ul>
          ) : null}
          {result.points !== 0 ? (
            <p className="text-ink-soft">Puntos por reglas: <strong className="text-ink">{result.points > 0 ? '+' : '−'}{Math.abs(result.points)}</strong></p>
          ) : null}
          {approved.length > 0 ? (
            <div>
              <h3 className="mb-1 text-[13px] font-medium text-ink-soft">Aprobado por ti</h3>
              <ul className="flex flex-col gap-1">
                {approved.map((a) => <li key={a} className="rounded bg-ok-tint px-2 py-1 text-ok">{approvedLabel(a, detail)}</li>)}
              </ul>
            </div>
          ) : null}
          {nothing ? <p className="text-ink-soft">Ninguna regla se activó.</p> : null}
        </div>
      )}
    </Section>
  )
}
