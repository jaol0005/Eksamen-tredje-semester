// Browserfunktioner til betalingsskærmen i PWA'en (FR-018, FR-023, R14). Alle funktioner gør
// ingenting uden for browseren eller i browsere, der ikke understøtter dem.

type WakeLockSentinelLike = { release(): Promise<void> };
type WakeLockNavigator = Navigator & {
  wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
};

const hasDocument = () => typeof document !== 'undefined';

/**
 * Holder skærmen tændt, mens betalingsskærmen er åben (Screen Wake Lock API, Safari 16.4+).
 * Låsen slippes af browseren, når siden skjules, så den tages igen, når siden vises.
 * @returns en funktion, der slipper låsen
 */
export function keepScreenOn(): () => void {
  if (!hasDocument() || typeof navigator === 'undefined') return () => {};
  const nav = navigator as WakeLockNavigator;
  if (!nav.wakeLock) return () => {};
  let sentinel: WakeLockSentinelLike | null = null;
  let active = true;

  const request = () => {
    if (!active || document.visibilityState !== 'visible') return;
    nav.wakeLock
      ?.request('screen')
      .then((s) => {
        if (active) sentinel = s;
        else s.release().catch(() => {});
      })
      .catch(() => {});
  };

  request();
  document.addEventListener('visibilitychange', request);
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', request);
    sentinel?.release().catch(() => {});
    sentinel = null;
  };
}

function setMeta(name: string, content: string): () => void {
  if (!hasDocument()) return () => {};
  let meta = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  const created = !meta;
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = name;
    document.head.appendChild(meta);
  }
  const previous = meta.content;
  meta.content = content;
  return () => {
    if (created) meta?.remove();
    else if (meta) meta.content = previous;
  };
}

/**
 * Ingen zoom og dagens farve i browserens statuslinje, kun mens betalingsskærmen er åben. Resten
 * af appen kan stadig zoomes (tilgængelighed).
 * @returns en funktion, der sætter det hele tilbage
 */
export function paymentScreenMode(themeColor: string): () => void {
  const restoreViewport = setMeta(
    'viewport',
    'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover',
  );
  const restoreTheme = setMeta('theme-color', themeColor);
  let restoreTouch = () => {};
  if (hasDocument()) {
    const body = document.body.style;
    const previous = body.touchAction;
    body.touchAction = 'manipulation';
    restoreTouch = () => {
      body.touchAction = previous;
    };
  }
  return () => {
    restoreViewport();
    restoreTheme();
    restoreTouch();
  };
}
