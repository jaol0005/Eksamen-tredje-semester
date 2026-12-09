import { describe, expect, it } from 'vitest';
import { danishDate } from '../../src/lib/time.js';

describe('danishDate', () => {
  it('anvender dansk sommertid før skiftet i oktober', () => { expect(danishDate(new Date('2026-09-10T22:30:00Z'))).toBe('2026-09-11'); });
  it('anvender dansk normaltid efter skiftet i oktober', () => { expect(danishDate(new Date('2026-10-25T00:30:00Z'))).toBe('2026-10-25'); });
  it('viser kl. 11.30 korrekt i september og efter skiftet til normaltid', () => {
    expect(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Copenhagen', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date('2026-09-11T09:30:00Z'))).toBe('11:30');
    expect(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Copenhagen', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date('2026-10-26T10:30:00Z'))).toBe('11:30');
  });
});
