// Produktionslisten (FR-020): antal pr. ret for dagen og pr. afhentningstidspunkt.
import { StyleSheet, Text, View } from 'react-native';
import type { StaffOverview } from '../../api/takeaway';
import { colors } from '../ui';

export function ProductionList({ production }: { production: StaffOverview['production'] }) {
  if (production.total.length === 0) {
    return <Text style={styles.muted}>Ingen betalte bestillinger endnu.</Text>;
  }
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Hele dagen</Text>
      {production.total.map((p) => (
        <View key={p.productId} style={styles.row}>
          <Text style={styles.name}>{p.productName}</Text>
          <Text style={styles.qty}>{p.quantity}</Text>
        </View>
      ))}
      {production.bySlot.map((slot) => (
        <View key={slot.pickupAt} style={styles.slot}>
          <Text style={styles.slotTitle}>Kl. {slot.timeLocal.replace(':', '.')}</Text>
          {slot.items.map((p) => (
            <Text key={p.productId} style={styles.slotItem}>
              {p.quantity} × {p.productName}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  title: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  name: { fontSize: 17, color: colors.text },
  qty: { fontSize: 20, fontWeight: '900', color: colors.text },
  slot: { marginTop: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  slotTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  slotItem: { fontSize: 15, color: colors.muted },
  muted: { fontSize: 16, color: colors.muted },
});
