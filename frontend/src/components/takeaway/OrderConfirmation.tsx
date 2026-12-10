// Ordrebekræftelsen (FR-016, FR-033): "Testbetaling", "Simuleret" ved simuleret kanal,
// ordrenummeret stort, retter og antal, beløb, sted og afhentningsdag og -tid i dansk tid.
import { StyleSheet, Text, View } from 'react-native';
import type { TakeawayOrder } from '../../api/takeaway';
import { formatDanishLongDate } from '../../lib/danish-time';
import { formatKr } from '../../lib/format';
import { colors } from '../ui';

export function OrderConfirmation({ order }: { order: TakeawayOrder }) {
  return (
    <View style={styles.card} accessibilityLabel={`Bestilling ${order.orderNumber}`}>
      <View style={styles.badges}>
        <Text style={styles.badge}>{order.label}</Text>
        {order.channelLabel ? (
          <Text style={[styles.badge, styles.badgeOutline]}>{order.channelLabel}</Text>
        ) : null}
      </View>
      <Text style={styles.numberLabel}>Ordrenummer</Text>
      <Text style={styles.number}>{order.orderNumber}</Text>
      <Text style={styles.status}>{order.statusLabel}</Text>
      <Text style={styles.pickup}>
        {order.hub} {order.salesPoint} · {formatDanishLongDate(order.pickupDate)} kl.{' '}
        {order.pickupTimeLocal.replace(':', '.')}
      </Text>
      <View style={styles.lines}>
        {order.lines.map((l) => (
          <View key={l.productId} style={styles.line}>
            <Text style={styles.lineText}>
              {l.quantity} × {l.productName}
            </Text>
            <Text style={styles.lineText}>{formatKr(l.amountOre)}</Text>
          </View>
        ))}
        <View style={[styles.line, styles.total]}>
          <Text style={styles.totalText}>I alt</Text>
          <Text style={styles.totalText}>{formatKr(order.amountOre)}</Text>
        </View>
      </View>
      <Text style={styles.hint}>Sig ordrenummeret ved udleveringen. Du skal ikke vise mere.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#1E5631', borderRadius: 18, padding: 20, marginVertical: 8 },
  badges: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  badge: {
    backgroundColor: colors.white,
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  badgeOutline: {
    backgroundColor: 'transparent',
    color: colors.white,
    borderWidth: 2,
    borderColor: colors.white,
  },
  numberLabel: { color: colors.white, fontSize: 16, marginTop: 16 },
  number: { color: colors.white, fontSize: 64, fontWeight: '900', letterSpacing: 2 },
  status: { color: colors.white, fontSize: 20, fontWeight: '700' },
  pickup: { color: colors.white, fontSize: 18, marginTop: 6 },
  lines: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  line: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 2 },
  lineText: { color: colors.white, fontSize: 16 },
  total: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.4)',
    paddingTop: 6,
    marginTop: 6,
  },
  totalText: { color: colors.white, fontSize: 17, fontWeight: '800' },
  hint: { color: colors.white, fontSize: 14, marginTop: 12, opacity: 0.9 },
});
