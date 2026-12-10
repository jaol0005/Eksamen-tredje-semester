// De 12 symboler fra kontraktens DailyTheme.symbol som SVG (viewBox 0 0 100 100), FR-019, C3.
// Hvert symbol har sin egen silhuet (spidser, buer, streger, hul), så de kan skelnes uden
// farvesyn. `C` erstattes med farven, når symbolet tegnes.

export type SymbolName =
  | 'star'
  | 'leaf'
  | 'wave'
  | 'heart'
  | 'sun'
  | 'moon'
  | 'drop'
  | 'flower'
  | 'bolt'
  | 'crown'
  | 'anchor'
  | 'bell';

const stroke = (w: number) =>
  `fill="none" stroke="C" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

export const SYMBOL_SHAPES: Record<SymbolName, string> = {
  star: `<polygon fill="C" points="50,5 61.2,34.6 92.8,36.1 68.1,55.9 76.5,86.4 50,69 23.5,86.4 31.9,55.9 7.2,36.1 38.8,34.6"/>`,
  leaf: `<path fill="C" d="M18 82 C14 40 42 12 90 10 C90 58 62 88 18 82 Z"/><path ${stroke(7)} d="M8 92 L40 60"/>`,
  wave: [30, 50, 70]
    .map((y) => `<path ${stroke(8)} d="M6 ${y} Q17 ${y - 12} 28 ${y} T50 ${y} T72 ${y} T94 ${y}"/>`)
    .join(''),
  heart: `<path fill="C" d="M50 90 C20 68 6 52 6 33 C6 18 17 8 30 8 C39 8 46 13 50 21 C54 13 61 8 70 8 C83 8 94 18 94 33 C94 52 80 68 50 90 Z"/>`,
  sun:
    `<circle fill="C" cx="50" cy="50" r="19"/>` +
    [0, 45, 90, 135, 180, 225, 270, 315]
      .map((a) => {
        const r = (a * Math.PI) / 180;
        const p = (d: number) =>
          `${(50 + d * Math.cos(r)).toFixed(1)} ${(50 + d * Math.sin(r)).toFixed(1)}`;
        return `<path ${stroke(8)} d="M${p(30)} L${p(45)}"/>`;
      })
      .join(''),
  moon: `<path fill="C" d="M60 6 A44 44 0 1 0 94 68 A36 36 0 1 1 60 6 Z"/>`,
  drop: `<path fill="C" d="M50 4 C50 4 16 46 16 64 A34 34 0 0 0 84 64 C84 46 50 4 50 4 Z"/>`,
  flower:
    [0, 60, 120, 180, 240, 300]
      .map((a) => {
        const r = (a * Math.PI) / 180;
        return `<circle fill="C" cx="${(50 + 26 * Math.cos(r)).toFixed(1)}" cy="${(50 + 26 * Math.sin(r)).toFixed(1)}" r="17"/>`;
      })
      .join('') + `<circle fill="C" cx="50" cy="50" r="14"/>`,
  bolt: `<polygon fill="C" points="60,4 14,58 46,58 34,96 86,38 54,38"/>`,
  crown: `<polygon fill="C" points="8,76 8,24 30,50 50,14 70,50 92,24 92,76"/><rect fill="C" x="8" y="82" width="84" height="10" rx="3"/>`,
  anchor:
    `<circle ${stroke(7)} cx="50" cy="15" r="9"/>` +
    `<path ${stroke(8)} d="M50 24 L50 90 M30 38 L70 38 M12 58 Q16 90 50 90 Q84 90 88 58"/>` +
    `<path fill="C" d="M4 64 L12 50 L20 64 Z M80 64 L88 50 L96 64 Z"/>`,
  bell: `<path fill="C" d="M50 6 C30 6 22 24 22 44 L22 64 L10 78 L90 78 L78 64 L78 44 C78 24 70 6 50 6 Z"/><circle fill="C" cx="50" cy="88" r="9"/>`,
};

export const SYMBOL_LABELS: Record<SymbolName, string> = {
  star: 'stjerne',
  leaf: 'blad',
  wave: 'bølge',
  heart: 'hjerte',
  sun: 'sol',
  moon: 'måne',
  drop: 'dråbe',
  flower: 'blomst',
  bolt: 'lyn',
  crown: 'krone',
  anchor: 'anker',
  bell: 'klokke',
};

/** Hele SVG-dokumentet for symbolet i farven. */
export function symbolSvg(name: SymbolName, color: string): string {
  const body = SYMBOL_SHAPES[name].replace(/"C"/g, `"${color}"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`;
}

/**
 * SVG'en som data-URI til <Image>. react-native-web URL-koder selv indholdet efter
 * 'data:image/svg+xml;utf8,', så det må ikke kodes her (ellers kodes det to gange og vises ikke).
 */
export function symbolDataUri(name: SymbolName, color: string): string {
  return `data:image/svg+xml;utf8,${symbolSvg(name, color)}`;
}
