// Gæster som tilkøb til medarbejderens frokost (feedback 11/12): eksterne gæster har ikke login,
// så medarbejderen vælger antallet og betaler gæsteprisen for hver.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatKr } from '../lib/format';
import { colors, radius, space } from '../ui/theme';
import { P } from '../ui';

type Props = { value: number; max: number; unitPriceOre: number; onChange: (n: number) => void };

export function GuestCounter({ value, max, unitPriceOre, onChange }: Props) {
  const step = (d: number) => onChange(Math.min(max, Math.max(0, value + d)));
  return (
    <View style={styles.box}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>Tag gæster med</Text>
        <P muted>
          {formatKr(unitPriceOre)} pr. gæst · højst {max}
        </P>
      </View>
      <View style={styles.counter}>
        <Btn label="−" a11y="Én gæst færre" disabled={value === 0} onPress={() => step(-1)} />
        <Text style={styles.value} accessibilityLabel={`${value} gæster`}>
          {value}
        </Text>
        <Btn label="+" a11y="Én gæst mere" disabled={value >= max} onPress={() => step(1)} />
      </View>
    </View>
  );
}

function Btn({ label, a11y, disabled, onPress }: { label: string; a11y: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={disabled}
      onPress={onPress}
      style={[styles.btn, disabled && { opacity: 0.35 }]}
    >
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
  },
  label: { fontSize: 17, fontWeight: '700', color: colors.text },
  counter: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  btn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: colors.primaryText, fontSize: 26, fontWeight: '800', lineHeight: 28 },
  value: { fontSize: 26, fontWeight: '800', minWidth: 28, textAlign: 'center', color: colors.text },
});
