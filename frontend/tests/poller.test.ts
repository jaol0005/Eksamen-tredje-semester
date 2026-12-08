import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startPolling, verifyUntilSettled } from '../src/lib/poller';

describe('startPolling (køkkenoversigt, 10 s)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('henter med det samme og derefter hvert 10. sekund, så en ny bestilling vises inden for 30 s', async () => {
    let call = 0;
    const seen: string[][] = [];
    const stop = startPolling(
      async () => {
        call += 1;
        return call >= 2 ? ['T-001'] : [];
      },
      (data) => seen.push(data),
      10_000,
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.at(-1)).toEqual([]);
    // Bestillingen betales lige efter første hentning; den skal være synlig senest 30 s efter.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(seen.at(-1)).toEqual(['T-001']);
    stop();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(call).toBe(2);
  });

  it('springer opdatering over, når serveren svarer "uændret" (undefined)', async () => {
    const seen: unknown[] = [];
    const stop = startPolling(
      async () => undefined,
      (d) => seen.push(d),
      10_000,
    );
    await vi.advanceTimersByTimeAsync(20_000);
    expect(seen).toEqual([]);
    stop();
  });

  it('fortsætter efter en fejl og rapporterer den', async () => {
    let call = 0;
    const errors: unknown[] = [];
    const seen: unknown[] = [];
    const stop = startPolling(
      async () => {
        call += 1;
        if (call === 1) throw new Error('netværk');
        return ['ok'];
      },
      (d) => seen.push(d),
      10_000,
      (e) => errors.push(e),
    );
    await vi.advanceTimersByTimeAsync(10_000);
    expect(errors).toHaveLength(1);
    expect(seen).toEqual([['ok']]);
    stop();
  });
});

describe('verifyUntilSettled (retur fra Nets, hvert 2. s i op til 30 s)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('stopper ved første afklarede status', async () => {
    const statuses = ['pending', 'pending', 'confirmed'];
    const verify = vi.fn(async () => ({ status: statuses.shift()! }));
    const p = verifyUntilSettled(verify, (r) => r.status !== 'pending', { intervalMs: 2000, timeoutMs: 30_000 });
    await vi.advanceTimersByTimeAsync(4000);
    await expect(p).resolves.toEqual({ result: { status: 'confirmed' }, timedOut: false });
    expect(verify).toHaveBeenCalledTimes(3);
  });

  it('giver op efter 30 s og returnerer sidste svar', async () => {
    const verify = vi.fn(async () => ({ status: 'pending' }));
    const p = verifyUntilSettled(verify, (r) => r.status !== 'pending', { intervalMs: 2000, timeoutMs: 30_000 });
    await vi.advanceTimersByTimeAsync(31_000);
    await expect(p).resolves.toEqual({ result: { status: 'pending' }, timedOut: true });
    expect(verify.mock.calls.length).toBeLessThanOrEqual(16);
  });

  it('prøver igen, når et verify-kald fejler (fx 504)', async () => {
    let n = 0;
    const verify = vi.fn(async () => {
      n += 1;
      if (n === 1) throw new Error('timeout');
      return { status: 'failed' };
    });
    const p = verifyUntilSettled(verify, (r) => r.status !== 'pending', { intervalMs: 2000, timeoutMs: 30_000 });
    await vi.advanceTimersByTimeAsync(2000);
    await expect(p).resolves.toEqual({ result: { status: 'failed' }, timedOut: false });
  });
});
