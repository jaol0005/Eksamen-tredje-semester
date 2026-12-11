import { describe, expect, it } from 'vitest';
import { dailyTheme } from '../../src/lib/daily-theme.js';

describe('dailyTheme', () => {
  it('giver samme dato samme tema og datoer efter hinanden forskellige paletter', () => {
    let previous;
    for (let day = 0; day < 365; day += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
      const theme = dailyTheme(date, 'unit-test-secret');
      expect(theme).toEqual(dailyTheme(date, 'unit-test-secret'));
      expect(theme.symbol).toBeTruthy();
      expect(theme.patternSeed).toBeTypeOf('number');
      if (previous) expect(theme.colors).not.toEqual(previous);
      previous = theme.colors;
    }
  });

  it('ændrer dagens udtryk, når hemmeligheden ændres', () => {
    expect(dailyTheme('2026-09-10', 'secret-one')).not.toEqual(dailyTheme('2026-09-10', 'secret-two'));
  });

  it('skifter også farve over nytår', () => {
    expect(dailyTheme('2026-12-31', 'unit-test-secret').colors)
      .not.toEqual(dailyTheme('2027-01-01', 'unit-test-secret').colors);
  });

  it('afviser ugyldige kalenderdatoer', () => {
    expect(() => dailyTheme('2026-02-31', 'unit-test-secret')).toThrow();
  });
});
