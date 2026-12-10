// Takeaways retur-side (FR-011, FR-012, FR-015): kalder verify én gang og poller status hvert 2.
// sekund i op til 30 sekunder. Ved paid åbnes ordrebekræftelsen; ved failed vises beskeden.
// Den simulerede skærm fra fase 1 kommer hertil via returnUrl.
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  cancelTakeawayOrder,
  getTakeawayOrder,
  verifyTakeawayOrder,
} from '../../../src/api/takeaway';
import type { TakeawayOrder } from '../../../src/api/takeaway';
import { ErrorMessage } from '../../../src/components/ErrorMessage';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { Button, Screen, colors } from '../../../src/components/ui';

const POLL_MS = 2_000;
const MAX_WAIT_MS = 30_000;

export default function TakeawayReturn() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<TakeawayOrder | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [round, setRound] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    const started = Date.now();
    async function poll() {
      try {
        const o = await getTakeawayOrder(orderId);
        if (!active) return;
        setOrder(o);
        if (o.status !== 'awaiting_payment') return;
        if (Date.now() - started >= MAX_WAIT_MS) {
          setTimedOut(true);
          return;
        }
      } catch (err) {
        if (active) setError(err);
      }
      if (active) timer.current = setTimeout(poll, POLL_MS);
    }
    verifyTakeawayOrder(orderId)
      .then((o) => {
        if (!active) return;
        setOrder(o);
        if (o.status === 'awaiting_payment') timer.current = setTimeout(poll, POLL_MS);
      })
      .catch((err) => {
        if (!active) return;
        setError(err);
        timer.current = setTimeout(poll, POLL_MS);
      });
    return () => {
      active = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [orderId, round]);

  // Betalt → ordrebekræftelsen.
  const paid = order?.canShowConfirmation;
  useEffect(() => {
    if (paid) router.replace(`/takeaway/orders/${orderId}` as Href);
  }, [paid, orderId, router]);

  return (
    <Screen title="Betaling">
      {!order && !error ? (
        <View style={styles.waiting}>
          <ActivityIndicator size="large" />
          <Text style={styles.text}>Betalingen afventer bekræftelse …</Text>
        </View>
      ) : null}
      <ErrorMessage error={error} />
      {order?.status === 'awaiting_payment' ? (
        <>
          <StatusBanner
            status="pending"
            label="Betalingen afventer bekræftelse"
            message={
              timedOut
                ? 'Vi har ikke fået svar endnu. Tjek igen, eller annullér betalingen.'
                : order.message
            }
          />
          {timedOut ? (
            <>
              <Button
                title="Tjek igen"
                onPress={() => {
                  setTimedOut(false);
                  setRound((r) => r + 1);
                }}
              />
              <Button
                title="Annullér betalingen"
                variant="secondary"
                onPress={async () =>
                  setOrder(await cancelTakeawayOrder(orderId).catch(() => order))
                }
              />
            </>
          ) : (
            <ActivityIndicator style={{ marginVertical: 12 }} />
          )}
        </>
      ) : null}
      {order?.status === 'failed' ? (
        <>
          <StatusBanner status="declined" label={order.statusLabel} message={order.message} />
          <Button title="Prøv igen" onPress={() => router.replace('/takeaway')} />
        </>
      ) : null}
      <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  waiting: { alignItems: 'center', marginVertical: 24, gap: 12 },
  text: { fontSize: 18, color: colors.text },
});
