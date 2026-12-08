// Fælles API-klient: sender token, oversætter fejl til danske beskeder fra backendens `message`, og 401 → login.
import { storage } from './storage';

const TOKEN_KEY = 'madkastellet.token';
// I PWA'en ligger API'et på samme adresse under /api (nginx videresender). I udvikling kan det sættes.
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? '/api').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: { field?: string; message: string }[] = [],
  ) {
    super(message);
  }
}

let onUnauthorized: (() => void) | undefined;
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

export const tokenStore = {
  get: () => storage.get(TOKEN_KEY),
  set: (token: string) => storage.set(TOKEN_KEY, token),
  clear: () => storage.remove(TOKEN_KEY),
};

type Options = { method?: string; body?: unknown; etag?: string; signal?: AbortSignal };

/** Svar med ETag-understøttelse: `notModified` er sand ved 304. */
export type Conditional<T> = { notModified: true; etag?: string } | { notModified: false; etag?: string; data: T };

async function send(path: string, { method = 'GET', body, etag, signal }: Options): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (etag) headers['If-None-Match'] = etag;
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Kunne ikke få forbindelse. Tjek din internetforbindelse og prøv igen.');
  }
  if (res.status === 401 && token) {
    tokenStore.clear();
    onUnauthorized?.();
  }
  if (!res.ok && res.status !== 304) {
    let payload: { code?: string; message?: string; details?: { field?: string; message: string }[] } = {};
    try {
      payload = await res.json();
    } catch {
      // Ikke-JSON fejl, fx fra proxy.
    }
    throw new ApiError(
      res.status,
      payload.code ?? `HTTP_${res.status}`,
      payload.message ?? 'Der skete en fejl. Prøv igen om lidt.',
      payload.details,
    );
  }
  return res;
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const res = await send(path, options);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function apiConditional<T>(path: string, etag?: string): Promise<Conditional<T>> {
  const res = await send(path, { etag });
  const newEtag = res.headers.get('ETag') ?? undefined;
  if (res.status === 304) return { notModified: true, etag: newEtag ?? etag };
  return { notModified: false, etag: newEtag, data: (await res.json()) as T };
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const detail = error.details.map((d) => d.message).filter(Boolean);
    return detail.length ? `${error.message} ${detail.join(' ')}` : error.message;
  }
  return 'Der skete en uventet fejl. Prøv igen.';
}

export function qs(params: Record<string, string | undefined>): string {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as [string, string][]).toString();
  return s ? `?${s}` : '';
}
