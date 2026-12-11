// Køb frokost, trin 2–3: betalingsmetode og "Betal" → Nets' betalingsside (FR-005–FR-007, FR-031).
// Beløbet her er kun visning; serveren beregner prisen for medarbejderen og gæsterne igen.
import React, { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { api, errorMessage, qs } from '../../../src/api/client';
import type { LunchMenu, PaymentMethod, PurchaseStarted } from '../../../src/api/types';
import { formatKr } from '../../../src/lib/format';
import { METHOD_OPTIONS } from '../../../src/lib/labels';
import { Button, Card, Choice, H2, Loading, Notice, P, Row, Screen, Step, Title } from '../../../src/ui';

export default function LunchPay() {
  const { outletId, productId, guests } = useLocalSearchParams<{ outletId: string; productId: string; guests?: string }>();
  const [menu, setMenu] = useState<LunchMenu>();
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!outletId) return;
    api<LunchMenu>(`/lunch/menu${qs({ outletId })}`)
      .then(setMenu)
      .catch((e) => setError(errorMessage(e)));
  }, [outletId]);

  const item = menu?.items.find((i) => i.id === productId);
  const guestCount = Math.min(Math.max(Number.parseInt(guests ?? '0', 10) || 0, 0), menu?.maxGuests ?? 5);
  const guestTotal = guestCount * (item?.guestPriceOre ?? 0);
  const total = item ? item.priceOre + guestTotal : 0;

  const pay = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const started = await api<PurchaseStarted>('/lunch/purchases', { method: 'POST', body: { outletId, productId, method, guestCount } });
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
          <Row style={{ justifyContent: 'space-between' }}>
            <P>Din frokost</P>
            <P>{formatKr(item.priceOre)}</P>
          </Row>
          {guestCount > 0 && item.guestPriceOre ? (
            <Row style={{ justifyContent: 'space-between' }}>
              <P>
                {guestCount} {guestCount === 1 ? 'gæst' : 'gæster'} × {formatKr(item.guestPriceOre)}
              </P>
              <P>{formatKr(guestTotal)}</P>
            </Row>
          ) : null}
          <P style={{ fontSize: 28, fontWeight: '800' }}>I alt {formatKr(total)}</P>
        </Card>
      ) : null}
      <Card>
        <Choice label="Betalingsmetode" options={METHOD_OPTIONS} value={method} onChange={setMethod} />
        <Notice tone="warning">Testbetaling: Der trækkes ingen rigtige penge. Brug et testkort fra Nets.</Notice>
        <Notice tone="error">{error}</Notice>
        <Button title={item ? `Betal ${formatKr(total)}` : 'Betal'} onPress={pay} loading={busy} disabled={!item} big />
        <Button title="Tilbage" variant="ghost" onPress={() => router.back()} />
      </Card>
    </Screen>
  );
}
