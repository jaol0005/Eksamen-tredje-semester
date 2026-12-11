// Betalingsskærmen, som gæsten viser ved kassen (FR-010, FR-013–FR-015, C3).
// Fuld skærm, "Testbetaling", stor dato, HUB og salgssted, ur med sekunder og en ring, hvor man rører
// skærmen. Læsbar på afstand: store, fede tal på dagens baggrund.
// Efter feedback 11/12: billetten gælder hele dagen, og antal gæster står stort, så kassen kan tælle personer.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import type { Receipt } from '../api/types';
import { capitalize, formatDanishDate, formatDanishTime } from '../lib/format';
import { DailyThemePattern, glyphFor } from './DailyThemePattern';

type Ring = { id: number; x: number; y: number; anim: Animated.Value };

export function PaymentScreen({ receipt, onClose }: { receipt: Receipt; onClose: () => void }) {
  const [now, setNow] = useState(() => new Date());
  const [rings, setRings] = useState<Ring[]>([]);
  const nextId = useRef(0);
  const [, accentFg, accent] = receipt.theme.colors;
  const guests = receipt.guestCount ?? 0;
  const persons = guests > 0 ? `1 + ${guests} ${guests === 1 ? 'gæst' : 'gæster'}` : '1 person';

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const touch = (e: GestureResponderEvent) => {
    const { locationX: x, locationY: y } = e.nativeEvent;
    const ring: Ring = { id: nextId.current++, x, y, anim: new Animated.Value(0) };
    setRings((r) => [...r.slice(-4), ring]);
    Animated.timing(ring.anim, { toValue: 1, duration: 900, useNativeDriver: false }).start(() =>
      setRings((r) => r.filter((x) => x.id !== ring.id)),
    );
  };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityLabel="Betalingsskærm">
      <DailyThemePattern theme={receipt.theme} />
      <Pressable style={StyleSheet.absoluteFill} onPressIn={touch} accessibilityLabel="Rør skærmen for at vise en ring">
        <View style={styles.content} pointerEvents="none">
          <View style={[styles.testBadge, { backgroundColor: accent }]}>
            <Text style={styles.testText}>{receipt.label.toUpperCase()}</Text>
          </View>
          <Text style={styles.paid}>Betalt</Text>
          <Text style={styles.date}>{capitalize(formatDanishDate(receipt.serviceDate))}</Text>
          <Text style={styles.clock} accessibilityLabel={`Klokken ${formatDanishTime(now, true)}`}>
            {formatDanishTime(now, true)}
          </Text>
          <View style={styles.panel}>
            <Text style={styles.place}>
              {receipt.hub} · {receipt.outlet}
            </Text>
            <Text style={styles.product}>{receipt.productName}</Text>
            <Text style={styles.persons} accessibilityLabel={`Gælder for ${persons}`}>
              {persons}
            </Text>
            <Text style={styles.small}>Betalt kl. {formatDanishTime(receipt.paidAt)} · gælder hele dagen</Text>
          </View>
          <Text style={[styles.symbol, { color: accent }]}>{glyphFor(receipt.theme.symbol)}</Text>
        </View>
        {rings.map((r) => (
          <Animated.View
            key={r.id}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: r.x - 60,
              top: r.y - 60,
              width: 120,
              height: 120,
              borderRadius: 60,
              borderWidth: 6,
              borderColor: accentFg,
              opacity: r.anim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
              transform: [{ scale: r.anim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 2.2] }) }],
            }}
          />
        ))}
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
        <Text style={styles.closeText}>Luk</Text>
      </Pressable>
    </View>
  );
}

const shadow = { textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6 };

const styles = StyleSheet.create({
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  testBadge: { paddingHorizontal: 18, paddingVertical: 6, borderRadius: 999 },
  testText: { color: '#000', fontWeight: '900', fontSize: 18, letterSpacing: 2 },
  paid: { color: '#fff', fontSize: 40, fontWeight: '900', ...shadow },
  date: { color: '#fff', fontSize: 34, fontWeight: '800', textAlign: 'center', ...shadow },
  clock: { color: '#fff', fontSize: 72, fontWeight: '900', fontVariant: ['tabular-nums'], ...shadow },
  panel: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 4,
  },
  place: { color: '#fff', fontSize: 26, fontWeight: '800' },
  product: { color: '#fff', fontSize: 20, fontWeight: '600' },
  persons: { color: '#fff', fontSize: 30, fontWeight: '900' },
  small: { color: '#fff', fontSize: 16 },
  symbol: { fontSize: 64, ...shadow },
  close: {
    position: 'absolute',
    top: 16,
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  closeText: { color: '#fff', fontSize: 18, fontWeight: '700' },
});
