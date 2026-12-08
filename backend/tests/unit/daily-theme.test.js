// T037: dagens visuelle udtryk (FR-014, C3, research-fase1.md R4).
import { describe, it, expect } from 'vitest';
import { dailyTheme, PALETTES, SYMBOLS } from '../../src/lib/daily-theme.js';
import { addDaysToDate } from '../../src/lib/time.js';

const SECRET = 'test-daily-theme-secret';

describe('lib/daily-theme', () => {
  it('har 12 paletter med 3 farver og 24 symboler', () => {
    expect(PALETTES).toHaveLength(12);
    expect(PALETTES.every((p) => p.length === 3 && p.every((c) => /^#[0-9A-F]{6}$/i.test(c)))).toBe(true);
    expect(SYMBOLS).toHaveLength(24);
  });

  it('samme dato giver samme tema', () => {
    expect(dailyTheme('2026-12-08', SECRET)).toEqual(dailyTheme('2026-12-08', SECRET));
  });

  it('to på hinanden følgende datoer i hele 2026 har aldrig samme palet', () => {
    let date = '2026-01-01';
    let prev = dailyTheme(date, SECRET);
    for (let i = 0; i < 365; i += 1) {
      date = addDaysToDate(date, 1);
      const cur = dailyTheme(date, SECRET);
      expect(cur.colors, date).not.toEqual(prev.colors);
      prev = cur;
    }
  });

  it('en anden hemmelig nøgle giver et andet tema', () => {
    const a = [];
    const b = [];
    for (let i = 0; i < 10; i += 1) {
      const d = addDaysToDate('2026-12-01', i);
      a.push(JSON.stringify(dailyTheme(d, SECRET)));
      b.push(JSON.stringify(dailyTheme(d, 'en-helt-anden-nogle')));
    }
    expect(a).not.toEqual(b);
  });

  it('dansk dato bruges omkring midnat', () => {
    // 22.30 UTC den 15/9 er 00.30 dansk tid den 16/9
    expect(dailyTheme(new Date('2026-09-15T22:30:00Z'), SECRET)).toEqual(dailyTheme('2026-09-16', SECRET));
  });

  it('returnerer dato, farver, symbol og mønster-seed', () => {
    const t = dailyTheme('2026-12-16', SECRET);
    expect(t.date).toBe('2026-12-16');
    expect(SYMBOLS).toContain(t.symbol);
    expect(Number.isInteger(t.patternSeed)).toBe(true);
  });
});
