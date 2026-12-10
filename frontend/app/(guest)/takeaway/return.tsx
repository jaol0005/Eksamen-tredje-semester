// Takeaways retur-side (FR-011, FR-012, FR-015): kalder verify én gang og poller status hvert 2.
// sekund i op til 30 sekunder. Ved paid åbnes ordrebekræftelsen; ved failed vises beskeden.
// Den simulerede skærm fra fase 1 kommer hertil via returnUrl.
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  cancelTakeawayOrder,
  getTakeawayOrder,
  verifyTakeawayOrder,
} from '../../../src/api/takeaway';
import type { TakeawayOrder } from '../../../src/api/takeaway';
import { ErrorMessage } from '../../../src/components/ErrorMessage';
import { PaymentStatusScreen } from '../../../src/components/PaymentStatusScreen';
import { Button } from '../../../src/components/ui';
import { formatKr } from '../../../src/lib/format';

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

  const details = order
    ? `Takeaway · ${order.hub} ${order.salesPoint} · ${formatKr(order.amountOre)}`
    : null;

  // Afvist, annulleret eller udløbet: rød med 😠 (feedback 2026-12-10).
  if (order?.status === 'failed') {
    return (
      <PaymentStatusScreen
        mood={order.paymentStatus === 'expired' ? 'expired' : 'declined'}
        title={order.statusLabel}
        details={details}
        message={order.message}
      >
        <Button title="Prøv igen" onPress={() => router.replace('/takeaway')} />
        <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
      </PaymentStatusScreen>
    );
  }

  // Afventer eller ikke registreret: gul med 😐. Betalt: ordrebekræftelsen åbnes automatisk.
  return (
    <PaymentStatusScreen
      mood="pending"
      title={timedOut ? 'Betalingen er ikke registreret endnu' : 'Betalingen afventer bekræftelse'}
      details={details}
      busy={!timedOut && !error}
      message={
        timedOut
          ? 'Vi har ikke fået svar endnu. Tjek igen, eller annullér betalingen.'
          : 'Vent et øjeblik – vi tjekker betalingen.'
      }
    >
      <ErrorMessage error={error} />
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
            onPress={async () => setOrder(await cancelTakeawayOrder(orderId).catch(() => order))}
          />
        </>
      ) : null}
      <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
    </PaymentStatusScreen>
  );
}
