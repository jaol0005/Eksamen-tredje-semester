// T014: UTC i databasen og dansk tid i brugerfladen, også over skiftet til vintertid
// (FR-030, SC-010, C11).
import { describe, expect, it } from 'vitest';
import {
  addDays,
  danishDayBounds,
  danishLocalToUtc,
  danishTimeHHMM,
  danishWeekday,
  formatDanish,
  formatDanishTime,
  isoWeekday,
  toDanishDate,
} from '../../src/lib/time.js';
import { createClock } from '../../src/lib/clock.js';

describe('dansk tid ↔ UTC', () => {
  it('11.30 dansk sommertid er 09.30 UTC den 15/9-2026 og vises som 11.30', () => {
    const ts = new Date('2026-09-15T09:30:00Z');
    expect(formatDanishTime(ts)).toBe('11.30');
    expect(toDanishDate(ts)).toBe('2026-09-15');
  });

  it('11.30 dansk vintertid er 10.30 UTC den 26/10-2026 og vises som 11.30', () => {
    const ts = new Date('2026-10-26T10:30:00Z');
    expect(formatDanishTime(ts)).toBe('11.30');
    expect(toDanishDate(ts)).toBe('2026-10-26');
  });

  it('formatDanish viser dato og klokkeslæt i dansk tid', () => {
    expect(formatDanish(new Date('2026-10-26T10:30:00Z'))).toBe('26.10.2026 kl. 11.30');
  });

  it('23.59.59 og 00.00.00 dansk tid giver to forskellige danske datoer', () => {
    // 15/9-2026: dansk tid = UTC+2
    const beforeMidnight = new Date('2026-09-15T21:59:59Z');
    const midnight = new Date('2026-09-15T22:00:00Z');
    expect(toDanishDate(beforeMidnight)).toBe('2026-09-15');
    expect(toDanishDate(midnight)).toBe('2026-09-16');
  });

  it('danishDayBounds giver døgnets start og slut i UTC', () => {
    const summer = danishDayBounds('2026-09-15');
    expect(summer.start.toISOString()).toBe('2026-09-14T22:00:00.000Z');
    expect(summer.end.toISOString()).toBe('2026-09-15T22:00:00.000Z');

    const winter = danishDayBounds('2026-10-26');
    expect(winter.start.toISOString()).toBe('2026-10-25T23:00:00.000Z');
    expect(winter.end.toISOString()).toBe('2026-10-26T23:00:00.000Z');
  });

  it('dagen med skiftet til vintertid har 25 timer', () => {
    const { start, end } = danishDayBounds('2026-10-25');
    expect(start.toISOString()).toBe('2026-10-24T22:00:00.000Z');
    expect((end.getTime() - start.getTime()) / 3_600_000).toBe(25);
  });

  it('danishWeekday giver ugedagen på dansk med stort begyndelsesbogstav', () => {
    expect(danishWeekday('2026-09-16')).toBe('Onsdag');
    expect(danishWeekday('2026-10-25')).toBe('Søndag');
  });
});

describe('clock', () => {
  it('kan styres i tests', () => {
    const clock = createClock(new Date('2026-09-15T09:30:00Z'));
    expect(clock.now().toISOString()).toBe('2026-09-15T09:30:00.000Z');
    clock.advance(16 * 60_000);
    expect(clock.now().toISOString()).toBe('2026-09-15T09:46:00.000Z');
    clock.set(new Date('2026-10-26T10:30:00Z'));
    expect(clock.now().toISOString()).toBe('2026-10-26T10:30:00.000Z');
  });

  it('følger systemets ur uden fast tidspunkt', () => {
    const clock = createClock();
    expect(Math.abs(clock.now().getTime() - Date.now())).toBeLessThan(1000);
  });
});

// Fase 2 T006: danske klokkeslæt i takeaways opsætning omregnes pr. dato (FR-029, SC-009, R5).
describe('danishLocalToUtc', () => {
  it('kl. 16.00 er 14:00Z den 23/10-2026 (sommertid) og 15:00Z den 26/10-2026 (vintertid)', () => {
    const summer = danishLocalToUtc('2026-10-23', '16:00');
    const winter = danishLocalToUtc('2026-10-26', '16:00');
    expect(summer.toISOString()).toBe('2026-10-23T14:00:00.000Z');
    expect(winter.toISOString()).toBe('2026-10-26T15:00:00.000Z');
    expect(formatDanishTime(summer)).toBe('16.00');
    expect(formatDanishTime(winter)).toBe('16.00');
    expect(formatDanish(winter)).toBe('26.10.2026 kl. 16.00');
    expect(danishTimeHHMM(summer)).toBe('16:00');
  });

  it('virker på skiftedagen og ved midnat', () => {
    expect(danishLocalToUtc('2026-10-25', '12:00').toISOString()).toBe('2026-10-25T11:00:00.000Z');
    expect(danishLocalToUtc('2026-03-29', '12:00').toISOString()).toBe('2026-03-29T10:00:00.000Z');
    expect(danishLocalToUtc('2026-12-10', '00:00').toISOString()).toBe('2026-12-09T23:00:00.000Z');
  });

  it('afviser et ugyldigt klokkeslæt', () => {
    expect(() => danishLocalToUtc('2026-12-10', '16')).toThrow();
  });
});

describe('isoWeekday og addDays', () => {
  it('mandag er 1 og søndag 7; addDays går over månedsskiftet', () => {
    expect(isoWeekday('2026-12-07')).toBe(1);
    expect(isoWeekday('2026-12-13')).toBe(7);
    expect(addDays('2026-10-30', 3)).toBe('2026-11-02');
  });
});
