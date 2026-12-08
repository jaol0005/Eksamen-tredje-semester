// Retur fra Nets for frokost: verify → betalingsskærm ved bekræftet betaling (FR-006–FR-008, FR-012).
import React, { useCallback } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../../src/api/client';
import type { Purchase } from '../../../src/api/types';
import { PaymentReturn } from '../../../src/components/PaymentReturn';
import { Button, Notice, Screen } from '../../../src/ui';

export default function LunchReturn() {
  const { purchaseId, cancelled } = useLocalSearchParams<{ purchaseId?: string; cancelled?: string }>();
  const verify = useCallback(() => api<Purchase>(`/lunch/purchases/${purchaseId}/verify`, { method: 'POST' }), [purchaseId]);
  const isPending = useCallback((p: Purchase) => p.status === 'pending', []);
  const isSuccess = useCallback((p: Purchase) => p.status === 'confirmed', []);
  const onSuccess = useCallback((p: Purchase) => router.replace(`/lunch/${p.purchaseId}`), []);

  if (!purchaseId) {
    return (
      <Screen>
        <Notice tone="error">Vi kunne ikke finde købet.</Notice>
        <Button title="Mine køb" onPress={() => router.replace('/purchases')} />
      </Screen>
    );
  }
  return (
    <PaymentReturn
      verify={verify}
      isPending={isPending}
      isSuccess={isSuccess}
      onSuccess={onSuccess}
      onRetry={() => router.replace('/lunch')}
      onList={() => router.replace('/purchases')}
      listLabel="Mine køb"
      cancelled={cancelled === '1'}
    />
  );
}
