import { describe, expect, it } from 'vitest';
import { toUsdMonth } from './money';

describe('toUsdMonth', () => {
  it('converts yearly USD', () => {
    expect(toUsdMonth({ min: 60000, max: null, currency: 'USD', period: 'year' }, {})).toBe(5000);
  });
  it('converts hourly USD', () => {
    expect(toUsdMonth({ min: 25, max: null, currency: 'USD', period: 'hour' }, {})).toBe(4000);
    expect(toUsdMonth({ min: 25, max: null, currency: 'USD', period: 'hour' }, {}, 100)).toBe(2500);
  });
  it('applies fx rate', () => {
    expect(toUsdMonth({ min: 3000, max: null, currency: 'EUR', period: 'month' }, { EUR: 1.1 })).toBe(3300);
  });
  it('returns null without fx rate', () => {
    expect(toUsdMonth({ min: 3000, max: null, currency: 'BRL', period: 'month' }, { EUR: 1.1 })).toBeNull();
  });
  it('uses max when min is null', () => {
    expect(toUsdMonth({ min: null, max: 4000, currency: 'USD', period: 'month' }, {})).toBe(4000);
  });
  it('returns null when both amounts are null', () => {
    expect(toUsdMonth({ min: null, max: null, currency: 'USD', period: 'month' }, {})).toBeNull();
  });
  it('compares currency case-insensitively and rounds', () => {
    expect(toUsdMonth({ min: 1000, max: null, currency: 'usd', period: 'month' }, {})).toBe(1000);
    expect(toUsdMonth({ min: 1000, max: null, currency: 'eur', period: 'month' }, { EUR: 1.0006 })).toBe(1001);
    expect(toUsdMonth({ min: 100000, max: null, currency: 'USD', period: 'year' }, {})).toBe(8333);
  });
});
