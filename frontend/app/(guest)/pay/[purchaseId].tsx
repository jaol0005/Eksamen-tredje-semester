// Trin 3, kort (FR-017a, US1 scenarie 10). Siden er fælles med takeaway (CardCheckoutView).
import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { cancelPurchase, getCheckout } from '../../../src/api/lunch';
import { CardCheckoutView } from '../../../src/components/CardCheckoutView';

export default function PayWithCard() {
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>();
  const load = useCallback(() => getCheckout(purchaseId), [purchaseId]);
  const cancel = useCallback(() => cancelPurchase(purchaseId), [purchaseId]);
  return (
    <CardCheckoutView
      loadCheckout={load}
      cancelPayment={cancel}
      returnPath={`/lunch/return?purchaseId=${purchaseId}`}
    />
  );
}
