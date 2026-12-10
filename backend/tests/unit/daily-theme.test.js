// T060: Dagens visuelle udtryk – farve og symbol pr. dansk dato (FR-019, SC-006, C3, C11, R6).
import { describe, expect, it } from 'vitest';
import { PALETTE, SYMBOLS, dailyTheme, themeForInstant } from '../../src/lib/daily-theme.js';
import { openapi } from '../helpers/contract.js';

const SECRET = 'test-hemmelighed-til-dagens-udtryk';

/** Datoerne fra start (inkl.) og `count` dage frem, som 'YYYY-MM-DD'. */
function datesFrom(start, count) {
  const [y, m, d] = start.split('-').map(Number);
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10),
  );
}

/** Alle datoer fra og med fromYear til og med toYear. */
function datesInYears(fromYear, toYear) {
  const start = Date.UTC(fromYear, 0, 1);
  const end = Date.UTC(toYear + 1, 0, 1);
  return datesFrom(`${fromYear}-01-01`, Math.round((end - start) / 86_400_000));
}

function expectNoRepeatedColor(dates, secret = SECRET) {
  const themes = dates.map((date) => dailyTheme(date, secret));
  for (let i = 1; i < themes.length; i++) {
    if (themes[i].colorIndex === themes[i - 1].colorIndex) {
      throw new Error(`${themes[i - 1].date} og ${themes[i].date} har samme farve`);
    }
  }
}

describe('dailyTheme', () => {
  it('samme dato giver samme udtryk', () => {
    expect(dailyTheme('2026-12-10', SECRET)).toEqual(dailyTheme('2026-12-10', SECRET));
  });

  it('giver kontraktens DailyTheme: date, colorIndex 0–6, color fra paletten og et af de 12 symboler', () => {
    const contractSymbols = openapi.components.schemas.DailyTheme.properties.symbol.enum;
    expect([...SYMBOLS].sort()).toEqual([...contractSymbols].sort());
    expect(PALETTE).toHaveLength(7);
    for (const date of datesFrom('2026-09-01', 60)) {
      const theme = dailyTheme(date, SECRET);
      expect(theme.date).toBe(date);
      expect(Number.isInteger(theme.colorIndex)).toBe(true);
      expect(theme.colorIndex).toBeGreaterThanOrEqual(0);
      expect(theme.colorIndex).toBeLessThanOrEqual(6);
      expect(theme.color).toBe(PALETTE[theme.colorIndex]);
      expect(contractSymbols).toContain(theme.symbol);
    }
  });

  it('60 datoer i træk fra 2026-09-01: to datoer i træk har aldrig samme farve', () => {
    expectNoRepeatedColor(datesFrom('2026-09-01', 60));
  });

  it('alle datoer i 2026–2028: to datoer i træk har aldrig samme farve', () => {
    expectNoRepeatedColor(datesInYears(2026, 2028));
  });

  it('reglen holder også med andre nøgler (ikke et heldigt udfald)', () => {
    for (const secret of ['a', 'b', 'c', 'en-anden-nøgle', 'endnu-en']) {
      expectNoRepeatedColor(datesInYears(2026, 2028), secret);
    }
  });

  it('to dage i træk har aldrig samme kombination af farve og symbol (SC-006)', () => {
    const themes = datesInYears(2026, 2028).map((d) => dailyTheme(d, SECRET));
    for (let i = 1; i < themes.length; i++) {
      const a = themes[i - 1];
      const b = themes[i];
      expect(`${a.colorIndex}/${a.symbol}`).not.toBe(`${b.colorIndex}/${b.symbol}`);
    }
  });

  it('bruger alle 7 farver og alle 12 symboler over et år', () => {
    const themes = datesInYears(2027, 2027).map((d) => dailyTheme(d, SECRET));
    expect(new Set(themes.map((t) => t.colorIndex)).size).toBe(7);
    expect(new Set(themes.map((t) => t.symbol)).size).toBe(12);
  });

  it('en anden DAILY_THEME_SECRET giver en anden række', () => {
    const dates = datesFrom('2026-09-01', 60);
    const row = (secret) =>
      dates.map((d) => {
        const t = dailyTheme(d, secret);
        return `${t.colorIndex}/${t.symbol}`;
      });
    expect(row('anden-hemmelighed')).not.toEqual(row(SECRET));
  });

  it('virker også for datoer før 2026-01-05 (blokkenes start)', () => {
    expectNoRepeatedColor(datesFrom('2025-12-01', 60));
  });

  it('afviser en ugyldig dato og en tom nøgle', () => {
    expect(() => dailyTheme('10-12-2026', SECRET)).toThrow();
    expect(() => dailyTheme('2026-12-10', '')).toThrow();
  });

  it('paletten har kontrast på mindst 4.5:1 mod hvid tekst', () => {
    const luminance = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const color of PALETTE) {
      expect(color).toMatch(/^#[0-9A-F]{6}$/);
      expect(1.05 / (luminance(color) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('themeForInstant (dansk dato)', () => {
  it('kl. 23.59.59 og 00.00.00 dansk tid giver hver sin dato', () => {
    // Vintertid: dansk tid = UTC+1
    const before = themeForInstant(new Date('2026-12-10T22:59:59Z'), SECRET);
    const after = themeForInstant(new Date('2026-12-10T23:00:00Z'), SECRET);
    expect(before.date).toBe('2026-12-10');
    expect(after.date).toBe('2026-12-11');
    expect(before).toEqual(dailyTheme('2026-12-10', SECRET));
    expect(after).toEqual(dailyTheme('2026-12-11', SECRET));
  });

  it('bruger den danske dato, ikke UTC-datoen, om sommeren', () => {
    // 00.30 dansk sommertid den 15/9 er 22.30 UTC den 14/9
    expect(themeForInstant(new Date('2026-09-14T22:30:00Z'), SECRET).date).toBe('2026-09-15');
  });
});
