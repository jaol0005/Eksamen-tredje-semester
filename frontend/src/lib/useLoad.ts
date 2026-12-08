// Henter data og giver en reload-funktion; bruges på administrationssiderne.
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api/client';

export function useLoad<T>(path: string) {
  const [state, setState] = useState<{ path?: string; data?: T; error?: string }>({});
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    api<T>(path)
      .then((data) => active && setState({ path, data }))
      .catch((e) => active && setState((s) => ({ ...s, path, error: errorMessage(e) })));
    return () => {
      active = false;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // Data fra en tidligere adresse (fx et andet filter) vises ikke.
  const current = state.path === path;
  return { data: current ? state.data : undefined, error: current ? state.error : undefined, reload };
}

/** Kører en handling og giver en dansk besked tilbage ved succes eller fejl. */
export function useAction() {
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string }>();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setMsg(undefined);
    try {
      await fn();
      setMsg({ tone: 'success', text: success });
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: errorMessage(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { msg, busy, run };
}
