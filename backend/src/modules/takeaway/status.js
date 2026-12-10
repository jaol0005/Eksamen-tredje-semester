// Takeaway-bestillingens status i API'et udledes af betalingens status og udleveringen
// (research R6, data-model.md "Tilstande"). Status står kun ét sted hver.

export const STATUS_LABEL = {
  awaiting_payment: 'Afventer betaling',
  paid: 'Betalt',
  ready: 'Klar til afhentning',
  collected: 'Udleveret',
  not_collected: 'Ikke afhentet',
  failed: 'Ikke gennemført',
};

/**
 * @param {'pending' | 'confirmed' | 'declined' | 'cancelled' | 'expired'} paymentStatus
 * @param {'paid' | 'ready' | 'collected' | 'not_collected' | null} fulfilmentStatus
 */
export function deriveStatus(paymentStatus, fulfilmentStatus) {
  if (fulfilmentStatus) return fulfilmentStatus;
  if (
    paymentStatus === 'declined' ||
    paymentStatus === 'cancelled' ||
    paymentStatus === 'expired'
  ) {
    return 'failed';
  }
  return 'awaiting_payment';
}

/** Dansk forklaring med næste skridt ved Ikke gennemført (FR-017, FR-033). */
export function statusMessage(status, paymentStatus, reason) {
  if (status === 'awaiting_payment') {
    return 'Betalingen afventer bekræftelse. Vent et øjeblik, eller tjek igen.';
  }
  if (status !== 'failed') return null;
  if (paymentStatus === 'expired') {
    return 'Betalingen blev ikke gennemført i tide. Bestil igen.';
  }
  if (paymentStatus === 'cancelled') {
    return 'Betalingen blev annulleret, og du er ikke trukket. Bestil igen, hvis du stadig vil have takeaway.';
  }
  if (reason === 'amount_mismatch') {
    return 'Betalingen kunne ikke godkendes, fordi beløbet ikke stemte. Du er ikke trukket. Prøv igen, eller vælg en anden betalingsmetode.';
  }
  return 'Betalingen blev afvist. Prøv igen, eller vælg en anden betalingsmetode.';
}

/** 42 → 'T-042' (FR-016, R4). */
export function formatOrderNumber(n) {
  return n == null ? null : `T-${String(n).padStart(3, '0')}`;
}
