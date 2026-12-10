// Trin 1 (FR-010): forsiden viser ét kort pr. salgssted i standard-HUB'en, fx
// "Frokost – Kantinen · 61,90 kr.". Ét tryk vælger både salgssted og frokost (FR-002).
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { getMenu, listMyPurchases } from '../../src/api/lunch';
import type { Menu, Purchase } from '../../src/api/lunch';
import { useAuth } from '../../src/auth/AuthContext';
import { ErrorMessage } from '../../src/components/ErrorMessage';
import { Button, Screen, colors } from '../../src/components/ui';
import { formatKr } from '../../src/lib/format';

export default function GuestHome() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [menu, setMenu] = useState<Menu | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [paidToday, setPaidToday] = useState<Purchase | null>(null);

  const load = useCallback(() => {
    getMenu()
      .then((m) => {
        setMenu(m);
        setError(null);
      })
      .catch(setError);
  }, []);

  useEffect(() => {
    if (user?.defaultHubId) load();
  }, [user?.defaultHubId, load]);

  // Genvej til dagens betalte frokost, også efter appen har været lukket (FR-021, US2 scenarie 5).
  // Hentes, hver gang forsiden vises; en fejl her må ikke skjule menuen.
  useFocusEffect(
    useCallback(() => {
      listMyPurchases(10)
        .then((list) => setPaidToday(list.find((p) => p.canShowReceipt) ?? null))
        .catch(() => setPaidToday(null));
    }, []),
  );

  // Uden standard-HUB kan forsiden ikke vise salgssteder (FR-002).
  if (user && !user.defaultHubId) return <Redirect href="/profile" />;

  return (
    <Screen title="Frokost">
      {menu ? (
        <Text style={styles.subtitle}>
          {menu.hub.code} · {menu.guestType === 'internal' ? 'Intern pris' : 'Ekstern pris'}
        </Text>
      ) : null}
      {paidToday ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Din frokost i dag er betalt: ${paidToday.salesPoint}. Vis betalingsskærm`}
          onPress={() => router.push(`/receipt/${paidToday.purchaseId}`)}
          style={({ pressed }) => [styles.paidCard, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.paidTitle}>Din frokost i dag er betalt</Text>
          <Text style={styles.paidText}>
            {paidToday.productName} – {paidToday.salesPoint} · Testbetaling
          </Text>
          <Text style={styles.paidAction}>Vis betalingsskærm ›</Text>
        </Pressable>
      ) : null}

      <ErrorMessage error={error} />
      {error ? <Button title="Prøv igen" variant="secondary" onPress={load} /> : null}
      {!menu && !error ? <ActivityIndicator style={{ marginTop: 24 }} /> : null}

      <View style={styles.list}>
        {menu?.salesPoints.flatMap(({ salesPoint, items }) =>
          items.map((item) => (
            <Pressable
              key={`${salesPoint.id}-${item.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${item.name} – ${salesPoint.name}, ${formatKr(item.priceOre)}`}
              onPress={() => router.push(`/lunch/${salesPoint.id}`)}
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            >
              <Text style={styles.cardTitle}>
                {item.name} – {salesPoint.name}
              </Text>
              <Text style={styles.cardPrice}>{formatKr(item.priceOre)}</Text>
            </Pressable>
          )),
        )}
      </View>

      {/* Fase 2 (FR-008, R13): ét tryk åbner takeaway; frokostkortene er uændrede. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Takeaway – bestil aftensmad"
        onPress={() => router.push('/takeaway')}
        style={({ pressed }) => [styles.takeawayCard, pressed && styles.cardPressed]}
      >
        <Text style={styles.cardTitle}>Takeaway – bestil aftensmad</Text>
        <Text style={styles.takeawayText}>Hent i kantinen efter kl. 15</Text>
      </Pressable>

      <View style={{ marginTop: 24 }}>
        <Button title="Mine køb" variant="secondary" onPress={() => router.push('/purchases')} />
        <Button title="Profil" variant="secondary" onPress={() => router.push('/profile')} />
        <Button title="Log ud" variant="secondary" onPress={logout} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  subtitle: { fontSize: 16, color: colors.muted, marginTop: -8, marginBottom: 8 },
  list: { gap: 12, marginTop: 8 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardPressed: { backgroundColor: '#EEF3F9' },
  takeawayCard: {
    backgroundColor: colors.white,
    borderColor: colors.primary,
    borderWidth: 2,
    borderRadius: 14,
    padding: 18,
    marginTop: 12,
  },
  takeawayText: { fontSize: 15, color: colors.muted, marginTop: 4 },
  paidCard: { backgroundColor: '#1E7B3C', borderRadius: 14, padding: 18, marginBottom: 12 },
  paidTitle: { fontSize: 20, fontWeight: '800', color: colors.white },
  paidText: { fontSize: 16, color: colors.white, marginTop: 4 },
  paidAction: { fontSize: 17, fontWeight: '700', color: colors.white, marginTop: 10 },
  cardTitle: { fontSize: 19, fontWeight: '700', color: colors.text, flexShrink: 1 },
  cardPrice: { fontSize: 19, fontWeight: '700', color: colors.primary, marginLeft: 12 },
});
