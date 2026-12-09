// Det simulerede Apple Pay-ark på telefonen (T056a, FR-017a, US1 scenarie 8). Åbnes via linket
// eller QR-koden fra appen og kræver ikke login: linket gælder kun den ene simulerede betaling i
// 15 minutter. Godkendelsen ændrer kun den simulerede gateway; appen viser først "Betalt", når
// backenden har verificeret betalingen (C2).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError, api } from '../../src/api/client';
import { appPath } from '../../src/api/lunch';
import type { SimulatedCheckout } from '../../src/api/lunch';
import { ErrorMessage } from '../../src/components/ErrorMessage';
import { TestEnvironmentBanner } from '../../src/components/TestEnvironmentBanner';
import { Button, colors } from '../../src/components/ui';
import { WalletSheet } from '../../src/components/WalletSheet';

const path = (token: string, suffix = '') =>
  `/payments/simulated/link/${encodeURIComponent(token)}${suffix}`;

export default function WalletOnPhone() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const [sim, setSim] = useState<SimulatedCheckout | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<SimulatedCheckout>('GET', path(token), { auth: false }).then(setSim).catch(setError);
  }, [token]);

  async function send(suffix: '/authorize' | '/decline') {
    setBusy(true);
    setError(null);
    try {
      setSim(
        await api<SimulatedCheckout>('POST', path(token, suffix), {
          auth: false,
          body: suffix === '/authorize' ? { confirmation: 'biometric' } : undefined,
        }),
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const expired = error instanceof ApiError && error.code === 'LINK_EXPIRED';

  return (
    <View style={styles.page}>
      <TestEnvironmentBanner
        banners={sim?.banners ?? ['TESTMILJØ – ingen rigtige penge', 'Simuleret']}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.inner}>
          {!sim && !error ? <ActivityIndicator style={{ marginTop: 32 }} /> : null}
          <ErrorMessage error={error} />
          {expired ? (
            <Text style={styles.text}>
              Gå tilbage til appen på computeren, og start betalingen igen.
            </Text>
          ) : null}

          {sim?.status === 'created' ? (
            <WalletSheet
              amountOre={sim.amountOre}
              salesPoint={sim.salesPoint}
              busy={busy}
              onConfirm={() => send('/authorize')}
              onCancel={() => send('/decline')}
            />
          ) : null}

          {sim && sim.status !== 'created' ? (
            <View style={styles.result}>
              <Text style={styles.resultTitle}>
                {sim.status === 'declined' || sim.status === 'cancelled'
                  ? 'Betalingen er annulleret'
                  : 'Godkendt i den simulerede wallet'}
              </Text>
              <Text style={styles.text}>
                {sim.status === 'declined' || sim.status === 'cancelled'
                  ? 'Der trækkes ingen penge. Du kan starte et nyt køb i appen.'
                  : 'Betalingen bekræftes i appen, når den er verificeret. Du kan lægge telefonen fra dig.'}
              </Text>
              {sim.returnUrl ? (
                <Button
                  title="Se status i appen"
                  variant="secondary"
                  onPress={() => router.replace(appPath(sim.returnUrl as string))}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#D1D1D6' },
  content: { padding: 12, flexGrow: 1, justifyContent: 'flex-end' },
  inner: { width: '100%', maxWidth: 440, alignSelf: 'center' },
  text: { fontSize: 16, color: colors.text, marginTop: 8, textAlign: 'center' },
  result: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20, marginTop: 16 },
  resultTitle: { fontSize: 22, fontWeight: '700', color: colors.text, textAlign: 'center' },
});
