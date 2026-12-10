// "Mine køb" (FR-021, US2 scenarie 5 og 6): alle køb med status, beløb og "Testbetaling".
// "Vis betalingsskærm" vises kun, når backenden siger canShowReceipt (bekræftet i dag, dansk tid).
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { listMyPurchases } from '../../src/api/lunch';
import type { Purchase } from '../../src/api/lunch';
import { ErrorMessage } from '../../src/components/ErrorMessage';
import { Button, Screen, colors } from '../../src/components/ui';
import { formatDanishDateTime } from '../../src/lib/danish-time';
import { formatKr } from '../../src/lib/format';

const STATUS_COLOR: Record<Purchase['status'], string> = {
  confirmed: '#1E7B3C',
  pending: '#8A5A00',
  declined: '#B3261E',
  cancelled: '#5F6B7A',
  expired: '#5F6B7A',
};

const METHOD_LABEL: Record<Purchase['method'], string> = {
  card: 'Kort',
  mobilepay: 'MobilePay',
  apple_pay: 'Apple Pay',
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

export default function MyPurchases() {
  const router = useRouter();
  const [purchases, setPurchases] = useState<Purchase[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => {
    listMyPurchases()
      .then((p) => {
        setPurchases(p);
        setError(null);
      })
      .catch(setError);
  }, []);

  // Hentes igen, hver gang siden vises, så canShowReceipt passer efter midnat.
  useFocusEffect(load);

  return (
    <Screen title="Mine køb">
      <ErrorMessage error={error} />
      {error ? <Button title="Prøv igen" variant="secondary" onPress={load} /> : null}
      {!purchases && !error ? <ActivityIndicator style={{ marginTop: 24 }} /> : null}
      {purchases?.length === 0 ? <Text style={styles.empty}>Du har ingen køb endnu.</Text> : null}

      <View style={styles.list}>
        {purchases?.map((p) => (
          <View key={p.purchaseId} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.title}>
                {p.productName} – {p.salesPoint}
              </Text>
              <Text style={styles.amount}>{formatKr(p.amountOre)}</Text>
            </View>
            <View style={styles.facts}>
              <Fact label="Ret" value={p.productName} />
              <Fact label="Sted" value={`${p.hub} · ${p.salesPoint}`} />
              <Fact label="Tidspunkt" value={formatDanishDateTime(p.confirmedAt ?? p.createdAt)} />
              <Fact
                label="Betalt med"
                value={`${METHOD_LABEL[p.method]}${p.channel === 'simulated' ? ' (simuleret)' : ''}`}
              />
              <Fact
                label="Pris"
                value={p.guestType === 'internal' ? 'Intern pris' : 'Ekstern pris'}
              />
            </View>
            <View style={styles.tags}>
              <Text style={[styles.tag, { backgroundColor: STATUS_COLOR[p.status] }]}>
                {p.statusLabel}
              </Text>
              <Text style={[styles.tag, styles.tagTest]}>Testbetaling</Text>
              {p.channel === 'simulated' ? (
                <Text style={[styles.tag, styles.tagTest]}>Simuleret</Text>
              ) : null}
            </View>
            {p.canShowReceipt ? (
              <Button
                title="Vis betalingsskærm"
                onPress={() => router.push(`/receipt/${p.purchaseId}`)}
              />
            ) : null}
            {p.status === 'pending' ? (
              <Button
                title="Tjek status"
                variant="secondary"
                onPress={() => router.push(`/lunch/return?purchaseId=${p.purchaseId}`)}
              />
            ) : null}
          </View>
        ))}
      </View>

      <View style={{ marginTop: 16 }}>
        <Button
          title="Mine takeaway-bestillinger"
          variant="secondary"
          onPress={() => router.push('/takeaway/orders')}
        />
        <Button
          title="Til profilen"
          variant="secondary"
          onPress={() => router.replace('/profile')}
        />
        <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { fontSize: 17, color: colors.muted, marginTop: 8 },
  list: { gap: 12 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, flexShrink: 1 },
  amount: { fontSize: 18, fontWeight: '700', color: colors.primary, marginLeft: 12 },
  facts: { marginTop: 8, gap: 2 },
  fact: { flexDirection: 'row', gap: 8 },
  factLabel: { width: 90, fontSize: 15, color: colors.muted },
  factValue: { flex: 1, fontSize: 15, color: colors.text, fontWeight: '600' },
  meta: { fontSize: 15, color: colors.muted, marginTop: 4 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, marginBottom: 4 },
  tag: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  tagTest: {
    backgroundColor: colors.white,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
