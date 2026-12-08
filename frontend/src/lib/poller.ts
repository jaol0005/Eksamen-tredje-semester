// Genbrugelig polling: køkkenoversigten (hvert 10. s) og verificering efter retur fra Nets (hvert 2. s i op til 30 s).

/**
 * Kalder fetcher med det samme og derefter hvert intervalMs. Et svar på undefined betyder "uændret" (304)
 * og giver ingen opdatering. Fejl rapporteres, og pollingen fortsætter. Returnerer en stop-funktion.
 */
export function startPolling<T>(
  fetcher: () => Promise<T | undefined>,
  onData: (data: T) => void,
  intervalMs: number,
  onError?: (error: unknown) => void,
): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const tick = async () => {
    try {
      const data = await fetcher();
      if (!stopped && data !== undefined) onData(data);
    } catch (error) {
      if (!stopped) onError?.(error);
    }
    if (!stopped) timer = setTimeout(tick, intervalMs);
  };
  void tick();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}

/** Kalder verify, indtil settled(svar) er sand eller tiden er gået. Fejlende kald prøves igen. */
export async function verifyUntilSettled<T>(
  verify: () => Promise<T>,
  settled: (result: T) => boolean,
  { intervalMs = 2000, timeoutMs = 30_000 }: { intervalMs?: number; timeoutMs?: number } = {},
): Promise<{ result: T | undefined; timedOut: boolean }> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  for (;;) {
    try {
      last = await verify();
      if (settled(last)) return { result: last, timedOut: false };
    } catch {
      // Fx 504 fra Nets; vi prøver igen ved næste interval.
    }
    if (Date.now() + intervalMs > deadline) return { result: last, timedOut: true };
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
