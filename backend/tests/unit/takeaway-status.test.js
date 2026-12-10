// Fase 2 T007: Bestillingens status udledes af betalingen og udleveringen (FR-016, FR-017, FR-033, R4, R6).
import { describe, expect, it } from 'vitest';
import {
  STATUS_LABEL,
  deriveStatus,
  formatOrderNumber,
  statusMessage,
} from '../../src/modules/takeaway/status.js';

describe('deriveStatus', () => {
  it.each([
    ['pending', null, 'awaiting_payment'],
    ['declined', null, 'failed'],
    ['cancelled', null, 'failed'],
    ['expired', null, 'failed'],
    ['confirmed', 'paid', 'paid'],
    ['confirmed', 'ready', 'ready'],
    ['confirmed', 'collected', 'collected'],
    ['confirmed', 'not_collected', 'not_collected'],
  ])('%s + %s → %s', (payment, fulfilment, expected) => {
    expect(deriveStatus(payment, fulfilment)).toBe(expected);
  });

  it('en bekræftet betaling uden udlevering er stadig afventende (tjekkes af triggeren)', () => {
    expect(deriveStatus('confirmed', null)).toBe('awaiting_payment');
  });
});

describe('danske visningsnavne og beskeder', () => {
  it('har et navn for hver status', () => {
    expect(STATUS_LABEL).toEqual({
      awaiting_payment: 'Afventer betaling',
      paid: 'Betalt',
      ready: 'Klar til afhentning',
      collected: 'Udleveret',
      not_collected: 'Ikke afhentet',
      failed: 'Ikke gennemført',
    });
  });

  it('failed har næste skridt efter årsagen', () => {
    expect(statusMessage('failed', 'declined')).toMatch(
      /Prøv igen, eller vælg en anden betalingsmetode/,
    );
    expect(statusMessage('failed', 'expired')).toMatch(/ikke gennemført i tide\. Bestil igen/);
    expect(statusMessage('failed', 'cancelled')).toMatch(/annulleret/i);
    expect(statusMessage('paid', 'confirmed')).toBeNull();
  });
});

describe('formatOrderNumber', () => {
  it('42 → T-042; null → null', () => {
    expect(formatOrderNumber(42)).toBe('T-042');
    expect(formatOrderNumber(1)).toBe('T-001');
    expect(formatOrderNumber(999)).toBe('T-999');
    expect(formatOrderNumber(null)).toBeNull();
  });
});
