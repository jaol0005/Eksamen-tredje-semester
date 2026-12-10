// Menu med kurv: antal med + og −, højst 20 stk. i alt og samlet pris (FR-004, FR-033).
// Udsolgte retter er grå og kan ikke vælges.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { TakeawayMenuItem } from '../../api/takeaway';
import { formatKr } from '../../lib/format';
import { colors } from '../ui';

export const MAX_QUANTITY = 20;

export function totalQuantity(quantities: Record<string, number>) {
  return Object.values(quantities).reduce((sum, q) => sum + q, 0);
}

function Stepper({
  value,
  onChange,
  canAdd,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  canAdd: boolean;
  label: string;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Færre: ${label}`}
        disabled={value === 0}
        onPress={() => onChange(value - 1)}
        style={[styles.step, value === 0 && styles.stepDisabled]}
      >
        <Text style={styles.stepText}>−</Text>
      </Pressable>
      <Text style={styles.qty} accessibilityLabel={`${value} stk.`}>
        {value}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Flere: ${label}`}
        disabled={!canAdd}
        onPress={() => onChange(value + 1)}
        style={[styles.step, !canAdd && styles.stepDisabled]}
      >
        <Text style={styles.stepText}>+</Text>
      </Pressable>
    </View>
  );
}

export function Cart({
  items,
  quantities,
  onChange,
  unavailable = [],
}: {
  items: TakeawayMenuItem[];
  quantities: Record<string, number>;
  onChange: (productId: string, quantity: number) => void;
  /** Retter i kurven, som serveren har afvist (422 ITEM_UNAVAILABLE). */
  unavailable?: string[];
}) {
  const total = totalQuantity(quantities);
  const sum = items.reduce((s, i) => s + (quantities[i.productId] ?? 0) * i.priceOre, 0);
  return (
    <View>
      {items.map((item) => {
        const q = quantities[item.productId] ?? 0;
        const rejected = unavailable.includes(item.productId);
        return (
          <View
            key={item.productId}
            style={[
              styles.row,
              !item.available && styles.rowDisabled,
              rejected && styles.rowRejected,
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              {item.description ? <Text style={styles.desc}>{item.description}</Text> : null}
              <Text style={styles.price}>
                {item.available ? formatKr(item.priceOre) : 'Udsolgt'}
                {rejected ? ' · kan ikke bestilles – fjern den' : ''}
              </Text>
            </View>
            {item.available || q > 0 ? (
              <Stepper
                label={item.name}
                value={q}
                canAdd={item.available && total < MAX_QUANTITY}
                onChange={(v) => onChange(item.productId, v)}
              />
            ) : null}
          </View>
        );
      })}
      <View style={styles.summary}>
        <Text style={styles.summaryText}>
          {total} stk. · {formatKr(sum)}
        </Text>
        {total >= MAX_QUANTITY ? (
          <Text style={styles.hint}>Højst {MAX_QUANTITY} stk. pr. bestilling.</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
  },
  rowDisabled: { opacity: 0.55, backgroundColor: '#F1F3F5' },
  rowRejected: { borderColor: '#B3261E', borderWidth: 2 },
  name: { fontSize: 17, fontWeight: '700', color: colors.text },
  desc: { fontSize: 14, color: colors.muted, marginTop: 2 },
  price: { fontSize: 16, fontWeight: '600', color: colors.primary, marginTop: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: { opacity: 0.3 },
  stepText: { color: colors.white, fontSize: 24, fontWeight: '700', lineHeight: 26 },
  qty: { minWidth: 28, textAlign: 'center', fontSize: 18, fontWeight: '700', color: colors.text },
  summary: { alignItems: 'flex-end', marginVertical: 8 },
  summaryText: { fontSize: 20, fontWeight: '800', color: colors.text },
  hint: { fontSize: 14, color: colors.muted },
});
