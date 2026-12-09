// T015: Beløb er heltal i øre (C9).
import { describe, expect, it } from 'vitest';
import { assertOre, formatKr } from '../../src/lib/money.js';

describe('money', () => {
  it('formaterer øre som danske kroner', () => {
    expect(formatKr(6190)).toBe('61,90 kr.');
    expect(formatKr(3095)).toBe('30,95 kr.');
    expect(formatKr(5)).toBe('0,05 kr.');
    expect(formatKr(81367550)).toBe('813.675,50 kr.');
  });

  it('afviser beløb, der ikke er heltal i øre', () => {
    expect(() => formatKr(61.9)).toThrow();
    expect(() => assertOre(61.9)).toThrow();
    expect(() => assertOre('6190')).toThrow();
    expect(() => assertOre(Number.NaN)).toThrow();
    expect(assertOre(6190)).toBe(6190);
  });
});
