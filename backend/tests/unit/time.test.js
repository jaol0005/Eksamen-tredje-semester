import { describe, it, expect } from 'vitest';
import { danishDate, danishLocalToUtc, formatDanishTime, danishWeekday, addDaysToDate, danishTimeOfDay } from '../../src/lib/time.js';

describe('lib/time (FR-025, C5)', () => {
  it('kl. 11.30 dansk tid i september (sommertid) gemmes som 09.30 UTC', () => {
    const utc = danishLocalToUtc('2026-09-15', '11:30');
    expect(utc.toISOString()).toBe('2026-09-15T09:30:00.000Z');
    expect(formatDanishTime(utc)).toBe('11.30');
  });

  it('kl. 11.30 dansk tid efter skiftet 25. oktober 2026 gemmes som 10.30 UTC', () => {
    const utc = danishLocalToUtc('2026-10-26', '11:30');
    expect(utc.toISOString()).toBe('2026-10-26T10:30:00.000Z');
    expect(formatDanishTime(utc)).toBe('11.30');
  });

  it('selve skiftedagen 25. oktober bruger vintertid om middagen', () => {
    expect(danishLocalToUtc('2026-10-25', '11:30').toISOString()).toBe('2026-10-25T10:30:00.000Z');
  });

  it('danishDate bruger dansk dato omkring midnat', () => {
    expect(danishDate(new Date('2026-09-15T22:30:00Z'))).toBe('2026-09-16');
    expect(danishDate(new Date('2026-12-15T22:30:00Z'))).toBe('2026-12-15');
    expect(danishDate(new Date('2026-12-15T23:30:00Z'))).toBe('2026-12-16');
  });

  it('ugedag er ISO (mandag = 1, søndag = 7)', () => {
    expect(danishWeekday('2026-12-07')).toBe(1);
    expect(danishWeekday('2026-12-13')).toBe(7);
  });

  it('addDaysToDate lægger kalenderdage til', () => {
    expect(addDaysToDate('2026-10-24', 2)).toBe('2026-10-26');
    expect(addDaysToDate('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('danishTimeOfDay giver HH:MM i dansk tid', () => {
    expect(danishTimeOfDay(new Date('2026-09-15T12:00:00Z'))).toBe('14:00');
  });
});
