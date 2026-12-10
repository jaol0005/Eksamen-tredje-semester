// Valg af afhentning: HUB, salgssted, dag og tidspunkt fra serverens liste (FR-005, FR-006).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PickupOptions } from '../../api/takeaway';
import { colors } from '../ui';

export type PickupChoice = { salesPointId: string; pickupDate: string; pickupAt: string };

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

export function PickupPicker({
  options,
  value,
  onChange,
}: {
  options: PickupOptions;
  value: PickupChoice | null;
  onChange: (choice: PickupChoice) => void;
}) {
  const salesPoints = options.hubs.flatMap((h) =>
    h.salesPoints.map((sp) => ({ ...sp, hubCode: h.hub.code })),
  );
  const current =
    salesPoints.find((sp) => sp.salesPoint.id === value?.salesPointId) ?? salesPoints[0];
  const day = current?.days.find((d) => d.date === value?.pickupDate) ?? current?.days[0];

  if (!current) return <Text style={styles.empty}>Der kan ikke bestilles takeaway lige nu.</Text>;

  return (
    <View>
      <Text style={styles.label}>Sted</Text>
      <View style={styles.row}>
        {salesPoints.map((sp) => (
          <Chip
            key={sp.salesPoint.id}
            label={`${sp.hubCode} ${sp.salesPoint.name}`}
            selected={sp.salesPoint.id === current.salesPoint.id}
            onPress={() => {
              const d = sp.days[0];
              if (d)
                onChange({
                  salesPointId: sp.salesPoint.id,
                  pickupDate: d.date,
                  pickupAt: d.slots[0].pickupAt,
                });
            }}
          />
        ))}
      </View>
      <Text style={styles.label}>Dag</Text>
      <View style={styles.row}>
        {current.days.map((d) => (
          <Chip
            key={d.date}
            label={`${d.weekday} ${Number(d.date.slice(8))}/${Number(d.date.slice(5, 7))}`}
            selected={d.date === day?.date}
            onPress={() =>
              onChange({
                salesPointId: current.salesPoint.id,
                pickupDate: d.date,
                pickupAt: d.slots[0].pickupAt,
              })
            }
          />
        ))}
      </View>
      <Text style={styles.label}>Tidspunkt</Text>
      <View style={styles.row}>
        {day?.slots.map((s) => (
          <Chip
            key={s.pickupAt}
            label={s.timeLocal.replace(':', '.')}
            selected={s.pickupAt === value?.pickupAt}
            onPress={() =>
              onChange({
                salesPointId: current.salesPoint.id,
                pickupDate: day.date,
                pickupAt: s.pickupAt,
              })
            }
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 10, marginBottom: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.primary },
  chipText: { fontSize: 15, fontWeight: '600', color: colors.primary },
  chipTextOn: { color: colors.white },
  empty: { fontSize: 16, color: colors.muted },
});
