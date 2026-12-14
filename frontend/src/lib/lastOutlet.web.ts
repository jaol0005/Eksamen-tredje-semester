const KEY = 'madkastellet.last-outlet';
export const lastOutletStorage = {
  async get() { try { return globalThis.sessionStorage?.getItem(KEY) ?? null; } catch { return null; } },
  async set(outletId: string) { try { globalThis.sessionStorage?.setItem(KEY,outletId); } catch { /* Optional, non-sensitive preference. */ } },
};
