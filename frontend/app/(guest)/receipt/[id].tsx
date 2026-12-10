// Betalingsskærmen for et køb (FR-018, FR-021, Edge Case "Skærmen er åben ved midnat").
// - Viser kun PaymentScreen, når serveren svarer 200 på receipt. Appen afgør aldrig selv, om
//   betalingen er gyldig (C2).
// - Henter igen, når appen kommer i forgrunden og ved midnat dansk tid. Ved 410 lukker skærmen og
//   viser "Betalingen gælder ikke længere".
// - Holder skærmen tændt (Wake Lock), hvor browseren kan.
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../src/api/client';
import { getPurchase, getReceipt } from '../../../src/api/lunch';
import type { Purchase, Receipt } from '../../../src/api/lunch';
import { PaymentStatusScreen } from '../../../src/components/PaymentStatusScreen';
import { formatKr } from '../../../src/lib/format';
import { ErrorMessage } from '../../../src/components/ErrorMessage';
import { APPROVED_COLOR, PaymentScreen } from '../../../src/components/PaymentScreen';
import { Button, Screen, colors } from '../../../src/components/ui';
import { danishToday, msUntilDanishMidnight } from '../../../src/lib/danish-time';
import { keepScreenOn, paymentScreenMode } from '../../../src/lib/web-screen';

const EXPIRED_MESSAGE = 'Betalingen gælder ikke længere';

type State =
  | { kind: 'loading' }
  | { kind: 'shown'; receipt: Receipt }
  | { kind: 'expired' }
  | { kind: 'unconfirmed'; purchase: Purchase | null }
  | { kind: 'unavailable'; error: unknown };

export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const shown = useRef<Receipt | null>(null);

  const load = useCallback(async () => {
    try {
      const receipt = await getReceipt(id);
      shown.current = receipt;
      setState({ kind: 'shown', receipt });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // Ikke bekræftet: vis status (afventer eller afvist) i stedet for betalingsskærmen.
        shown.current = null;
        const purchase = await getPurchase(id).catch(() => null);
        setState({ kind: 'unconfirmed', purchase });
      } else if (err instanceof ApiError && err.status === 410) {
        shown.current = null;
        setState({ kind: 'expired' });
      } else if (err instanceof ApiError && err.status === 0 && shown.current) {
        // Uden net beholdes skærmen samme dag, men aldrig efter midnat dansk tid.
        if (shown.current.serviceDate !== danishToday()) {
          shown.current = null;
          setState({ kind: 'expired' });
        }
      } else {
        shown.current = null;
        setState({ kind: 'unavailable', error: err });
      }
    }
  }, [id]);

  // Hentes, når skærmen vises, og igen, når appen kommer i forgrunden.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') load();
    });
    return () => sub.remove();
  }, [load]);

  // Ny hentning lige efter midnat dansk tid (serveren svarer da 410).
  useEffect(() => {
    if (state.kind !== 'shown') return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        load();
        schedule();
      }, msUntilDanishMidnight() + 1_000);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [state.kind, load]);

  const themeColor = state.kind === 'shown' ? APPROVED_COLOR : null;
  useEffect(() => {
    if (!themeColor) return;
    const releaseWakeLock = keepScreenOn();
    const restoreScreen = paymentScreenMode(themeColor);
    return () => {
      releaseWakeLock();
      restoreScreen();
    };
  }, [themeColor]);

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);

  if (state.kind === 'shown') {
    return <PaymentScreen receipt={state.receipt} onClose={close} />;
  }

  const actions = (
    <>
      <Button title="Mine køb" onPress={() => router.replace('/purchases')} />
      <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
    </>
  );

  // Udløbet (efter midnat): gul med 😐 (feedback 2026-12-10).
  if (state.kind === 'expired') {
    return (
      <PaymentStatusScreen
        mood="expired"
        title={EXPIRED_MESSAGE}
        message='Betalingsskærmen kan kun vises samme dag, som du betalte (til kl. 23.59). Købet står stadig under "Mine køb".'
      >
        {actions}
      </PaymentStatusScreen>
    );
  }

  // Ikke bekræftet: gul ved afventer, rød ved afvist eller annulleret.
  if (state.kind === 'unconfirmed') {
    const p = state.purchase;
    const failed = p && p.status !== 'pending';
    return (
      <PaymentStatusScreen
        mood={failed ? (p.status === 'expired' ? 'expired' : 'declined') : 'pending'}
        title={failed ? `Betalingen er ${p.statusLabel.toLowerCase()}` : undefined}
        details={p ? `${p.productName} – ${p.salesPoint} · ${formatKr(p.amountOre)}` : null}
        message={p?.message ?? 'Betalingen er ikke bekræftet, så betalingsskærmen kan ikke vises.'}
      >
        {p?.status === 'pending' ? (
          <Button
            title="Tjek betalingen"
            onPress={() => router.replace(`/lunch/return?purchaseId=${id}`)}
          />
        ) : null}
        {actions}
      </PaymentStatusScreen>
    );
  }

  return (
    <Screen title="Betalingsskærm">
      {state.kind === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.text}>Henter betalingsskærmen …</Text>
        </View>
      ) : null}

      {state.kind === 'unavailable' ? <ErrorMessage error={state.error} /> : null}

      {state.kind !== 'loading' ? (
        <>
          <Button title="Mine køb" onPress={() => router.replace('/purchases')} />
          <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', marginTop: 32, gap: 12 },
  box: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: '700', color: colors.text, marginBottom: 8 },
  text: { fontSize: 17, color: colors.text, lineHeight: 24 },
});
