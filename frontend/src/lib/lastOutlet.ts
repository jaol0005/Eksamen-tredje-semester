import * as SecureStore from 'expo-secure-store';

const KEY = 'madkastellet.last-outlet';
export const lastOutletStorage = {
  get: () => SecureStore.getItemAsync(KEY),
  set: (outletId: string) => SecureStore.setItemAsync(KEY, outletId, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
};
