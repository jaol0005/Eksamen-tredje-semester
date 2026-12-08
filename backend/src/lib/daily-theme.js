// Dagens visuelle udtryk på betalingsskærmen (FR-013–FR-015, C3, research-fase1.md R4).
// Beregnes af serveren med HMAC-SHA256 af den danske dato og en hemmelig nøgle, så det skifter hver
// dag og ikke kan forudsiges uden nøglen.
//
// To på hinanden følgende dage får aldrig samme palet: paletterne er delt i to grupper á 6, og
// lige og ulige dage (regnet fra 1970-01-01) vælger hver fra sin egen gruppe.
import crypto from 'node:crypto';
import { danishDate } from './time.js';

// Hver palet: baggrund, mønster og accent. Mørke baggrunde giver god kontrast til hvid tekst.
export const PALETTES = [
  ['#1B5E20', '#A5D6A7', '#FFEB3B'],
  ['#0D47A1', '#90CAF9', '#FFB300'],
  ['#4A148C', '#CE93D8', '#00E5FF'],
  ['#B71C1C', '#EF9A9A', '#FFF59D'],
  ['#004D40', '#80CBC4', '#FF8A65'],
  ['#E65100', '#FFCC80', '#1A237E'],
  ['#263238', '#B0BEC5', '#FF4081'],
  ['#880E4F', '#F48FB1', '#C6FF00'],
  ['#01579B', '#81D4FA', '#FFD54F'],
  ['#33691E', '#C5E1A5', '#E040FB'],
  ['#3E2723', '#BCAAA4', '#40C4FF'],
  ['#311B92', '#B39DDB', '#FFAB40'],
];

export const SYMBOLS = [
  'star',
  'leaf',
  'wave',
  'sun',
  'moon',
  'heart',
  'diamond',
  'flower',
  'bolt',
  'cloud',
  'drop',
  'flame',
  'tree',
  'fish',
  'bird',
  'anchor',
  'crown',
  'key',
  'bell',
  'snowflake',
  'apple',
  'cup',
  'feather',
  'shell',
];

function dayNumber(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** @param {string|Date} dateOrDay 'YYYY-MM-DD' (dansk dato) eller et tidspunkt */
export function dailyTheme(dateOrDay, secret) {
  if (!secret) throw new Error('DAILY_THEME_SECRET mangler');
  const date = dateOrDay instanceof Date ? danishDate(dateOrDay) : dateOrDay;
  const mac = crypto.createHmac('sha256', secret).update(date).digest();
  const group = dayNumber(date) % 2; // 0: palet 0–5, 1: palet 6–11
  const paletteIndex = group * 6 + (mac[0] % 6);
  return {
    date,
    colors: PALETTES[paletteIndex],
    symbol: SYMBOLS[mac[1] % SYMBOLS.length],
    patternSeed: mac.readUInt32BE(2),
  };
}
