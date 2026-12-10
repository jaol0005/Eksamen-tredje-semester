// Egen profil, HUB'er og arbejdsmail (FR-002, FR-005, FR-005a).
import { api } from './client';
import type { Schemas } from './client';

export type User = Schemas['User'];
export type Hub = Schemas['Hub'];
export type GuestType = Schemas['GuestType'];

export const getHubs = () => api<Hub[]>('GET', '/hubs');

export const updateMe = (patch: {
  name?: string;
  defaultHubId?: string;
  declaredGuestType?: GuestType;
}) => api<User>('PATCH', '/me', { body: patch });

export const setWorkEmail = (workEmail: string) =>
  api<User>('PUT', '/me/work-email', { body: { workEmail } });
export const removeWorkEmail = () => api<User>('DELETE', '/me/work-email');
export const verifyWorkEmail = (token: string) =>
  api<User>('POST', '/me/work-email/verify', { body: { token } });

/** Gæstetypen i ord, som profilen viser den (T075). */
export function guestTypeLabel(user: User): string {
  if (user.confirmedGuestType === 'internal') {
    return user.guestTypeConfirmedBy === 'admin'
      ? 'Intern (bekræftet af admin)'
      : 'Intern (bekræftet via arbejdsmail)';
  }
  return user.declaredGuestType === 'internal'
    ? 'Angivet intern – afventer bekræftelse'
    : 'Ekstern';
}
