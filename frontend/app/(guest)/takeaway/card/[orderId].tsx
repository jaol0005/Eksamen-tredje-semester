// Takeaway skærm 4, kort (FR-002, 001 FR-017a): samme kortside som frokost.
import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { cancelTakeawayOrder, getTakeawayCheckout } from '../../../../src/api/takeaway';
import { CardCheckoutView } from '../../../../src/components/CardCheckoutView';

export default function TakeawayCard() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const load = useCallback(() => getTakeawayCheckout(orderId), [orderId]);
  const cancel = useCallback(() => cancelTakeawayOrder(orderId), [orderId]);
  return (
    <CardCheckoutView
      loadCheckout={load}
      cancelPayment={cancel}
      returnPath={`/takeaway/return?orderId=${orderId}`}
    />
  );
}
