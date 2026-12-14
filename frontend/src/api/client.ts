import { Platform } from 'react-native';
import { API_BASE_URL } from '../config/api';
import { tokenStorage } from '../auth/storage';

type ApiError = { code: string; message: string; details?: unknown };
let csrfToken: string | null = null;
export class HttpError extends Error { constructor(public status: number, public payload: ApiError) { super(payload.message); } }

async function readApiResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  const body = await response.text();
  let payload: ApiError | T;
  try {
    if (!body.trim()) throw new SyntaxError('Tomt API-svar');
    payload = JSON.parse(body) as ApiError | T;
  } catch {
    const redirectedToWebPage = response.redirected || contentType.includes('text/html');
    throw new HttpError(response.status, {
      code: redirectedToWebPage ? 'ACCESS_REDIRECT' : 'INVALID_API_RESPONSE',
      message: redirectedToWebPage
        ? 'Appens API-kald blev sendt til en login- eller adgangsside. Åbn appen fra hjemmeskærmen, gennemfør Cloudflare-login, og prøv igen.'
        : `Appen modtog et tomt eller ugyldigt API-svar (HTTP ${response.status}). Kontrollér forbindelsen, og prøv igen.`,
    });
  }
  if (!response.ok) throw new HttpError(response.status, payload as ApiError);
  return payload as T;
}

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
      let csrfResponse: Response;
      try { csrfResponse = await fetch(`${API_BASE_URL}/auth/csrf`, { credentials: 'include' }); }
      catch { throw new HttpError(0, { code: 'NETWORK_ERROR', message: 'Forbindelsen til appen blev afbrudt. Kontrollér internet- og Cloudflare-forbindelsen, og prøv igen.' }); }
      const csrfPayload = await readApiResponse<{ csrfToken: string }>(csrfResponse);
      csrfToken = csrfPayload.csrfToken;
    }
    headers.set('x-csrf-token', csrfToken!);
  }
  let response: Response;
  try { response = await fetch(`${API_BASE_URL}${path}`, { ...options, method, headers, credentials: Platform.OS === 'web' ? 'include' : 'omit' }); }
  catch { throw new HttpError(0, { code: 'NETWORK_ERROR', message: 'Forbindelsen til appens API blev afbrudt. Kontrollér internet- og Cloudflare-forbindelsen, og prøv igen.' }); }
  if (response.status === 202 && path === '/me/guest-type/email-verification') return undefined as T;
  return readApiResponse<T>(response);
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
