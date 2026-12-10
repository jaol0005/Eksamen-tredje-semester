// Køkkenets kort for én bestilling (FR-019, FR-022, FR-033): stort ordrenummer, navn, retter og
// status med "Klar", "Udleveret" og "Fortryd" (kun når der er noget at fortryde). Egnet til tablet.
import { StyleSheet, Text, View } from 'react-native';
import type { StaffOrder } from '../../api/takeaway';
import { Button, colors } from '../ui';

const STATUS_COLOR: Record<StaffOrder['status'], string> = {
  paid: '#1E7B3C',
  ready: '#0D47A1',
  collected: '#4A5563',
  not_collected: '#B3261E',
};

export function StaffOrderCard({
  order,
  busy,
  onAction,
}: {
  order: StaffOrder;
  busy?: string | null;
  onAction: (action: 'ready' | 'collect' | 'undo') => void;
}) {
  const done = order.status === 'collected' || order.status === 'not_collected';
  return (
    <View style={[styles.card, done && styles.cardDone]}>
      <View style={styles.head}>
        <Text style={styles.number}>{order.orderNumber}</Text>
        <Text style={[styles.status, { backgroundColor: STATUS_COLOR[order.status] }]}>
          {order.statusLabel}
        </Text>
      </View>
      <Text style={styles.name}>{order.guestName}</Text>
      <Text style={styles.meta}>
        {order.salesPoint} · kl. {order.pickupTimeLocal.replace(':', '.')}
      </Text>
      <View style={styles.lines}>
        {order.lines.map((l) => (
          <Text key={l.productName} style={styles.line}>
            {l.quantity} × {l.productName}
          </Text>
        ))}
      </View>
      <View style={styles.actions}>
        {order.status === 'paid' ? (
          <Button
            title="Klar"
            onPress={() => onAction('ready')}
            busy={busy === 'ready'}
            disabled={!!busy}
          />
        ) : null}
        {order.status === 'paid' || order.status === 'ready' ? (
          <Button
            title="Udleveret"
            onPress={() => onAction('collect')}
            busy={busy === 'collect'}
            disabled={!!busy}
          />
        ) : null}
        {order.canUndo ? (
          <Button
            title="Fortryd"
            variant="secondary"
            onPress={() => onAction('undo')}
            busy={busy === 'undo'}
            disabled={!!busy}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    minWidth: 260,
    flexGrow: 1,
    flexBasis: 280,
  },
  cardDone: { opacity: 0.6 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  number: { fontSize: 32, fontWeight: '900', color: colors.text },
  status: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 15,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  name: { fontSize: 19, fontWeight: '700', color: colors.text, marginTop: 4 },
  meta: { fontSize: 15, color: colors.muted },
  lines: { marginVertical: 8 },
  line: { fontSize: 17, color: colors.text },
  actions: { gap: 4 },
});
