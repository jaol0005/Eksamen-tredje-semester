// Typer og kald til frokost og betalinger (fra backend/openapi.yaml).
import { api } from './client';
import type { Schemas } from './client';
import type { paths } from './schema';

export type Menu = paths['/lunch/menu']['get']['responses'][200]['content']['application/json'];
export type Purchase = Schemas['Purchase'];
export type PurchaseStarted = Schemas['PurchaseStarted'];
export type Checkout = Schemas['Checkout'];
export type SimulatedCheckout = Schemas['SimulatedCheckout'];
export type PaymentMethod = Schemas['PaymentMethod'];
export type Receipt = Schemas['Receipt'];

export const getMenu = (hubId?: string) =>
  api<Menu>('GET', `/lunch/menu${hubId ? `?hubId=${encodeURIComponent(hubId)}` : ''}`);

export const startPurchase = (
  body: { salesPointId: string; productId: string; method: PaymentMethod },
  idempotencyKey: string,
) =>
  api<PurchaseStarted>('POST', '/lunch/purchases', {
    body,
    headers: { 'Idempotency-Key': idempotencyKey },
  });

export const getPurchase = (id: string) => api<Purchase>('GET', `/lunch/purchases/${id}`);
export const verifyPurchase = (id: string) =>
  api<Purchase>('POST', `/lunch/purchases/${id}/verify`);
export const cancelPurchase = (id: string) =>
  api<Purchase>('POST', `/lunch/purchases/${id}/cancel`);
export const listMyPurchases = (limit = 30) =>
  api<Purchase[]>('GET', `/lunch/purchases/mine?limit=${limit}`);
/** Betalingsskærmens data; 409 NOT_CONFIRMED eller 410 RECEIPT_EXPIRED ellers (FR-018, FR-021). */
export const getReceipt = (id: string) => api<Receipt>('GET', `/lunch/purchases/${id}/receipt`);
export const getCheckout = (id: string) => api<Checkout>('GET', `/lunch/purchases/${id}/checkout`);

export const getSimulated = (id: string) =>
  api<SimulatedCheckout>('GET', `/payments/simulated/${id}`);
export const authorizeSimulated = (
  id: string,
  body:
    { phoneNumber: string; swipeConfirmed: true } | { confirmation: 'double_tap' | 'biometric' },
) => api<SimulatedCheckout>('POST', `/payments/simulated/${id}/authorize`, { body });
export const declineSimulated = (id: string) =>
  api<SimulatedCheckout>('POST', `/payments/simulated/${id}/decline`);

/** Sti i appen ud fra en fuld adresse fra API'et (returnUrl). */
export function appPath(url: string): string {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}`;
  } catch {
    return url;
  }
}

/** Hvor appen skal hen efter "Betal" (trin 3) ud fra checkout.type. */
export function checkoutRoute(checkout: Checkout): string {
  if (checkout.type === 'simulated' && checkout.simulatedPaymentId) {
    return `/simulated/${checkout.simulatedPaymentId}`;
  }
  return `/pay/${checkout.purchaseId}`;
}
