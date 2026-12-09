// Visning af beløb og id'er i appen (beløb er heltal i øre, C9).

/** 6190 → '61,90 kr.' */
export function formatKr(amountOre: number): string {
  const abs = Math.abs(amountOre);
  const kr = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${amountOre < 0 ? '-' : ''}${kr},${String(abs % 100).padStart(2, '0')} kr.`;
}

/** Et uuid til Idempotency-Key. crypto.randomUUID kræver HTTPS eller localhost. */
export function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
