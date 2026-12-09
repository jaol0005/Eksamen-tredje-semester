// Trin 3, kort (FR-017a, US1 scenarie 10): testmiljø-banneret øverst. "Testkort fra Nets" står
// ved siden af Nets' kortformular på brede skærme og lige over den på mobil, så man ikke skal
// scrolle (ændret 2026-12-09). Data hentes også, når siden genindlæses.
// Reserve (nets_hosted): testkortene vises først, derefter "Gå til Nets' betalingsside".
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { ApiError } from '../../../src/api/client';
import { appPath, cancelPurchase, getCheckout } from '../../../src/api/lunch';
import type { Checkout } from '../../../src/api/lunch';
import { ErrorMessage } from '../../../src/components/ErrorMessage';
import { NetsEmbeddedCheckout } from '../../../src/components/NetsEmbeddedCheckout';
import { TestCardsPanel } from '../../../src/components/TestCardsPanel';
import { TestEnvironmentBanner } from '../../../src/components/TestEnvironmentBanner';
import { Button, colors } from '../../../src/components/ui';
import { formatKr } from '../../../src/lib/format';

export default function PayWithCard() {
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>();
  const router = useRouter();
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const returnPath = `/lunch/return?purchaseId=${purchaseId}`;
  const wide = useWindowDimensions().width >= 900;

  useEffect(() => {
    getCheckout(purchaseId)
      .then(setCheckout)
      .catch((err) => {
        // Er betalingen allerede afgjort, viser retur-siden status.
        if (err instanceof ApiError && err.code === 'ALREADY_SETTLED') {
          router.replace(`/lunch/return?purchaseId=${purchaseId}`);
        } else {
          setError(err);
        }
      });
  }, [purchaseId, router]);

  async function cancel() {
    setBusy(true);
    try {
      await cancelPurchase(purchaseId);
    } catch {
      // Retur-siden viser den aktuelle status uanset udfaldet.
    }
    router.replace(returnPath);
  }

  const goToReturn = () =>
    router.replace(checkout ? appPath(checkout.returnUrl ?? returnPath) : returnPath);

  return (
    <View style={styles.page}>
      <TestEnvironmentBanner banners={checkout?.banners} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.inner, wide && styles.innerWide]}>
          <Text accessibilityRole="header" style={styles.title}>
            Betal med kort
          </Text>
          {checkout ? <Text style={styles.amount}>{formatKr(checkout.amountOre)}</Text> : null}
          <ErrorMessage error={error} />
          {!checkout && !error ? <ActivityIndicator style={{ marginTop: 24 }} /> : null}

          {checkout?.type === 'nets_embedded' &&
          checkout.netsPaymentId &&
          checkout.netsCheckoutKey &&
          checkout.netsCheckoutScriptUrl ? (
            <View style={[styles.cardArea, wide && styles.cardAreaWide]}>
              <View style={wide ? styles.panelWide : styles.panelNarrow}>
                <TestCardsPanel />
              </View>
              <View style={wide ? styles.formWide : undefined}>
                <NetsEmbeddedCheckout
                  paymentId={checkout.netsPaymentId}
                  checkoutKey={checkout.netsCheckoutKey}
                  scriptUrl={checkout.netsCheckoutScriptUrl}
                  onCompleted={goToReturn}
                />
              </View>
            </View>
          ) : null}

          {checkout?.type === 'nets_hosted' ? (
            <>
              <TestCardsPanel />
              <Text style={styles.hint}>
                Kopiér et testkort, og gå derefter til Nets&apos; betalingsside. Du kommer tilbage
                hertil bagefter.
              </Text>
              <Button
                title="Gå til Nets' betalingsside"
                disabled={!checkout.hostedPaymentPageUrl}
                onPress={() => {
                  if (checkout.hostedPaymentPageUrl)
                    window.location.href = checkout.hostedPaymentPageUrl;
                }}
              />
            </>
          ) : null}

          {checkout ? (
            <Button title="Annullér betalingen" variant="secondary" onPress={cancel} busy={busy} />
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, flexGrow: 1 },
  inner: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  innerWide: { maxWidth: 1040 },
  cardArea: { marginTop: 8 },
  cardAreaWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  panelNarrow: { marginBottom: 4 },
  panelWide: { width: 380, marginTop: 12 },
  formWide: { flex: 1 },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  amount: { fontSize: 22, fontWeight: '700', color: colors.primary, marginTop: 4 },
  hint: { fontSize: 15, color: colors.muted, marginVertical: 12 },
});
