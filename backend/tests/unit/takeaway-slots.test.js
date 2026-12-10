// Fase 2 T008: Afhentningstidspunkter, frist, horisont og tidszoner (FR-005, FR-006, FR-029,
// SC-009, C11, research R5). Opsætning som i seed: 15.00–17.00, 15 min, frist 14.00, 5 dage, man–fre.
import { describe, expect, it } from 'vitest';
import { isSelectable, listPickupDays } from '../../src/modules/takeaway/slots.js';
import { danishLocalToUtc } from '../../src/lib/time.js';

const SETTINGS = {
  windowStart: '15:00',
  windowEnd: '17:00',
  slotMinutes: 15,
  orderCutoff: '14:00',
  horizonDays: 5,
};
const WEEKDAYS = [1, 2, 3, 4, 5];
const at = (date, time) => danishLocalToUtc(date, time);

describe('listPickupDays', () => {
  it('8 tidspunkter fra 15.00 til 16.45 på en hverdag', () => {
    // Mandag 7/12-2026 kl. 10.00
    const days = listPickupDays(SETTINGS, WEEKDAYS, [], at('2026-12-07', '10:00'));
    expect(days[0].date).toBe('2026-12-07');
    expect(days[0].weekday).toBe('Mandag');
    expect(days[0].slots.map((s) => s.timeLocal)).toEqual([
      '15:00',
      '15:15',
      '15:30',
      '15:45',
      '16:00',
      '16:15',
      '16:30',
      '16:45',
    ]);
    expect(days[0].slots[0].pickupAt.toISOString()).toBe('2026-12-07T14:00:00.000Z');
    expect(days[0].cutoffAt.toISOString()).toBe('2026-12-07T13:00:00.000Z');
  });

  it('kl. 13.59 er i dag med; kl. 14.00 er i dag væk', () => {
    const before = listPickupDays(SETTINGS, WEEKDAYS, [], at('2026-12-07', '13:59'));
    expect(before[0].date).toBe('2026-12-07');
    const after = listPickupDays(SETTINGS, WEEKDAYS, [], at('2026-12-07', '14:00'));
    expect(after[0].date).toBe('2026-12-08');
    expect(after.map((d) => d.date)).not.toContain('2026-12-07');
  });

  it('fredag kl. 15.00 giver mandag–fredag i næste uge; lørdag og søndag er aldrig med', () => {
    const days = listPickupDays(SETTINGS, WEEKDAYS, [], at('2026-12-11', '15:00'));
    expect(days.map((d) => d.date)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
    ]);
    expect(days.map((d) => d.weekday)).toEqual([
      'Mandag',
      'Tirsdag',
      'Onsdag',
      'Torsdag',
      'Fredag',
    ]);
  });

  it('en lukkedag springes over og tæller ikke med i horisonten', () => {
    const days = listPickupDays(SETTINGS, WEEKDAYS, ['2026-12-08'], at('2026-12-07', '10:00'));
    expect(days.map((d) => d.date)).toEqual([
      '2026-12-07',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-14',
    ]);
  });

  it('kl. 16.00 er 14:00Z den 23/10 og 15:00Z den 26/10-2026', () => {
    const fri = listPickupDays(SETTINGS, WEEKDAYS, [], at('2026-10-23', '09:00'));
    const mon = fri.find((d) => d.date === '2026-10-26');
    expect(fri[0].slots.find((s) => s.timeLocal === '16:00').pickupAt.toISOString()).toBe(
      '2026-10-23T14:00:00.000Z',
    );
    expect(mon.slots.find((s) => s.timeLocal === '16:00').pickupAt.toISOString()).toBe(
      '2026-10-26T15:00:00.000Z',
    );
  });

  it('andre intervaller og et vindue, der ikke går op', () => {
    const days = listPickupDays(
      { ...SETTINGS, windowStart: '15:00', windowEnd: '16:10', slotMinutes: 30 },
      WEEKDAYS,
      [],
      at('2026-12-07', '10:00'),
    );
    expect(days[0].slots.map((s) => s.timeLocal)).toEqual(['15:00', '15:30', '16:00']);
  });

  it('ingen ugedage giver ingen dage', () => {
    expect(listPickupDays(SETTINGS, [], [], at('2026-12-07', '10:00'))).toEqual([]);
  });
});

describe('isSelectable', () => {
  const now = at('2026-12-07', '10:00');

  it('et tidspunkt fra listen kan vælges', () => {
    expect(isSelectable(SETTINGS, WEEKDAYS, [], at('2026-12-07', '15:30'), now)).toBe(true);
    expect(isSelectable(SETTINGS, WEEKDAYS, [], at('2026-12-11', '16:45'), now)).toBe(true);
  });

  it('er falsk for et tidspunkt uden for listen', () => {
    for (const pickupAt of [
      at('2026-12-07', '15:10'), // ikke et helt interval
      at('2026-12-07', '17:00'), // vinduet slutter
      at('2026-12-07', '14:45'), // før vinduet
      at('2026-12-12', '15:00'), // lørdag
      at('2026-12-14', '15:00'), // efter horisonten (6. åbne dag)
      at('2026-12-04', '15:00'), // passeret
    ]) {
      expect(isSelectable(SETTINGS, WEEKDAYS, [], pickupAt, now), pickupAt.toISOString()).toBe(
        false,
      );
    }
  });

  it('efter fristen kan dagens tidspunkter ikke vælges', () => {
    const late = at('2026-12-07', '14:00');
    expect(isSelectable(SETTINGS, WEEKDAYS, [], at('2026-12-07', '16:00'), late)).toBe(false);
    expect(isSelectable(SETTINGS, WEEKDAYS, [], at('2026-12-08', '16:00'), late)).toBe(true);
  });
});
