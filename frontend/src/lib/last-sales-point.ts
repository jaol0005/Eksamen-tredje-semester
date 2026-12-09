// Husker det sidst valgte salgssted, så retur-siden kan tilbyde "Prøv igen" og
// "Vælg en anden metode" på samme salgssted (FR-012).
const KEY = 'madkastellet.lastSalesPointId';

export function rememberSalesPoint(id: string): void {
  try {
    sessionStorage.setItem(KEY, id);
  } catch {
    // Uden sessionStorage går "Prøv igen" til forsiden.
  }
}

export function lastSalesPoint(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}
