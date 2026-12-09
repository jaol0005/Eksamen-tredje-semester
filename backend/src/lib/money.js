// Beløb er heltal i øre (C9). Visning i danske kroner.

/** Kaster, hvis beløbet ikke er et heltal i øre. */
export function assertOre(amount) {
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount)) {
    throw new TypeError(`Beløbet skal være et heltal i øre: ${amount}`);
  }
  return amount;
}

/** 6190 → '61,90 kr.' og 81367550 → '813.675,50 kr.' */
export function formatKr(amountOre) {
  assertOre(amountOre);
  const sign = amountOre < 0 ? '-' : '';
  const abs = Math.abs(amountOre);
  const kr = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const ore = String(abs % 100).padStart(2, '0');
  return `${sign}${kr},${ore} kr.`;
}
