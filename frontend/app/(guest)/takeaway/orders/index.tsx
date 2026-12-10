// Mine takeaway-bestillinger, kommende først, med status (FR-017).
import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { listMyOrders } from '../../../../src/api/takeaway';
import type { TakeawayOrder } from '../../../../src/api/takeaway';
import { ErrorMessage } from '../../../../src/components/ErrorMessage';
import { Button, Screen, colors } from '../../../../src/components/ui';
import { formatDanishLongDate } from '../../../../src/lib/danish-time';
import { formatKr } from '../../../../src/lib/format';

const STATUS_COLOR: Record<TakeawayOrder['status'], string> = {
  awaiting_payment: '#8A5A00',
  paid: '#1E7B3C',
  ready: '#0D47A1',
  collected: '#4A5563',
  not_collected: '#B3261E',
  failed: '#5F6B7A',
};

export default function MyTakeawayOrders() {
  const router = useRouter();
  const [orders, setOrders] = useState<TakeawayOrder[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  useFocusEffect(
    useCallback(() => {
      listMyOrders().then(setOrders).catch(setError);
    }, []),
  );
  return (
    <Screen title="Mine bestillinger">
      <ErrorMessage error={error} />
      {!orders && !error ? <ActivityIndicator /> : null}
      {orders?.length === 0 ? (
        <Text style={styles.muted}>Du har ingen takeaway-bestillinger endnu.</Text>
      ) : null}
      <View style={{ gap: 10 }}>
        {orders?.map((o) => (
          <Pressable
            key={o.orderId}
            accessibilityRole="button"
            onPress={() => router.push(`/takeaway/orders/${o.orderId}` as Href)}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
          >
            <View style={styles.row}>
              <Text style={styles.title}>{o.orderNumber ?? 'Uden nummer'}</Text>
              <Text style={styles.amount}>{formatKr(o.amountOre)}</Text>
            </View>
            <Text style={styles.muted}>
              {o.hub} {o.salesPoint} · {formatDanishLongDate(o.pickupDate)} kl.{' '}
              {o.pickupTimeLocal.replace(':', '.')}
            </Text>
            <Text style={[styles.status, { backgroundColor: STATUS_COLOR[o.status] }]}>
              {o.statusLabel}
            </Text>
          </Pressable>
        ))}
      </View>
      <Button title="Bestil takeaway" onPress={() => router.replace('/takeaway')} />
      <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  amount: { fontSize: 17, fontWeight: '700', color: colors.primary },
  muted: { fontSize: 15, color: colors.muted, marginVertical: 4 },
  status: {
    alignSelf: 'flex-start',
    color: colors.white,
    fontWeight: '700',
    fontSize: 14,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
});
