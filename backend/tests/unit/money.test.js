import { describe, it, expect } from 'vitest';
import { formatKr, assertOre } from '../../src/lib/money.js';

describe('lib/money (C9)', () => {
  it('formaterer øre som danske kroner', () => {
    expect(formatKr(6190)).toBe('61,90 kr.');
    expect(formatKr(3095)).toBe('30,95 kr.');
    expect(formatKr(81367550)).toBe('813.675,50 kr.');
    expect(formatKr(0)).toBe('0,00 kr.');
  });

  it('accepterer kun heltal i øre', () => {
    expect(assertOre(4000)).toBe(4000);
    expect(() => assertOre(40.5)).toThrow();
    expect(() => assertOre(-1)).toThrow();
    expect(() => assertOre('4000')).toThrow();
  });
});
