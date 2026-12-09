// Login-tokenet huskes på enheden i 30 dage (R13). PWA'en bruger localStorage;
// uden localStorage (fx under server-rendering) holdes det kun i hukommelsen.
const KEY = 'madkastellet.token';
let memoryToken: string | null = null;

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function getToken(): string | null {
  return storage()?.getItem(KEY) ?? memoryToken;
}

export function setToken(token: string | null): void {
  memoryToken = token;
  const s = storage();
  if (!s) return;
  if (token) s.setItem(KEY, token);
  else s.removeItem(KEY);
}
