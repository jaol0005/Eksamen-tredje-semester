// Betalingsskærmen for en betalt frokost. Vises kun, når receipt svarer 200 (FR-006, FR-008, FR-013).
import React, { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ApiError, api, errorMessage } from '../../../src/api/client';
import type { Receipt } from '../../../src/api/types';
import { PaymentScreen } from '../../../src/components/PaymentScreen';
import { Button, Loading, Notice, Screen, Title } from '../../../src/ui';

export default function LunchReceipt() {
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [error, setError] = useState<{ status: number; message: string }>();

  useEffect(() => {
    api<Receipt>(`/lunch/purchases/${purchaseId}/receipt`)
      .then(setReceipt)
      .catch((e) => setError({ status: e instanceof ApiError ? e.status : 0, message: errorMessage(e) }));
  }, [purchaseId]);

  if (receipt) return <PaymentScreen receipt={receipt} onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
  if (!error) return <Loading />;
  return (
    <Screen>
      <Title>Betalingsskærm</Title>
      <Notice tone={error.status === 410 ? 'warning' : 'error'}>{error.message}</Notice>
      <Button title="Mine køb" onPress={() => router.replace('/purchases')} />
    </Screen>
  );
}
