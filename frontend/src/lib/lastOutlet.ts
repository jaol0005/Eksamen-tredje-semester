// Sidst brugte salgssted huskes på enheden, så det er forvalgt næste gang (FR-002).
import { storage } from '../api/storage';

const KEY = 'madkastellet.lastOutlet';
export const lastOutlet = {
  get: () => storage.get(KEY) ?? undefined,
  set: (outletId: string) => storage.set(KEY, outletId),
};
