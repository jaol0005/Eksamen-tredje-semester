// Henter ugens menu fra et menu-API over HTTP: GET <url>?from=YYYY-MM-DD&to=YYYY-MM-DD.
// Svaret skal være JSON: enten en liste eller { days: [...] } med { date, title, description }.
import { MenuSource, MenuSourceError } from './MenuSource.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class HttpMenuSource extends MenuSource {
  constructor({ url, timeoutMs = 10_000, fetchImpl = fetch }) {
    super();
    this.url = url;
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  get name() {
    return 'api';
  }

  async fetchWeek(from, to) {
    const url = new URL(this.url);
    url.searchParams.set('from', from);
    url.searchParams.set('to', to);
    let res;
    try {
      res = await this.fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(this.timeoutMs) });
    } catch (err) {
      throw new MenuSourceError('Menu-API’et svarede ikke', err);
    }
    if (!res.ok) throw new MenuSourceError(`Menu-API’et svarede ${res.status}`);
    const body = await res.json().catch(() => null);
    const list = Array.isArray(body) ? body : body?.days;
    if (!Array.isArray(list)) throw new MenuSourceError('Menu-API’et gav et ukendt format');
    return list
      .filter((d) => typeof d?.date === 'string' && DATE.test(d.date) && typeof d.title === 'string' && d.title.trim())
      .filter((d) => d.date >= from && d.date <= to)
      .map((d) => ({
        date: d.date,
        title: d.title.trim().slice(0, 200),
        description: typeof d.description === 'string' ? d.description.trim().slice(0, 1000) : '',
      }));
  }
}
