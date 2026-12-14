import { describe, expect, it } from 'vitest';
import { assertPositiveOre, formatOre } from '../../src/lib/money.js';

describe('money', () => {
  it('formaterer øre som dansk valuta', () => { expect(formatOre(6190)).toContain('61,90'); });
  it('afviser beløb som ikke er positive øre-heltal', () => {
    expect(() => assertPositiveOre(12.5)).toThrow();
    expect(() => assertPositiveOre(0)).toThrow();
  });
});
