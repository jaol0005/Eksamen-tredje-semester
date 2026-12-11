import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const htmlPath = new URL('../dist/index.html', import.meta.url);
let html = await readFile(htmlPath, 'utf8');
html = html.replace('<html lang="en">', '<html lang="da">');
const tags = [
  '<link rel="manifest" href="/manifest.json">',
  '<link rel="icon" type="image/svg+xml" href="/icons/icon-192.svg">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
  '<meta name="apple-mobile-web-app-title" content="Madkastellet">',
  '<meta name="theme-color" content="#173a35">',
  '<link rel="apple-touch-icon" href="/icons/icon-192.svg">',
].join('\n');
html = html.replace('</head>', `${tags}\n</head>`);
html = html.replace('</body>', '<script>if("serviceWorker" in navigator){let controlled=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener("controllerchange",()=>{if(controlled&&!/checkout|return|fake-checkout/.test(location.pathname))location.reload();controlled=true});window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"}).then(r=>r.update()).catch(()=>{}));}</script>\n</body>');
await writeFile(htmlPath, html);

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const children = await Promise.all(entries.map((entry) => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(absolute) : [absolute];
  }));
  return children.flat();
}

const distPath = new URL('../dist/', import.meta.url);
const staticPaths = (await Promise.all(['_expo/static', 'assets', 'icons'].map((part) => filesUnder(new URL(part, distPath).pathname))))
  .flat()
  .map((file) => `/${path.relative(distPath.pathname, file).split(path.sep).join('/')}`);
const version = createHash('sha256').update(staticPaths.sort().join('\n')).digest('hex').slice(0,12);
const serviceWorker = `const CACHE_NAME = 'madkastellet-shell-${version}';
const SHELL = ['/', '/manifest.json', ...${JSON.stringify(staticPaths)}];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('madkastellet-shell-') && key !== CACHE_NAME).map(key => caches.delete(key))))); self.clients.claim(); });
self.addEventListener('fetch', event => {
  const request = event.request; const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') { event.respondWith(fetch(request).catch(async () => (await caches.match('/')))); return; }
  if (url.pathname.startsWith('/_expo/static/') || url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
});\n`;
await writeFile(new URL('../dist/sw.js', import.meta.url), serviceWorker);
