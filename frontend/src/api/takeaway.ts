// Kald og typer for takeaway (fase 2; backend/openapi.yaml).
import { api } from './client';
import type { Schemas } from './client';

export type PickupOptions = Schemas['PickupOptions'];
export type PickupDay = Schemas['PickupDay'];
export type TakeawayMenu = Schemas['TakeawayMenu'];
export type TakeawayMenuItem = Schemas['TakeawayMenuItem'];
export type TakeawayOrder = Schemas['TakeawayOrder'];
export type TakeawayOrderStarted = Schemas['TakeawayOrderStarted'];
export type StaffOverview = Schemas['StaffOverview'];
export type StaffOrder = Schemas['StaffOrder'];
export type AdminTakeawaySalesPoint = Schemas['AdminTakeawaySalesPoint'];
export type TakeawaySettings = Schemas['TakeawaySettings'];
export type PaymentMethod = Schemas['PaymentMethod'];
export type Checkout = Schemas['Checkout'];

export type CartLine = { productId: string; quantity: number };

const qs = (params: Record<string, string | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) s.set(k, v);
  const text = s.toString();
  return text ? `?${text}` : '';
};

// Gæst
export const getPickupOptions = (hubId?: string) =>
  api<PickupOptions>('GET', `/takeaway/pickup-options${qs({ hubId })}`);
export const getTakeawayMenu = (salesPointId?: string, pickupDate?: string) =>
  api<TakeawayMenu>('GET', `/takeaway/menu${qs({ salesPointId, pickupDate })}`);
export const createTakeawayOrder = (
  body: { salesPointId: string; pickupAt: string; method: PaymentMethod; lines: CartLine[] },
  idempotencyKey: string,
) =>
  api<TakeawayOrderStarted>('POST', '/takeaway/orders', {
    body,
    headers: { 'Idempotency-Key': idempotencyKey },
  });
export const listMyOrders = (limit = 30) =>
  api<TakeawayOrder[]>('GET', `/takeaway/orders/mine?limit=${limit}`);
export const getTakeawayOrder = (id: string) => api<TakeawayOrder>('GET', `/takeaway/orders/${id}`);
export const verifyTakeawayOrder = (id: string) =>
  api<TakeawayOrder>('POST', `/takeaway/orders/${id}/verify`);
export const getTakeawayCheckout = (id: string) =>
  api<Checkout>('GET', `/takeaway/orders/${id}/checkout`);
export const cancelTakeawayOrder = (id: string) =>
  api<TakeawayOrder>('POST', `/takeaway/orders/${id}/cancel`);

// Personale
export const getStaffOverview = (hubId: string, date?: string) =>
  api<StaffOverview>('GET', `/staff/takeaway/overview${qs({ hubId, date })}`);
export const staffAction = (orderId: string, action: 'ready' | 'collect' | 'undo') =>
  api<StaffOrder>('POST', `/staff/takeaway/orders/${orderId}/${action}`);
export const setSoldOut = (
  salesPointId: string,
  productId: string,
  soldOut: boolean,
  date?: string,
) =>
  api<void>(
    soldOut ? 'PUT' : 'DELETE',
    `/staff/takeaway/sales-points/${salesPointId}/sold-out/${productId}${qs({ date })}`,
  );

// Admin
export const listTakeawaySalesPoints = () =>
  api<AdminTakeawaySalesPoint[]>('GET', '/admin/takeaway/sales-points');
export const putTakeawaySettings = (salesPointId: string, body: TakeawaySettings) =>
  api<AdminTakeawaySalesPoint>('PUT', `/admin/takeaway/sales-points/${salesPointId}/settings`, {
    body,
  });
export const putTakeawayOfferings = (salesPointId: string, productIds: string[]) =>
  api<AdminTakeawaySalesPoint>('PUT', `/admin/takeaway/sales-points/${salesPointId}/offerings`, {
    body: { productIds },
  });
export const addClosedDate = (salesPointId: string, date: string, note?: string) =>
  api<AdminTakeawaySalesPoint>(
    'POST',
    `/admin/takeaway/sales-points/${salesPointId}/closed-dates`,
    {
      body: note ? { date, note } : { date },
    },
  );
export const removeClosedDate = (salesPointId: string, date: string) =>
  api<AdminTakeawaySalesPoint>(
    'DELETE',
    `/admin/takeaway/sales-points/${salesPointId}/closed-dates/${date}`,
  );

/** Kurven lever på tværs af skærmene menu → betaling (kun i fanen). */
type CartState = {
  salesPointId: string;
  salesPointLabel: string;
  pickupDate: string;
  pickupAt: string;
  pickupLabel: string;
  lines: (CartLine & { name: string; priceOre: number })[];
  methods: Schemas['PaymentMethodOption'][];
};
let cart: CartState | null = null;
export const getCart = () => cart;
export const setCart = (next: CartState | null) => {
  cart = next;
};
