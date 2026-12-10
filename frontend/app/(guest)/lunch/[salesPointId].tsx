// Trin 2 (FR-010): pris og betalingsmetode, og "Betal". Prisen kommer fra serveren (FR-007).
// Idempotency-Key laves ved "Betal" og genbruges ved et nyt forsøg efter en netværksfejl (FR-014).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../src/api/client';
import {
  cancelPurchase,
  checkoutRoute,
  getCheckout,
  getMenu,
  startPurchase,
} from '../../../src/api/lunch';
import type { Menu, PaymentMethod } from '../../../src/api/lunch';
import { ErrorMessage } from '../../../src/components/ErrorMessage';
import { Button, Screen, colors } from '../../../src/components/ui';
import { formatKr, newUuid } from '../../../src/lib/format';
import { rememberSalesPoint } from '../../../src/lib/last-sales-point';

export default function ChooseMethod() {
  // hubId: den HUB, gæsten har valgt på forsiden (standard-HUB'en, hvis den mangler).
  const { salesPointId, hubId } = useLocalSearchParams<{ salesPointId: string; hubId?: string }>();
  const router = useRouter();
  const [menu, setMenu] = useState<Menu | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const keyRef = useRef<string | null>(null);

  useEffect(() => {
    getMenu(hubId).then(setMenu).catch(setError);
  }, [hubId]);

  const entry = menu?.salesPoints.find((s) => s.salesPoint.id === salesPointId);
  const item = entry?.items[0];

  async function pay() {
    if (!entry || !item) return;
    setBusy(true);
    setError(null);
    setPendingId(null);
    keyRef.current ??= newUuid();
    try {
      const started = await startPurchase(
        { salesPointId: entry.salesPoint.id, productId: item.id, method },
        keyRef.current,
      );
      keyRef.current = null;
      rememberSalesPoint(entry.salesPoint.id);
      router.replace(checkoutRoute(started.checkout));
    } catch (err) {
      // Ved en netværksfejl genbruges nøglen, så et nyt tryk ikke giver to køb.
      if (!(err instanceof ApiError && err.code === 'NETWORK')) keyRef.current = null;
      if (err instanceof ApiError && err.code === 'PAYMENT_PENDING' && err.pendingPurchaseId) {
        setPendingId(err.pendingPurchaseId);
      }
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function continuePending() {
    if (!pendingId) return;
    setBusy(true);
    try {
      const checkout = await getCheckout(pendingId);
      router.replace(checkoutRoute(checkout));
    } catch (err) {
      setError(err);
      // Er betalingen afgjort i mellemtiden, kan gæsten se status på retur-siden.
      if (err instanceof ApiError && err.code === 'ALREADY_SETTLED') {
        router.replace(`/lunch/return?purchaseId=${pendingId}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function cancelPending() {
    if (!pendingId) return;
    setBusy(true);
    try {
      await cancelPurchase(pendingId);
      setPendingId(null);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (!menu && !error) {
    return (
      <Screen>
        <ActivityIndicator style={{ marginTop: 32 }} />
      </Screen>
    );
  }

  return (
    <Screen title={entry ? `Frokost – ${entry.salesPoint.name}` : 'Frokost'}>
      {!entry && menu ? (
        <Text style={styles.text}>
          Salgsstedet findes ikke i din standard-HUB. Gå tilbage, og vælg igen.
        </Text>
      ) : null}
      {item ? <Text style={styles.price}>{formatKr(item.priceOre)}</Text> : null}

      <Text style={styles.label}>Vælg betalingsmetode</Text>
      <View accessibilityRole="radiogroup" style={styles.methods}>
        {menu?.paymentMethods.map((m) => {
          const selected = m.method === method;
          return (
            <Pressable
              key={m.method}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setMethod(m.method)}
              style={[styles.method, selected && styles.methodSelected]}
            >
              <Text style={[styles.methodText, selected && styles.methodTextSelected]}>
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.note}>Testbetaling – der trækkes ingen rigtige penge.</Text>

      <ErrorMessage error={error} />
      {pendingId ? (
        <View>
          <Button title="Fortsæt betalingen" onPress={continuePending} busy={busy} />
          <Button title="Annullér" variant="secondary" onPress={cancelPending} disabled={busy} />
        </View>
      ) : (
        <Button
          title={item ? `Betal ${formatKr(item.priceOre)}` : 'Betal'}
          onPress={pay}
          busy={busy}
          disabled={!entry || !item}
        />
      )}
      <Button title="Tilbage" variant="secondary" onPress={() => router.back()} disabled={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  price: { fontSize: 32, fontWeight: '800', color: colors.text, marginBottom: 16 },
  text: { fontSize: 16, color: colors.text, marginBottom: 12 },
  label: { fontSize: 17, fontWeight: '600', color: colors.text, marginBottom: 8 },
  methods: { gap: 8 },
  method: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 16,
  },
  methodSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  methodText: { fontSize: 18, color: colors.text, fontWeight: '600' },
  methodTextSelected: { color: colors.white },
  note: { fontSize: 14, color: colors.muted, marginVertical: 12 },
});
