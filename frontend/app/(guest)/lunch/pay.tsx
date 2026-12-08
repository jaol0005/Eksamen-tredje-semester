// Køb frokost, trin 2–3: betalingsmetode og "Betal" → Nets' betalingsside (FR-005–FR-007, FR-031).
import React, { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { api, errorMessage, qs } from '../../../src/api/client';
import type { Outlet, PaymentMethod, ProductWithPrice, PurchaseStarted } from '../../../src/api/types';
import { formatKr } from '../../../src/lib/format';
import { METHOD_OPTIONS } from '../../../src/lib/labels';
import { Button, Card, Choice, H2, Loading, Notice, P, Screen, Step, Title } from '../../../src/ui';

type Menu = { outlet: Outlet; items: ProductWithPrice[] };

export default function LunchPay() {
  const { outletId, productId } = useLocalSearchParams<{ outletId: string; productId: string }>();
  const [menu, setMenu] = useState<Menu>();
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!outletId) return;
    api<Menu>(`/lunch/menu${qs({ outletId })}`)
      .then(setMenu)
      .catch((e) => setError(errorMessage(e)));
  }, [outletId]);

  const item = menu?.items.find((i) => i.id === productId);

  const pay = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const started = await api<PurchaseStarted>('/lunch/purchases', { method: 'POST', body: { outletId, productId, method } });
      // Videre til Nets' betalingsside (eller testgatewayens side ved offline demo).
      window.location.assign(started.checkoutUrl);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  if (!outletId || !productId) {
    return (
      <Screen>
        <Notice tone="error">Vælg først salgssted og frokost.</Notice>
        <Button title="Tilbage" onPress={() => router.replace('/lunch')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Step current={2} total={3} label="Betal" />
      <Title>Betaling</Title>
      {!menu && !error ? <Loading /> : null}
      {item && menu ? (
        <Card>
          <H2>{item.name}</H2>
          <P muted>
            {menu.outlet.hubCode} · {menu.outlet.name}
          </P>
          <P style={{ fontSize: 28, fontWeight: '800' }}>{formatKr(item.priceOre)}</P>
        </Card>
      ) : null}
      <Card>
        <Choice label="Betalingsmetode" options={METHOD_OPTIONS} value={method} onChange={setMethod} />
        <Notice tone="warning">Testbetaling: Der trækkes ingen rigtige penge. Brug et testkort fra Nets.</Notice>
        <Notice tone="error">{error}</Notice>
        <Button title={item ? `Betal ${formatKr(item.priceOre)}` : 'Betal'} onPress={pay} loading={busy} disabled={!item} big />
        <Button title="Tilbage" variant="ghost" onPress={() => router.back()} />
      </Card>
    </Screen>
  );
}
