// Takeaway-bestillingen under opbygning (trin 1–3). Gemmes i sessionStorage, så den overlever
// genindlæsning og turen til Nets' betalingsside.
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Cart, MenuItem } from './cart';
import type { PaymentMethod } from '../api/types';

export type Draft = {
  outletId?: string;
  outletLabel?: string;
  cart: Cart;
  menu: MenuItem[];
  date?: string;
  pickupAt?: string;
  method: PaymentMethod;
};

const KEY = 'madkastellet.takeawayDraft';
const EMPTY: Draft = { cart: {}, menu: [], method: 'card' };

function load(): Draft {
  try {
    const raw = typeof window !== 'undefined' ? window.sessionStorage?.getItem(KEY) : null;
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

type Ctx = { draft: Draft; update: (patch: Partial<Draft>) => void; reset: () => void };
const DraftContext = createContext<Ctx | null>(null);

export function TakeawayDraftProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState<Draft>(load);
  useEffect(() => {
    try {
      window.sessionStorage?.setItem(KEY, JSON.stringify(draft));
    } catch {
      // Ingen sessionStorage (fx privat tilstand); kladden lever så kun i hukommelsen.
    }
  }, [draft]);
  const value = useMemo<Ctx>(
    () => ({
      draft,
      update: (patch) => setDraft((d) => ({ ...d, ...patch })),
      reset: () => setDraft(EMPTY),
    }),
    [draft],
  );
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useTakeawayDraft(): Ctx {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error('useTakeawayDraft skal bruges inden for TakeawayDraftProvider');
  return ctx;
}
