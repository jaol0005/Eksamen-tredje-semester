export function formatOre(amountOre) {
  if (!Number.isSafeInteger(amountOre)) throw new TypeError('Beløb skal være et helt antal øre.');
  return new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK' }).format(amountOre / 100);
}

export function assertPositiveOre(amountOre) {
  if (!Number.isSafeInteger(amountOre) || amountOre <= 0) throw new RangeError('Beløb skal være et positivt heltal øre.');
  return amountOre;
}
