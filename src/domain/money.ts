export type SalaryInput = {
  min: number | null;
  max: number | null;
  currency: string;
  period: 'hour' | 'month' | 'year';
};

/** Normalizes a salary to whole USD per month; null when amount or FX rate is missing. */
export function toUsdMonth(
  s: SalaryInput,
  fx: Record<string, number>,
  hoursPerMonth = 160,
): number | null {
  const amount = s.min ?? s.max;
  if (amount === null) return null;

  const currency = s.currency.toUpperCase();
  let rate: number | undefined = 1;
  if (currency !== 'USD') {
    const entry = Object.entries(fx).find(([code]) => code.toUpperCase() === currency);
    rate = entry?.[1];
  }
  if (rate === undefined) return null;

  const perMonth =
    s.period === 'year' ? amount / 12 : s.period === 'hour' ? amount * hoursPerMonth : amount;
  return Math.round(perMonth * rate);
}
