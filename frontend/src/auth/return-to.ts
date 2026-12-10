// Husker siden, som en bruger uden login prøvede at åbne (fx linket fra verificeringsmailen),
// så login kan sende tilbage til den bagefter. Gemmes kun i fanens sessionStorage.
const KEY = 'madkastellet.returnTo';

function session(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.sessionStorage ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/** Gemmer den aktuelle adresse (sti + query) i browseren. */
export function rememberReturnTo(): void {
  if (typeof window === 'undefined') return;
  const { pathname, search } = window.location;
  if (pathname === '/' || pathname.startsWith('/login') || pathname.startsWith('/register')) return;
  session()?.setItem(KEY, `${pathname}${search}`);
}

/** Den gemte adresse (kun stier i appen), som samtidig glemmes. */
export function takeReturnTo(): string | null {
  const s = session();
  const value = s?.getItem(KEY) ?? null;
  s?.removeItem(KEY);
  return value && value.startsWith('/') && !value.startsWith('//') ? value : null;
}
