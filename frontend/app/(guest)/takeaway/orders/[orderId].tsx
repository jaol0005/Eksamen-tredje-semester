// Én bestilling: ordrebekræftelsen, når betalingen er bekræftet, ellers status og næste skridt
// (FR-016–FR-018). Status hentes igen, når appen kommer i forgrunden.
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState } from 'react-native';
import { getTakeawayOrder } from '../../../../src/api/takeaway';
import type { TakeawayOrder } from '../../../../src/api/takeaway';
import { ErrorMessage } from '../../../../src/components/ErrorMessage';
import { StatusBanner } from '../../../../src/components/StatusBanner';
import { OrderConfirmation } from '../../../../src/components/takeaway/OrderConfirmation';
import { Button, Screen } from '../../../../src/components/ui';

export default function TakeawayOrderScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<TakeawayOrder | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => {
    getTakeawayOrder(orderId).then(setOrder).catch(setError);
  }, [orderId]);
  useFocusEffect(load);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') load();
    });
    return () => sub.remove();
  }, [load]);

  return (
    <Screen title="Takeaway">
      <ErrorMessage error={error} />
      {!order && !error ? <ActivityIndicator /> : null}
      {order?.canShowConfirmation ? <OrderConfirmation order={order} /> : null}
      {order && !order.canShowConfirmation ? (
        <StatusBanner
          status={order.status === 'failed' ? 'declined' : 'pending'}
          label={order.statusLabel}
          message={order.message}
        />
      ) : null}
      {order?.status === 'awaiting_payment' ? (
        <Button
          title="Tjek betalingen"
          onPress={() => router.replace(`/takeaway/return?orderId=${orderId}`)}
        />
      ) : null}
      {order?.status === 'failed' ? (
        <Button title="Bestil igen" onPress={() => router.replace('/takeaway')} />
      ) : null}
      <Button
        title="Mine bestillinger"
        variant="secondary"
        onPress={() => router.replace('/takeaway/orders')}
      />
      <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
    </Screen>
  );
}
