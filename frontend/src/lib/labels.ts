// Danske tekster for status, betalingsmetoder og fejlårsager.
import type { OrderStatus, PaymentMethod, PaymentStatus } from '../api/types';

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  card: 'Betalingskort',
  mobilepay: 'MobilePay (simuleret)',
  apple_pay: 'Apple Pay (simuleret)',
};

export const METHOD_OPTIONS: { value: PaymentMethod; label: string; hint: string }[] = [
  { value: 'card', label: 'Betalingskort', hint: 'Nets testmiljø' },
  { value: 'mobilepay', label: 'MobilePay', hint: 'Simuleret med testkort' },
  { value: 'apple_pay', label: 'Apple Pay', hint: 'Simuleret med testkort' },
];

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: 'success' | 'warning' | 'error' }> = {
  confirmed: { label: 'Betalt', tone: 'success' },
  pending: { label: 'Afventer betaling', tone: 'warning' },
  failed: { label: 'Ikke gennemført', tone: 'error' },
};

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: 'success' | 'warning' | 'error' | 'info' | 'neutral' }> = {
  pending_payment: { label: 'Afventer betaling', tone: 'warning' },
  paid: { label: 'Betalt', tone: 'info' },
  ready: { label: 'Klar til afhentning', tone: 'success' },
  handed_out: { label: 'Udleveret', tone: 'neutral' },
  not_collected: { label: 'Ikke afhentet', tone: 'error' },
  failed: { label: 'Ikke gennemført', tone: 'error' },
};

/** Forklaring og næste skridt, når en betaling ikke gik igennem (FR-012). */
export function failureText(reason: string | null | undefined): string {
  switch (reason) {
    case 'declined':
      return 'Betalingen blev afvist. Prøv igen med et andet kort eller en anden betalingsmetode.';
    case 'cancelled':
      return 'Du annullerede betalingen. Der er ikke trukket penge. Du kan prøve igen.';
    case 'expired':
      return 'Betalingen blev ikke gennemført i tide. Der er ikke trukket penge. Start forfra for at prøve igen.';
    case 'amount_mismatch':
      return 'Beløbet passede ikke, så betalingen blev stoppet. Der er ikke trukket penge. Prøv igen.';
    case 'rejected':
      return 'Bestillingen kunne ikke gennemføres (fx udsolgt eller tiden er gået), så betalingen er frigivet. Prøv igen.';
    default:
      return 'Betalingen blev ikke gennemført. Der er ikke trukket penge. Prøv igen.';
  }
}
