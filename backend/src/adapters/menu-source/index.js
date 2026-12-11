import { FakeMenuSource } from './FakeMenuSource.js';
import { HttpMenuSource } from './HttpMenuSource.js';

export function createMenuSource(cfg) {
  if (cfg.MENU_SOURCE === 'api') return new HttpMenuSource({ url: cfg.MENU_API_URL, timeoutMs: cfg.MENU_TIMEOUT_MS });
  return new FakeMenuSource();
}
