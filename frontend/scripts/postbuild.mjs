// Efter `expo export -p web`: tilføjer PWA-manifest, ikoner og iOS-meta-tags til dist/index.html,
// så appen kan føjes til hjemmeskærmen på iPhone og Android (plan.md: Expo PWA).
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../dist/index.html', import.meta.url);
let html = readFileSync(file, 'utf8');

const tags = [
  '<link rel="manifest" href="/manifest.webmanifest" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  '<meta name="apple-mobile-web-app-title" content="Madkastellet" />',
  '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />',
].join('\n    ');

if (!html.includes('rel="manifest"')) html = html.replace('</head>', `    ${tags}\n  </head>`);
html = html.replace(/<html lang="[^"]*"/, '<html lang="da"').replace(/<title>[^<]*<\/title>/, '<title>Madkastellet</title>');
writeFileSync(file, html);
console.log('PWA-tags tilføjet til dist/index.html');
