// Takeaway, trin 3: oversigt, betalingsmetode og "Betal" → Nets' betalingsside (FR-007, FR-009, FR-010).
import React, { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { api, errorMessage } from '../../../src/api/client';
import type { Order } from '../../../src/api/types';
import { cartCount, cartLines, cartTotalOre } from '../../../src/lib/cart';
import { formatDanishDate, formatDanishTime, formatKr } from '../../../src/lib/format';
import { METHOD_OPTIONS } from '../../../src/lib/labels';
import { useTakeawayDraft } from '../../../src/lib/takeawayDraft';
import { Button, Card, Choice, H2, Notice, P, Row, Screen, Step, Title } from '../../../src/ui';

export default function TakeawayPay() {
  const { draft, update } = useTakeawayDraft();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (!draft.outletId || cartCount(draft.cart) === 0) return <Redirect href="/takeaway" />;
  if (!draft.pickupAt || !draft.date) return <Redirect href="/takeaway/time" />;

  const pay = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const created = await api<{ order: Order; checkoutUrl: string }>('/takeaway/orders', {
        method: 'POST',
        body: { outletId: draft.outletId, pickupAt: draft.pickupAt, paymentMethod: draft.method, lines: cartLines(draft.cart) },
      });
      window.location.assign(created.checkoutUrl);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const total = cartTotalOre(draft.cart, draft.menu);
  return (
    <Screen>
      <Step current={3} total={3} label="Betal" />
      <Title>Din bestilling</Title>
      <Card>
        <H2>{draft.outletLabel}</H2>
        <P>
          Afhentning {formatDanishDate(draft.date)} kl. {formatDanishTime(draft.pickupAt)}
        </P>
        {cartLines(draft.cart).map((l) => {
          const item = draft.menu.find((m) => m.productId === l.productId);
          return (
            <Row key={l.productId} style={{ justifyContent: 'space-between' }}>
              <P>
                {l.quantity} × {item?.name}
              </P>
              <P>{formatKr((item?.priceOre ?? 0) * l.quantity)}</P>
            </Row>
          );
        })}
        <Row style={{ justifyContent: 'space-between' }}>
          <P style={{ fontWeight: '800', fontSize: 20 }}>I alt</P>
          <P style={{ fontWeight: '800', fontSize: 20 }}>{formatKr(total)}</P>
        </Row>
        <P muted>Prisen beregnes endeligt af systemet ud fra din gæstetype.</P>
      </Card>
      <Card>
        <Choice label="Betalingsmetode" options={METHOD_OPTIONS} value={draft.method} onChange={(method) => update({ method })} />
        <Notice tone="warning">Testbetaling: Der trækkes ingen rigtige penge. Brug et testkort fra Nets.</Notice>
        <Notice tone="error">{error}</Notice>
        <Button title={`Betal ${formatKr(total)}`} onPress={pay} loading={busy} big />
        <Button title="Tilbage" variant="ghost" onPress={() => router.back()} />
      </Card>
    </Screen>
  );
}
