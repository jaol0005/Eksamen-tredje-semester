// Ordrebekræftelse: "Testbetaling", T-nummer, retter, beløb, sted, tid og dagens visuelle udtryk (FR-013–FR-015, C3).
// Status opdateres løbende, så gæsten kan se "Klar til afhentning".
import React, { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { api, errorMessage } from '../../../src/api/client';
import type { Order } from '../../../src/api/types';
import { DailyThemeBadge } from '../../../src/components/DailyThemePattern';
import { OrderSummary } from '../../../src/components/OrderSummary';
import { startPolling } from '../../../src/lib/poller';
import { Button, Card, Loading, Notice, P, Screen, Title } from '../../../src/ui';

export default function OrderConfirmation() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState<string>();

  useEffect(
    () =>
      startPolling(
        () => api<Order>(`/takeaway/orders/${orderId}`),
        setOrder,
        15_000,
        (e) => setError(errorMessage(e)),
      ),
    [orderId],
  );

  if (!order && !error) return <Loading />;
  return (
    <Screen>
      <Title sub={order?.status === 'paid' ? 'Tak for din bestilling. Vis bestillingsnummeret, når du henter maden.' : undefined}>
        {order ? `Bestilling ${order.orderNumber}` : 'Bestilling'}
      </Title>
      <Notice tone="error">{error}</Notice>
      {order?.theme ? <DailyThemeBadge theme={order.theme} /> : null}
      {order ? (
        <Card>
          <OrderSummary order={order} />
          {order.status === 'ready' ? <Notice tone="success">Din mad er klar. Hent den i kantinen.</Notice> : null}
        </Card>
      ) : null}
      {order?.theme ? <P muted>Mønsteret skifter hver dag, så personalet kan se, at bekræftelsen er fra i dag.</P> : null}
      {order && !order.theme && (order.status === 'paid' || order.status === 'ready') ? (
        <P muted>Dagens mønster vises her på afhentningsdagen.</P>
      ) : null}
      <Button title="Mine bestillinger" variant="secondary" onPress={() => router.replace('/takeaway/mine')} />
    </Screen>
  );
}
