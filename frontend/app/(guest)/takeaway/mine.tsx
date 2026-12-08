// Mine takeaway-bestillinger: kommende og tidligere med status, inkl. "Ikke gennemført" (FR-015).
import React, { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { api, errorMessage } from '../../../src/api/client';
import type { Order } from '../../../src/api/types';
import { OrderSummary } from '../../../src/components/OrderSummary';
import { Button, Card, H2, Loading, Notice, P, Screen, Title } from '../../../src/ui';

const OPEN = ['pending_payment', 'paid', 'ready'];

export default function MyOrders() {
  const [orders, setOrders] = useState<Order[]>();
  const [error, setError] = useState<string>();

  useFocusEffect(
    useCallback(() => {
      api<Order[]>('/takeaway/orders/mine')
        .then(setOrders)
        .catch((e) => setError(errorMessage(e)));
    }, []),
  );

  const upcoming = orders?.filter((o) => OPEN.includes(o.status)).sort((a, b) => a.pickupAt.localeCompare(b.pickupAt)) ?? [];
  const earlier = orders?.filter((o) => !OPEN.includes(o.status)) ?? [];

  return (
    <Screen>
      <Title>Mine bestillinger</Title>
      <Notice tone="error">{error}</Notice>
      {!orders && !error ? <Loading /> : null}
      {orders?.length === 0 ? <P muted>Du har ingen takeaway-bestillinger endnu.</P> : null}
      {upcoming.length ? <H2>Kommende</H2> : null}
      {upcoming.map((o) => (
        <Card key={o.id}>
          <OrderSummary order={o} showLines={false} />
          <Button title="Se bestilling" variant="secondary" onPress={() => router.push(`/takeaway/${o.id}`)} />
          {o.status === 'pending_payment' && o.checkoutUrl ? (
            <Button title="Fortsæt betalingen" onPress={() => window.location.assign(o.checkoutUrl!)} />
          ) : null}
        </Card>
      ))}
      {earlier.length ? <H2>Tidligere</H2> : null}
      {earlier.map((o) => (
        <Card key={o.id}>
          <OrderSummary order={o} showLines={false} />
        </Card>
      ))}
      <Button title="Bestil takeaway" onPress={() => router.push('/takeaway')} />
    </Screen>
  );
}
