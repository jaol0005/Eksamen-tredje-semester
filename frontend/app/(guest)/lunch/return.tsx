// Retur-siden efter betalingssiden (FR-011, FR-012, FR-014, US1 scenarie 2, 3 og 5).
// Kalder verify én gang og poller derefter status hvert 2. sekund i op til 30 sekunder.
// Appen bekræfter aldrig selv noget: status kommer fra backenden efter verificering (C2).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { cancelPurchase, getPurchase, verifyPurchase } from '../../../src/api/lunch';
import type { Purchase } from '../../../src/api/lunch';
import { ErrorMessage } from '../../../src/components/ErrorMessage';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { TestEnvironmentBanner } from '../../../src/components/TestEnvironmentBanner';
import { Button, Screen, colors } from '../../../src/components/ui';
import { formatKr } from '../../../src/lib/format';
import { lastSalesPoint } from '../../../src/lib/last-sales-point';

const POLL_MS = 2_000;
const MAX_WAIT_MS = 30_000;

export default function LunchReturn() {
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>();
  const router = useRouter();
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Én verificering og derefter polling, så længe betalingen afventer (højst 30 s pr. runde).
  useEffect(() => {
    let active = true;
    const started = Date.now();

    async function poll() {
      try {
        const p = await getPurchase(purchaseId);
        if (!active) return;
        setPurchase(p);
        if (p.status !== 'pending') return;
        if (Date.now() - started >= MAX_WAIT_MS) {
          setTimedOut(true);
          return;
        }
      } catch (err) {
        if (active) setError(err);
      }
      if (active) timer.current = setTimeout(poll, POLL_MS);
    }

    verifyPurchase(purchaseId)
      .then((p) => {
        if (!active) return;
        setPurchase(p);
        if (p.status === 'pending') timer.current = setTimeout(poll, POLL_MS);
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
  }, [purchaseId, round]);

  const checkAgain = useCallback(() => {
    setTimedOut(false);
    setError(null);
    setRound((r) => r + 1);
  }, []);

  async function cancel() {
    setBusy(true);
    try {
      setPurchase(await cancelPurchase(purchaseId));
      setTimedOut(false);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const retryPath = () => {
    const sp = lastSalesPoint();
    return sp ? `/lunch/${sp}` : '/';
  };

  const status = purchase?.status;

  // Bekræftet af backenden → betalingsskærmen åbnes automatisk (FR-018). replace, så "tilbage"
  // ikke fører til retur-siden igen.
  const openReceipt = status === 'confirmed' && purchase?.canShowReceipt;
  useEffect(() => {
    if (openReceipt) router.replace(`/receipt/${purchaseId}`);
  }, [openReceipt, purchaseId, router]);

  return (
    <View style={{ flex: 1 }}>
      <TestEnvironmentBanner
        banners={
          purchase
            ? [
                'TESTMILJØ – ingen rigtige penge',
                purchase.channel === 'simulated' ? 'Simuleret' : 'Nets testmiljø',
              ]
            : null
        }
      />
      <Screen title="Betaling">
        {!purchase && !error ? (
          <View style={styles.waiting}>
            <ActivityIndicator size="large" />
            <Text style={styles.waitingText}>Betalingen afventer bekræftelse …</Text>
          </View>
        ) : null}
        <ErrorMessage error={error} />

        {purchase ? (
          <Text style={styles.summary}>
            {purchase.productName} – {purchase.salesPoint} · {formatKr(purchase.amountOre)}
          </Text>
        ) : null}

        {status === 'pending' ? (
          <>
            <StatusBanner
              status="pending"
              label={purchase?.statusLabel}
              message={
                timedOut
                  ? 'Vi har ikke fået svar fra betalingen endnu. Tjek igen, eller annullér betalingen.'
                  : 'Betalingen afventer bekræftelse. Vent et øjeblik.'
              }
            />
            {!timedOut ? <ActivityIndicator style={{ marginVertical: 12 }} /> : null}
            {timedOut ? (
              <>
                <Button title="Tjek igen" onPress={checkAgain} disabled={busy} />
                <Button
                  title="Annullér betalingen"
                  variant="secondary"
                  onPress={cancel}
                  busy={busy}
                />
              </>
            ) : null}
          </>
        ) : null}

        {status === 'confirmed' && purchase ? (
          // Vises kort, mens appen skifter til betalingsskærmen (og hvis skiftet ikke sker).
          <View style={styles.paid}>
            <Text style={styles.paidTitle}>Betalt – Testbetaling</Text>
            <Text style={styles.paidText}>
              {purchase.hub} · {purchase.salesPoint}
            </Text>
            {purchase.channel === 'simulated' ? (
              <Text style={styles.paidText}>Simuleret</Text>
            ) : null}
            {purchase.canShowReceipt ? (
              <View style={{ marginTop: 12, alignSelf: 'stretch' }}>
                <Button
                  title="Vis betalingsskærm"
                  variant="secondary"
                  onPress={() => router.replace(`/receipt/${purchase.purchaseId}`)}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {status === 'declined' || status === 'cancelled' || status === 'expired' ? (
          <>
            <StatusBanner
              status={status}
              label={purchase?.statusLabel}
              message={purchase?.message}
            />
            <Button title="Prøv igen" onPress={() => router.replace(retryPath())} />
            <Button
              title="Vælg en anden metode"
              variant="secondary"
              onPress={() => router.replace(retryPath())}
            />
          </>
        ) : null}

        <View style={{ marginTop: 16 }}>
          <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
        </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  waiting: { alignItems: 'center', marginVertical: 24 },
  waitingText: { fontSize: 18, color: colors.text, marginTop: 12 },
  summary: { fontSize: 17, color: colors.text, marginBottom: 8 },
  paid: {
    backgroundColor: '#1E7B3C',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginVertical: 12,
  },
  paidTitle: { fontSize: 28, fontWeight: '800', color: '#FFFFFF' },
  paidText: { fontSize: 18, color: '#FFFFFF', marginTop: 6 },
});
