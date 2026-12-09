// Trin 3, simuleret (FR-017, FR-017a, US1 scenarie 7, 8, 9 og 11; research R15).
// - MobilePay: mobilnummer eller "Brug testnummer", "Send", derefter "Anmodning sendt …" og
//   "Swipe for at betale". Godkendelsen sker først, når skyderen er trukket helt ud.
// - Apple Pay: et link og på computeren en QR-kode, der åbner det simulerede ark på telefonen
//   (/wallet/{token}). Siden venter på svaret og går derefter til retur-siden (ændret 2026-12-09).
// Godkendelsen ændrer kun den simulerede gateway. Retur-siden beder backenden verificere (C2).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  appPath,
  authorizeSimulated,
  declineSimulated,
  getSimulated,
} from '../../../src/api/lunch';
import type { SimulatedCheckout } from '../../../src/api/lunch';
import { ErrorMessage } from '../../../src/components/ErrorMessage';
import { SwipeToConfirm } from '../../../src/components/SwipeToConfirm';
import { TestEnvironmentBanner } from '../../../src/components/TestEnvironmentBanner';
import { Button, Field, colors } from '../../../src/components/ui';
import { QrCode } from '../../../src/components/QrCode';
import { formatKr } from '../../../src/lib/format';

const TEST_PHONE = '12345678';
const formatPhone = (p: string) => p.replace(/(\d{2})(?=\d)/g, '$1 ');

export default function SimulatedPayment() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [sim, setSim] = useState<SimulatedCheckout | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const { width } = useWindowDimensions();
  // Linket hentes én gang, så QR-koden ikke skifter, mens siden venter.
  const [approvalUrl, setApprovalUrl] = useState<string | null>(null);

  useEffect(() => {
    getSimulated(id)
      .then((s) => {
        // Allerede godkendt eller afvist: retur-siden viser status.
        if (s.status !== 'created' && s.returnUrl) router.replace(appPath(s.returnUrl));
        else {
          setSim(s);
          setApprovalUrl(s.approvalUrl ?? null);
        }
      })
      .catch(setError);
  }, [id, router]);

  // Apple Pay: vent på, at gæsten godkender eller annullerer på telefonen.
  const waitingForPhone = sim?.method === 'apple_pay';
  useEffect(() => {
    if (!waitingForPhone) return;
    const timer = setInterval(() => {
      getSimulated(id)
        .then((s) => {
          if (s.status !== 'created') {
            clearInterval(timer);
            router.replace(
              s.returnUrl ? appPath(s.returnUrl) : `/lunch/return?purchaseId=${s.purchaseId}`,
            );
          }
        })
        .catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [waitingForPhone, id, router]);

  async function copyLink() {
    if (approvalUrl && Platform.OS === 'web' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(approvalUrl).catch(() => {});
    }
  }

  const goToReturn = (s: SimulatedCheckout) =>
    router.replace(s.returnUrl ? appPath(s.returnUrl) : `/lunch/return?purchaseId=${s.purchaseId}`);

  async function run(action: () => Promise<SimulatedCheckout>) {
    setBusy(true);
    setError(null);
    try {
      goToReturn(await action());
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  function send() {
    if (!/^[0-9]{8}$/.test(phone)) {
      setPhoneError('Indtast et mobilnummer med 8 cifre, eller tryk "Brug testnummer".');
      return;
    }
    setPhoneError(null);
    setSent(true);
  }

  const authorizeMobilePay = () =>
    run(() => authorizeSimulated(id, { phoneNumber: phone, swipeConfirmed: true }));
  const decline = () => run(() => declineSimulated(id));

  return (
    <View style={styles.page}>
      <TestEnvironmentBanner banners={sim?.banners} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.inner}>
          <ErrorMessage error={error} />
          {!sim && !error ? <ActivityIndicator style={{ marginTop: 24 }} /> : null}

          {sim ? (
            <>
              <Text accessibilityRole="header" style={styles.title}>
                {sim.method === 'mobilepay' ? 'MobilePay (simuleret)' : 'Apple Pay (simuleret)'}
              </Text>
              <Text style={styles.label}>{sim.label}</Text>
              <Text style={styles.amount}>{formatKr(sim.amountOre)}</Text>
            </>
          ) : null}

          {sim?.method === 'mobilepay' && !sent ? (
            <View>
              <Field
                label="Mobilnummer"
                value={phone}
                onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 8))}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={8}
                autoComplete="off"
              />
              {phoneError ? <Text style={styles.error}>{phoneError}</Text> : null}
              <Button
                title="Brug testnummer"
                variant="secondary"
                onPress={() => setPhone(TEST_PHONE)}
              />
              <Button title="Send" onPress={send} />
            </View>
          ) : null}

          {sim?.method === 'mobilepay' && sent ? (
            <View>
              <Text style={styles.sent}>
                Anmodning sendt til {formatPhone(phone)} – godkend betalingen
              </Text>
              <SwipeToConfirm onConfirm={authorizeMobilePay} disabled={busy} />
              <Button
                title="Ret nummeret"
                variant="secondary"
                onPress={() => setSent(false)}
                disabled={busy}
              />
            </View>
          ) : null}

          {sim?.method === 'apple_pay' ? (
            <View style={styles.handoff}>
              <Text style={styles.handoffTitle}>Godkend på din telefon</Text>
              <Text style={styles.handoffText}>
                {width >= 700
                  ? 'Scan QR-koden med telefonens kamera. Det simulerede Apple Pay-ark åbnes, og du betaler med "Betal med Face ID".'
                  : 'Åbn linket. Det simulerede Apple Pay-ark åbnes, og du betaler med "Betal med Face ID".'}
              </Text>
              {approvalUrl && width >= 700 ? <QrCode value={approvalUrl} /> : null}
              {approvalUrl ? (
                <Text selectable style={styles.link}>
                  {approvalUrl}
                </Text>
              ) : null}
              {approvalUrl ? (
                <>
                  <Button
                    title="Åbn på denne enhed"
                    onPress={() => router.push(appPath(approvalUrl))}
                  />
                  {width >= 700 ? (
                    <Button title="Kopiér link" variant="secondary" onPress={copyLink} />
                  ) : null}
                </>
              ) : null}
              <View style={styles.waitingRow}>
                <ActivityIndicator />
                <Text style={styles.waitingText}>Venter på godkendelse fra telefonen …</Text>
              </View>
              <Text style={styles.hint}>
                Linket virker i 15 minutter og kun for denne betaling.
              </Text>
            </View>
          ) : null}

          {sim ? (
            <Text
              accessibilityRole="button"
              onPress={busy ? undefined : decline}
              style={styles.decline}
            >
              Afvis betalingen
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, flexGrow: 1 },
  inner: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  label: { fontSize: 15, color: colors.muted, marginTop: 4 },
  amount: { fontSize: 32, fontWeight: '800', color: colors.text, marginVertical: 12 },
  sent: { fontSize: 18, fontWeight: '600', color: colors.text, marginTop: 8 },
  error: { color: '#7A1C16', fontSize: 15, marginBottom: 8 },
  handoff: {
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  handoffTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  handoffText: { fontSize: 16, color: colors.text, textAlign: 'center' },
  link: { fontSize: 12, color: colors.muted, textAlign: 'center' },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  waitingText: { fontSize: 15, color: colors.text },
  hint: { fontSize: 13, color: colors.muted, textAlign: 'center' },
  decline: {
    fontSize: 14,
    color: colors.muted,
    textDecorationLine: 'underline',
    textAlign: 'center',
    marginTop: 24,
    padding: 8,
  },
});
