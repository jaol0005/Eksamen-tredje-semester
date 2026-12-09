import { createHmac } from 'node:crypto';
import { config } from '../config.js';

const palettes = [
  ['#173A35', '#D5A14A', '#F7F6F1'], ['#24324A', '#E3A66B', '#F6F0E7'],
  ['#3E3438', '#D6B38C', '#F4EEE7'], ['#1D4548', '#E1B84C', '#F7F4E9'],
  ['#443B62', '#E5A08B', '#F8F1EB'], ['#3C4B37', '#D4A553', '#F4F2E9'],
  ['#553B34', '#D89165', '#F6EFE8'], ['#27485A', '#D5BF86', '#F3F4EF'],
  ['#4A4252', '#D88976', '#F5F0EA'], ['#28473A', '#CDA85E', '#F7F4E9'],
  ['#4C3B55', '#DFAF72', '#F6F0EA'], ['#344A58', '#D9A17A', '#F5F0E8'],
];
const symbols = ['✳', '✿', '❋', '✦', '❈', '✺', '❀', '✧', '✽', '✷', '❃', '✹', '❊', '✵', '✶', '❁', '✸', '✻', '✼', '❉', '✴', '❂', '✾', '❇'];

function digest(date, secret) {
  return createHmac('sha256', secret).update(date).digest();
}

function isoDate(value) {
  const date = typeof value === 'string' ? value : value.toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
    throw new TypeError('Temaets dato skal være en gyldig ISO-dato.');
  }
  return date;
}

export function dailyTheme(value = new Date(), secret = config.DAILY_THEME_SECRET) {
  const target = isoDate(value);
  const year = target.slice(0, 4);
  let date = `${year}-01-01`;
  let paletteIndex = -1;
  let current;
  while (date <= target) {
    const hash = digest(date, secret);
    const baseIndex = hash.readUInt32BE(0) % palettes.length;
    paletteIndex = baseIndex === paletteIndex ? (baseIndex + 1) % palettes.length : baseIndex;
    if (date === target) current = hash;
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    date = next.toISOString().slice(0, 10);
  }
  return { date: target, colors: palettes[paletteIndex], symbol: symbols[current[4] % symbols.length], patternSeed: current.readUInt32BE(5) };
}

export { palettes };
