// Dagens visuelle udtryk på betalingsskærmen: farve og symbol pr. dansk dato (FR-019, SC-006, C3,
// research R6). Del af den fælles kerne, så takeaway kan bruge samme udtryk.
//
// Farve: datoerne deles i blokke på 7 dage fra mandag 2026-01-05. Hver blok får en permutation af
// de 7 farver fra HMAC-SHA256(secret, 'colors:' + blokstart), og dag i i blokken får farve i. Er
// blokkens første farve den samme som den forrige bloks sidste, byttes blokkens første og anden.
// Byttet rører aldrig plads 6, så reglen afhænger kun af den forrige blok, ikke af alle tidligere
// dage, og to dage i træk har aldrig samme farve.
// Symbol: HMAC-SHA256(secret, 'symbol:' + dato) mod 12.
import { createHmac } from 'node:crypto';
import { toDanishDate } from './time.js';

/** 7 farver med kontrast på mindst 4.5:1 mod hvid tekst (testet i daily-theme.test.js). */
export const PALETTE = Object.freeze([
  '#1B5E20', // grøn
  '#0D47A1', // blå
  '#B71C1C', // rød
  '#4A148C', // lilla
  '#006064', // petrol
  '#880E4F', // magenta
  '#5D4037', // brun
]);

/** Kontraktens 12 symboler (DailyTheme.symbol). */
export const SYMBOLS = Object.freeze([
  'star',
  'leaf',
  'wave',
  'heart',
  'sun',
  'moon',
  'drop',
  'flower',
  'bolt',
  'crown',
  'anchor',
  'bell',
]);

const DAY_MS = 86_400_000;
const BLOCK_DAYS = 7;
const EPOCH = Date.UTC(2026, 0, 5); // mandag 2026-01-05

function parseDate(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new TypeError(`Ugyldig dato: ${date}`);
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (new Date(ms).toISOString().slice(0, 10) !== date) {
    throw new TypeError(`Ugyldig dato: ${date}`);
  }
  return ms;
}

const isoDate = (ms) => new Date(ms).toISOString().slice(0, 10);

function hmac(secret, message) {
  return createHmac('sha256', secret).update(message).digest();
}

/** Fisher–Yates-permutation af 0..6 styret af HMAC'en for blokken (32-bit tal, så modulo-skævheden er ubetydelig). */
function rawPermutation(secret, blockIndex) {
  const digest = hmac(secret, `colors:${isoDate(EPOCH + blockIndex * BLOCK_DAYS * DAY_MS)}`);
  const perm = [0, 1, 2, 3, 4, 5, 6];
  for (let i = perm.length - 1; i > 0; i--) {
    const j = digest.readUInt32BE((perm.length - 1 - i) * 4) % (i + 1);
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  return perm;
}

function blockPermutation(secret, blockIndex) {
  const perm = rawPermutation(secret, blockIndex);
  const previousLast = rawPermutation(secret, blockIndex - 1)[BLOCK_DAYS - 1];
  if (perm[0] === previousLast) [perm[0], perm[1]] = [perm[1], perm[0]];
  return perm;
}

/**
 * Dagens udtryk for en dansk dato (kontraktens DailyTheme).
 * @param {string} date 'YYYY-MM-DD' (dansk dato)
 * @param {string} secret DAILY_THEME_SECRET
 * @returns {{ date: string, colorIndex: number, color: string, symbol: string }}
 */
export function dailyTheme(date, secret) {
  if (!secret) throw new TypeError('DAILY_THEME_SECRET mangler');
  const dayIndex = Math.round((parseDate(date) - EPOCH) / DAY_MS);
  const blockIndex = Math.floor(dayIndex / BLOCK_DAYS);
  const dayInBlock = dayIndex - blockIndex * BLOCK_DAYS;
  const colorIndex = blockPermutation(secret, blockIndex)[dayInBlock];
  const symbol = SYMBOLS[hmac(secret, `symbol:${date}`).readUInt32BE(0) % SYMBOLS.length];
  return { date, colorIndex, color: PALETTE[colorIndex], symbol };
}

/** Udtrykket for den danske dato på et tidspunkt (fx bekræftelsens confirmed_at). */
export function themeForInstant(ts, secret) {
  return dailyTheme(toDanishDate(ts), secret);
}
