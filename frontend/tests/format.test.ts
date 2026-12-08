import { describe, expect, it } from 'vitest';
import { formatKr, formatDanishTime, formatDanishDate, danishToday, addDays } from '../src/lib/format';

describe('format', () => {
  it('viser øre som danske kroner', () => {
    expect(formatKr(6190)).toBe('61,90 kr.');
    expect(formatKr(4000)).toBe('40,00 kr.');
    expect(formatKr(123456)).toBe('1.234,56 kr.');
  });

  it('viser UTC-tidspunkter i dansk tid', () => {
    expect(formatDanishTime('2026-12-14T14:15:00Z')).toBe('15:15');
    expect(formatDanishTime('2026-07-01T13:00:00Z')).toBe('15:00');
  });

  it('viser dansk dato med ugedag', () => {
    expect(formatDanishDate('2026-12-14')).toBe('mandag 14. december');
  });

  it('finder den danske dato for et UTC-tidspunkt', () => {
    expect(danishToday(new Date('2026-12-14T23:30:00Z'))).toBe('2026-12-15');
    expect(danishToday(new Date('2026-12-14T09:00:00Z'))).toBe('2026-12-14');
  });

  it('lægger dage til en dato', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
