// Retur fra Nets for takeaway: verify → ordrebekræftelse ved betalt bestilling (FR-009–FR-012).
import React, { useCallback } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../../src/api/client';
import type { Order } from '../../../src/api/types';
import { PaymentReturn } from '../../../src/components/PaymentReturn';
import { useTakeawayDraft } from '../../../src/lib/takeawayDraft';
import { Button, Notice, Screen } from '../../../src/ui';

export default function TakeawayReturn() {
  const { orderId, cancelled } = useLocalSearchParams<{ orderId?: string; cancelled?: string }>();
  const { reset } = useTakeawayDraft();
  const verify = useCallback(() => api<Order>(`/takeaway/orders/${orderId}/verify`, { method: 'POST' }), [orderId]);
  const isPending = useCallback((o: Order) => o.status === 'pending_payment', []);
  const isSuccess = useCallback((o: Order) => o.status !== 'failed' && o.status !== 'pending_payment', []);
  const onSuccess = useCallback(
    (o: Order) => {
      reset();
      router.replace(`/takeaway/${o.id}`);
    },
    [reset],
  );

  if (!orderId) {
    return (
      <Screen>
        <Notice tone="error">Vi kunne ikke finde bestillingen.</Notice>
        <Button title="Mine bestillinger" onPress={() => router.replace('/takeaway/mine')} />
      </Screen>
    );
  }
  return (
    <PaymentReturn
      verify={verify}
      isPending={isPending}
      isSuccess={isSuccess}
      onSuccess={onSuccess}
      onRetry={() => router.replace('/takeaway/pay')}
      onList={() => router.replace('/takeaway/mine')}
      listLabel="Mine bestillinger"
      cancelled={cancelled === '1'}
    />
  );
}
