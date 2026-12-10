// Kortbetalingens side (001 FR-017a), fælles for frokost og takeaway: testmiljø-banneret øverst,
// "Testkort fra Nets" ved siden af Nets' kortformular på brede skærme og over den på mobil.
// Reserve (nets_hosted): testkortene først, derefter "Gå til Nets' betalingsside".
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { ApiError } from '../api/client';
import { appPath } from '../api/lunch';
import type { Checkout } from '../api/lunch';
import { formatKr } from '../lib/format';
import { ErrorMessage } from './ErrorMessage';
import { NetsEmbeddedCheckout } from './NetsEmbeddedCheckout';
import { TestCardsPanel } from './TestCardsPanel';
import { TestEnvironmentBanner } from './TestEnvironmentBanner';
import { Button, colors } from './ui';

export function CardCheckoutView({
  loadCheckout,
  cancelPayment,
  returnPath,
}: {
  loadCheckout: () => Promise<Checkout>;
  cancelPayment: () => Promise<unknown>;
  /** Retur-siden, der verificerer betalingen (bruges, hvis checkout ikke har returnUrl). */
  returnPath: string;
}) {
  const router = useRouter();
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const wide = useWindowDimensions().width >= 900;

  useEffect(() => {
    loadCheckout()
      .then(setCheckout)
      .catch((err) => {
        // Er betalingen allerede afgjort, viser retur-siden status.
        if (err instanceof ApiError && err.code === 'ALREADY_SETTLED') {
          router.replace(returnPath);
        } else {
          setError(err);
        }
      });
  }, [loadCheckout, returnPath, router]);

  async function cancel() {
    setBusy(true);
    try {
      await cancelPayment();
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
