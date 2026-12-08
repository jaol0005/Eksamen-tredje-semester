// Token gemmes i localStorage i PWA'en; i andre miljøer (fx tests) holdes den i hukommelsen.
const memory = new Map<string, string>();

function ls(): Storage | undefined {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

export const storage = {
  get(key: string): string | null {
    return ls()?.getItem(key) ?? memory.get(key) ?? null;
  },
  set(key: string, value: string) {
    const s = ls();
    if (s) s.setItem(key, value);
    else memory.set(key, value);
  },
  remove(key: string) {
    ls()?.removeItem(key);
    memory.delete(key);
  },
};
