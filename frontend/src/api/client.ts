// API-klienten (C8, FR-025). Typerne kommer fra backend/openapi.yaml (npm run gen:api).
// - Sender login-tokenet med.
// - Fejl fra API'et har altid en dansk message (kontraktens Error), som vises direkte.
// - 401 logger brugeren ud, så appen sender til login.
// - Netværksfejl giver en dansk besked.
import { getToken, setToken } from '../auth/token';
import type { components } from './schema';

export type Schemas = components['schemas'];
export type ApiErrorBody = Schemas['Error'];

// Samme origin som PWA'en (nginx sender /api videre). Under `expo start` kan
// EXPO_PUBLIC_API_URL pege på API'et, fx http://localhost:3000.
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorBody['details'];
  readonly pendingPurchaseId?: string;
  readonly pendingOrderId?: string;
  readonly requestId?: string;

  // code er kontraktens Error.code, eller 'NETWORK', når serveren ikke kunne nås.
  constructor(
    status: number,
    body: Omit<Partial<ApiErrorBody>, 'code'> & { code: string; message: string },
  ) {
    super(body.message);
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code;
    this.details = body.details;
    this.pendingPurchaseId = body.pendingPurchaseId;
    this.pendingOrderId = body.pendingOrderId;
    this.requestId = body.requestId;
  }
}

export const NETWORK_ERROR_MESSAGE =
  'Ingen forbindelse til serveren. Tjek din internetforbindelse, og prøv igen.';

let unauthorizedHandler: (() => void) | null = null;

/** Kaldes ved 401, så appen kan logge ud og vise login. */
export function onUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export async function api<T>(
  method: Method,
  path: string,
  options: { body?: unknown; headers?: Record<string, string>; auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token && options.auth !== false) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/api${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, { code: 'NETWORK', message: NETWORK_ERROR_MESSAGE });
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const body = (data ?? {}) as Partial<ApiErrorBody>;
    if (res.status === 401 && token) {
      setToken(null);
      unauthorizedHandler?.();
    }
    throw new ApiError(res.status, {
      ...body,
      code: body.code ?? 'INTERNAL_ERROR',
      message: body.message ?? 'Der opstod en uventet fejl. Prøv igen om lidt.',
    });
  }
  return data as T;
}

/** Den danske besked for en vilkårlig fejl. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'Der opstod en uventet fejl. Prøv igen om lidt.';
}
