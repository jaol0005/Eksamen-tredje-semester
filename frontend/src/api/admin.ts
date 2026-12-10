// Admins kald til stamdata og gæstetyper (FR-026, FR-027).
import { api } from './client';
import type { Schemas } from './client';

export type Hub = Schemas['Hub'];
export type SalesPoint = Schemas['SalesPoint'];
export type ProductAdmin = Schemas['ProductAdmin'];
export type Price = Schemas['Price'];
export type Tenant = Schemas['Tenant'];
export type User = Schemas['User'];
export type GuestType = Schemas['GuestType'];

export const listHubs = () => api<Hub[]>('GET', '/admin/hubs');
export const createHub = (body: { code: string; name: string }) =>
  api<Hub>('POST', '/admin/hubs', { body });
export const updateHub = (id: string, body: { name?: string; active?: boolean }) =>
  api<Hub>('PATCH', `/admin/hubs/${id}`, { body });

export const listSalesPoints = () => api<SalesPoint[]>('GET', '/admin/sales-points');
export const createSalesPoint = (body: { hubId: string; name: string; posName: string }) =>
  api<SalesPoint>('POST', '/admin/sales-points', { body });
export const updateSalesPoint = (
  id: string,
  body: { name?: string; posName?: string; active?: boolean },
) => api<SalesPoint>('PATCH', `/admin/sales-points/${id}`, { body });

export const listProducts = () => api<ProductAdmin[]>('GET', '/admin/products');
export const createProduct = (body: {
  kind: 'lunch' | 'takeaway';
  name: string;
  description?: string;
}) => api<ProductAdmin>('POST', '/admin/products', { body });
export const updateProduct = (
  id: string,
  body: { name?: string; description?: string; active?: boolean },
) => api<ProductAdmin>('PATCH', `/admin/products/${id}`, { body });
export const createPrice = (body: { productId: string; guestType: GuestType; amountOre: number }) =>
  api<Price>('POST', '/admin/prices', { body });

export const listTenants = () => api<Tenant[]>('GET', '/admin/tenants');
export const createTenant = (body: { name: string; domains: string[] }) =>
  api<Tenant>('POST', '/admin/tenants', { body });
export const updateTenant = (
  id: string,
  body: { name?: string; active?: boolean; domains?: string[] },
) => api<Tenant>('PATCH', `/admin/tenants/${id}`, { body });

export const listUsers = (params: { unconfirmedInternal?: boolean; q?: string }) => {
  const search = new URLSearchParams();
  if (params.unconfirmedInternal !== undefined) {
    search.set('unconfirmedInternal', String(params.unconfirmedInternal));
  }
  if (params.q) search.set('q', params.q);
  const qs = search.toString();
  return api<User[]>('GET', `/admin/users${qs ? `?${qs}` : ''}`);
};
export const setGuestType = (userId: string, confirmedGuestType: GuestType) =>
  api<User>('PUT', `/admin/users/${userId}/guest-type`, { body: { confirmedGuestType } });

/** '61,90' eller '61.90' eller '61' → 6190 øre; null ved ugyldigt beløb. */
export function parseKr(input: string): number | null {
  const m = /^\s*(\d{1,5})(?:[.,](\d{1,2}))?\s*(kr\.?)?\s*$/i.exec(input);
  if (!m) return null;
  const ore = Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0'));
  return ore > 0 ? ore : null;
}
