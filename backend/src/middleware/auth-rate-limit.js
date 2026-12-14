import { isIP } from 'node:net';

// The web proxy overwrites both headers. The API is private to the Compose network.
export function clientIdentity(request) {
  if (request.get('x-madkastellet-port') === '8081') {
    const ip = request.get('x-madkastellet-client') ?? '';
    return isIP(ip) ? `tunnel:${ip.toLowerCase()}` : null;
  }
  if (request.get('x-madkastellet-port') === '8080') return 'local';
  // Direct API access is reserved for trusted containers on the Compose network.
  return `direct:${request.socket.remoteAddress ?? 'unknown'}`;
}

export function createAuthLimiter({ max, windowMs = 15 * 60_000, now = Date.now, capacity = 10000 } = {}) {
  const entries = new Map();
  return (request, response, next) => {
    const key = clientIdentity(request);
    if (!key) return response.status(403).json({ code: 'INVALID_CLIENT', message: 'Forbindelsen kunne ikke valideres.' });
    const time = now();
    let entry = entries.get(key);
    if (!entry || entry.until <= time) {
      if (entries.size >= capacity) {
        for (const [id, value] of entries) if (value.until <= time) entries.delete(id);
        if (entries.size >= capacity) return response.status(429).json({ code: 'RATE_LIMITED', message: 'For mange forsøg. Prøv igen senere.' });
      }
      entry = { count: 0, until: time + windowMs };
      entries.set(key, entry);
    }
    if (entry.count >= max) {
      response.set('Retry-After', String(Math.max(1, Math.ceil((entry.until - time) / 1000))));
      return response.status(429).json({ code: 'RATE_LIMITED', message: 'For mange forsøg. Vent, og prøv igen senere.' });
    }
    entry.count += 1;
    return next();
  };
}

const demoAccounts = new Set(['gaest@demo.local', 'intern@demo.local', 'afventer@demo.local', 'personale@demo.local', 'admin@demo.local']);
export function blockPublicDemoLogin(request, response, next) {
  if (request.get('x-madkastellet-port') === '8081' && demoAccounts.has(String(request.body?.email ?? '').trim().toLowerCase())) {
    return response.status(403).json({ code: 'FORBIDDEN', message: 'Denne demokonto kan kun bruges lokalt.' });
  }
  return next();
}
