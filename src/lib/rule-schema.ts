import { z } from 'zod'
import {
  EFFECTS, FIELD_DEFAULT_ON_MISSING, FIELD_KINDS, FIELD_LABELS, OPERATORS, RULE_FIELDS, VALUE_LABELS,
  operatorsFor, type Condition, type OnMissing, type Rule, type RuleField,
} from '@/domain/rules'

/** Parses "3,75" / "3.75"; null when it is not a finite number. */
export function parseDecimal(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (t === '' || !/^-?\d*\.?\d+$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

const rawValue = z.union([z.string(), z.array(z.string())]).optional()

/** A condition as typed in the editor: the value is raw text, or the checked values. */
export const conditionInputSchema = z.object({
  field: z.enum(RULE_FIELDS),
  operator: z.enum(OPERATORS),
  value: rawValue,
}).transform((c, ctx): Condition => {
  const fail = (message: string) => {
    ctx.addIssue({ code: 'custom', message })
    return z.NEVER
  }
  const label = FIELD_LABELS[c.field]
  if (!operatorsFor(c.field).includes(c.operator)) return fail(`Ese operador no sirve para ${label}`)
  const kind = FIELD_KINDS[c.field]
  const many = c.operator === 'in' || c.operator === 'not_in' || c.operator === 'any_in' || c.operator === 'none_in'
  const list = Array.isArray(c.value) ? c.value : typeof c.value === 'string' ? [c.value] : []
  const text = typeof c.value === 'string' ? c.value.trim() : Array.isArray(c.value) ? (c.value[0] ?? '').trim() : ''

  if (kind === 'boolean') return { field: c.field, operator: c.operator }
  if (kind === 'number') {
    const n = parseDecimal(text)
    return n === null ? fail(`Escribe un número en ${label}`) : { field: c.field, operator: c.operator, value: n }
  }
  if (kind === 'enum' || kind === 'list') {
    const allowed = Object.keys(VALUE_LABELS[c.field] ?? {})
    if (many) {
      if (list.length === 0) return fail(`Elige al menos un valor para ${label}`)
      if (!list.every((v) => allowed.includes(v))) return fail(`Elige un valor válido para ${label}`)
      return { field: c.field, operator: c.operator, value: list }
    }
    return allowed.includes(text)
      ? { field: c.field, operator: c.operator, value: text }
      : fail(`Elige un valor válido para ${label}`)
  }
  // text
  if (many) {
    const parts = (typeof c.value === 'string' ? c.value.split(',') : list).map((v) => v.trim()).filter(Boolean)
    return parts.length === 0
      ? fail(`Escribe al menos un valor para ${label}`)
      : { field: c.field, operator: c.operator, value: parts }
  }
  return text === '' ? fail(`Escribe un valor para ${label}`) : { field: c.field, operator: c.operator, value: text }
})

/** A rule as typed in the editor, ready for addRule / updateRule. */
export const ruleInputSchema = z.object({
  conditions: z.array(conditionInputSchema).min(1, 'Una regla necesita al menos una condición'),
  effect: z.enum(EFFECTS),
  points: z.union([z.string(), z.number()]).nullish(),
  note: z.string().optional(),
  enabled: z.boolean(),
  onMissing: z.enum(['block', 'skip']),
}).transform((r, ctx): Omit<Rule, 'id'> => {
  const { points: rawPoints, note, ...rest } = r
  const out: Omit<Rule, 'id'> = { ...rest }
  if (r.effect === 'points') {
    const n = typeof rawPoints === 'number' ? rawPoints : parseDecimal(rawPoints ?? '')
    if (n === null || !Number.isInteger(n) || n === 0) {
      ctx.addIssue({ code: 'custom', message: 'Indica los puntos de la regla' })
      return z.NEVER
    }
    out.points = n
  }
  if (note?.trim()) out.note = note.trim()
  return out
})

/** "Si falta el dato": block when any condition's field blocks by default, else skip. */
export function defaultOnMissing(fields: RuleField[]): OnMissing {
  return fields.some((f) => FIELD_DEFAULT_ON_MISSING[f] === 'block') ? 'block' : 'skip'
}
