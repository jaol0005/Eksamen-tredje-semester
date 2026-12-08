// Beløb er altid heltal i øre (C9). Formatering til danske kroner sker kun ved visning.
export function assertOre(value) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new TypeError(`Beløb skal være et ikke-negativt heltal i øre, fik ${value}`);
  }
  return value;
}

const fmt = new Intl.NumberFormat('da-DK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatKr(ore) {
  assertOre(ore);
  return `${fmt.format(ore / 100)} kr.`;
}
