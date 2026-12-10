// Takeaway skærm 3 (FR-008, FR-010, FR-015, FR-033): overblik over retter, afhentning og pris,
// valg af metode og "Betal". Prisen beregnes altid igen på serveren.
import { useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../src/api/client';
import {
  cancelTakeawayOrder,
  createTakeawayOrder,
  getCart,
  getTakeawayCheckout,
  setCart,
} from '../../../src/api/takeaway';
import type { Checkout, PaymentMethod } from '../../../src/api/takeaway';
import { ErrorMessage } from '../../../src/components/ErrorMessage';
import { TestEnvironmentBanner } from '../../../src/components/TestEnvironmentBanner';
import { Button, Screen, colors } from '../../../src/components/ui';
import { formatKr, newUuid } from '../../../src/lib/format';

function goToCheckout(router: ReturnType<typeof useRouter>, checkout: Checkout) {
  if (checkout.type === 'simulated' && checkout.simulatedPaymentId) {
    router.replace(`/simulated/${checkout.simulatedPaymentId}` as Href);
  } else if (checkout.type === 'nets_hosted' && checkout.hostedPaymentPageUrl) {
    window.location.href = checkout.hostedPaymentPageUrl;
  } else {
    router.replace(`/takeaway/card/${checkout.purchaseId}` as Href);
  }
}

export default function TakeawayPay() {
  const router = useRouter();
  const cart = getCart();
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  // Samme nøgle ved et nyt forsøg efter en netværksfejl, så der ikke oprettes to betalinger.
  const key = useRef(newUuid());

  if (!cart || cart.lines.length === 0) {
    return (
      <Screen title="Betaling">
        <Text style={styles.text}>Kurven er tom.</Text>
        <Button title="Til menuen" onPress={() => router.replace('/takeaway')} />
      </Screen>
    );
  }
  const amount = cart.lines.reduce((s, l) => s + l.quantity * l.priceOre, 0);

  async function pay() {
    if (!cart) return;
    setBusy(true);
    setError(null);
    try {
      const started = await createTakeawayOrder(
        {
          salesPointId: cart.salesPointId,
          pickupAt: cart.pickupAt,
          method,
          lines: cart.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        },
        key.current,
      );
      setCart(null);
      goToCheckout(router, started.checkout);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ITEM_UNAVAILABLE') {
        const ids = (err.details ?? [])
          .map((d) => d.field)
          .filter(Boolean)
          .join(',');
        router.replace(`/takeaway?unavailable=${ids}` as Href);
        return;
      }
      if (err instanceof ApiError && err.code === 'PAYMENT_PENDING' && err.pendingOrderId) {
        setPendingOrderId(err.pendingOrderId);
      }
      // Ved netværksfejl beholdes nøglen; ellers laves en ny til næste forsøg.
      if (!(err instanceof ApiError && err.status === 0)) key.current = newUuid();
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <TestEnvironmentBanner
        banners={[
          'TESTMILJØ – ingen rigtige penge',
          cart.methods.find((m) => m.method === method)?.channel === 'simulated'
            ? 'Simuleret'
            : 'Nets testmiljø',
        ]}
      />
      <Screen title="Betaling">
        <View style={styles.box}>
          <Text style={styles.label}>Afhentning</Text>
          <Text style={styles.value}>{cart.pickupLabel}</Text>
          <View style={styles.lines}>
            {cart.lines.map((l) => (
              <View key={l.productId} style={styles.line}>
                <Text style={styles.lineText}>
                  {l.quantity} × {l.name}
                </Text>
                <Text style={styles.lineText}>{formatKr(l.quantity * l.priceOre)}</Text>
              </View>
            ))}
          </View>
          <View style={styles.line}>
            <Text style={styles.total}>I alt</Text>
            <Text style={styles.total}>{formatKr(amount)}</Text>
          </View>
        </View>

        <Text style={styles.label}>Betalingsmetode</Text>
        <View accessibilityRole="radiogroup" style={{ gap: 8, marginBottom: 12 }}>
          {cart.methods.map((m) => (
            <Pressable
              key={m.method}
              accessibilityRole="radio"
              accessibilityState={{ checked: m.method === method }}
              onPress={() => setMethod(m.method)}
              style={[styles.method, m.method === method && styles.methodOn]}
            >
              <Text style={[styles.methodText, m.method === method && styles.methodTextOn]}>
                {m.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <ErrorMessage error={error} />
        {error instanceof ApiError && error.code === 'SLOT_UNAVAILABLE' ? (
          <Button
            title="Vælg et andet tidspunkt"
            variant="secondary"
            onPress={() => router.replace('/takeaway')}
          />
        ) : null}
        {pendingOrderId ? (
          <>
            <Button
              title="Fortsæt betalingen"
              onPress={async () => {
                try {
                  goToCheckout(router, await getTakeawayCheckout(pendingOrderId));
                } catch {
                  router.replace(`/takeaway/return?orderId=${pendingOrderId}` as Href);
                }
              }}
            />
            <Button
              title="Annullér"
              variant="secondary"
              onPress={async () => {
                await cancelTakeawayOrder(pendingOrderId).catch(() => {});
                setPendingOrderId(null);
                setError(null);
              }}
            />
          </>
        ) : (
          <Button title={`Betal ${formatKr(amount)}`} onPress={pay} busy={busy} />
        )}
        <Button
          title="Tilbage til menuen"
          variant="secondary"
          onPress={() => router.replace('/takeaway')}
        />
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 17, color: colors.text, marginBottom: 12 },
  box: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  label: { fontSize: 14, color: colors.muted, marginBottom: 4 },
  value: { fontSize: 18, fontWeight: '700', color: colors.text },
  lines: { marginVertical: 10 },
  line: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 2 },
  lineText: { fontSize: 16, color: colors.text },
  total: { fontSize: 18, fontWeight: '800', color: colors.text },
  method: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 14,
  },
  methodOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  methodText: { fontSize: 17, fontWeight: '600', color: colors.text },
  methodTextOn: { color: colors.white },
});
