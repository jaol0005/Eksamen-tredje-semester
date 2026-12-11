import { Platform } from 'react-native';
import { API_BASE_URL } from '../config/api';
import { tokenStorage } from '../auth/storage';

type ApiError = { code: string; message: string; details?: unknown };
let csrfToken: string | null = null;
export class HttpError extends Error { constructor(public status: number, public payload: ApiError) { super(payload.message); } }

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const nativeToken = Platform.OS === 'web' ? null : await tokenStorage.get();
  if (nativeToken) headers.set('authorization', `Bearer ${nativeToken}`);
  const anonymousAuth = path === '/auth/login' || path === '/auth/register';
  const emailLinkConfirmation = path === '/me/guest-type/email-verification/confirm';
  if (Platform.OS === 'web' && !anonymousAuth && !emailLinkConfirmation && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!csrfToken) {
      const csrfResponse = await fetch(`${API_BASE_URL}/auth/csrf`, { credentials: 'include' });
      if (!csrfResponse.ok) throw new HttpError(csrfResponse.status, await csrfResponse.json());
      csrfToken = (await csrfResponse.json()).csrfToken;
    }
    headers.set('x-csrf-token', csrfToken!);
  }
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, method, headers, credentials: Platform.OS === 'web' ? 'include' : 'omit' });
  if (response.status === 204 || (response.status === 202 && path === '/me/guest-type/email-verification')) return undefined as T;
  const payload = await response.json();
  if (!response.ok) throw new HttpError(response.status, payload);
  return payload as T;
}

export async function login(email: string, password: string) {
  const result = await api<{ accessToken?: string; csrfToken?: string; user: User }>('/auth/login', {
    method: 'POST', body: JSON.stringify({ email, password, platform: Platform.OS === 'web' ? 'web' : 'native' }),
  });
  csrfToken = result.csrfToken ?? null;
  if (result.accessToken) await tokenStorage.set(result.accessToken);
  return result.user;
}

export async function register(input: { email: string; password: string; name: string; defaultHubId: string }) {
  const result = await api<{ accessToken?: string; csrfToken?: string; user: User; verificationEmailSent?: boolean }>('/auth/register', {
    method: 'POST', body: JSON.stringify({ ...input, platform: Platform.OS === 'web' ? 'web' : 'native' }),
  });
  csrfToken = result.csrfToken ?? null;
  if (result.accessToken) await tokenStorage.set(result.accessToken);
  return { user: result.user, verificationEmailSent: result.verificationEmailSent };
}

export const getMe = () => api<User>('/me');

export async function logout() {
  try { await api<void>('/auth/logout', { method: 'POST' }); }
  finally { csrfToken = null; await tokenStorage.clear(); }
}

export type User = { id: string; email: string; name: string; role: 'guest' | 'staff' | 'admin'; defaultHubId: string | null; declaredGuestType: 'internal' | 'external'; confirmedGuestType: 'internal' | 'external'; verificationStatus: 'external' | 'pending' | 'confirmed_internal' };
