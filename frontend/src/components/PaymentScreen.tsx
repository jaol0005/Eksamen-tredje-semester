// Betalingsskærmen, som gæsten viser ved buffeten (FR-018–FR-020, US2 scenarie 1 og 2).
// Fuld skærm i dagens farve: "Testbetaling" (og "Simuleret"), ugedag og dato med stor tekst,
// salgssted og HUB, dagens symbol stort, et mønster i bevægelse, et ur med sekunder og en synlig
// ringeffekt ved berøring. Teksten er stor og hvid på farver med kontrast ≥ 4.5:1, så den kan
// læses på en armslængdes afstand.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { Receipt } from '../api/lunch';
import { danishClock, formatDanishLongDate, msUntilDanishMidnight } from '../lib/danish-time';
import { DailyThemeBackground } from './DailyThemeBackground';
import { DaySymbol } from './symbols';

const RIPPLE_MS = 900;
const RIPPLE_SIZE = 180;

type Ripple = { id: number; x: number; y: number };

function RippleRing({ x, y }: { x: number; y: number }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, { duration: RIPPLE_MS, easing: Easing.out(Easing.cubic) });
  }, [progress]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.85 * (1 - progress.value),
    transform: [{ scale: 0.15 + progress.value * 2.4 }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.ripple, { left: x - RIPPLE_SIZE / 2, top: y - RIPPLE_SIZE / 2 }, style]}
    />
  );
}

/** Godkendt-farven (feedback 2026-12-10): grøn med glade smileys. Dagens farve og symbol vises i
 * cirklen i midten, så skærmen stadig skifter fra dag til dag (FR-019). */
export const APPROVED_COLOR = '#1E7B3C';

/** Nedtælling til kl. 23.59.59 dansk tid, hvor betalingen holder op med at gælde (FR-021). */
function Countdown() {
  const [ms, setMs] = useState(() => msUntilDanishMidnight());
  useEffect(() => {
    const id = setInterval(() => setMs(msUntilDanishMidnight()), 1000);
    return () => clearInterval(id);
  }, []);
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    <Text style={styles.countdown} accessibilityLabel={`Gyldig i ${h} timer og ${m} minutter mere`}>
      Gyldig i dag · {h} t {pad(m)} min {pad(sec)} s tilbage
    </Text>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <Text style={styles.clock} accessibilityLabel={`Klokken ${danishClock(now)}`}>
      {danishClock(now)}
    </Text>
  );
}

export function PaymentScreen({ receipt, onClose }: { receipt: Receipt; onClose: () => void }) {
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const nextId = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const touch = useCallback((e: GestureResponderEvent) => {
    const { pageX, pageY, locationX, locationY } = e.nativeEvent;
    const id = nextId.current++;
    setRipples((r) => [...r.slice(-5), { id, x: pageX ?? locationX, y: pageY ?? locationY }]);
    timers.current.push(
      setTimeout(() => setRipples((r) => r.filter((ripple) => ripple.id !== id)), RIPPLE_MS),
    );
  }, []);

  const { theme } = receipt;

  return (
    <Pressable
      onPressIn={touch}
      style={styles.screen}
      accessibilityLabel={`Betalingsskærm. ${receipt.label}. ${receipt.weekday ?? ''} ${formatDanishLongDate(receipt.serviceDate)}. ${receipt.productName}, ${receipt.salesPoint}, ${receipt.hub}.`}
    >
      <DailyThemeBackground color={APPROVED_COLOR} symbol={theme.symbol} emoji="😊" />

      <View style={styles.content} pointerEvents="box-none">
        <View style={styles.top}>
          <View style={styles.badges}>
            <Text style={styles.badge}>{receipt.label}</Text>
            {receipt.channelLabel ? (
              <Text style={[styles.badge, styles.badgeOutline]}>{receipt.channelLabel}</Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Luk betalingsskærmen"
            onPress={onClose}
            hitSlop={12}
            style={({ pressed }) => [styles.close, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.closeText}>Luk</Text>
          </Pressable>
        </View>

        <View style={styles.middle} pointerEvents="none">
          <Text style={styles.weekday}>{receipt.weekday}</Text>
          <Text style={styles.date}>{formatDanishLongDate(receipt.serviceDate)}</Text>
          <View style={[styles.symbolCircle, { backgroundColor: theme.color }]}>
            <DaySymbol name={theme.symbol} size={130} />
          </View>
          <Text style={styles.place}>
            {receipt.productName} – {receipt.salesPoint}
          </Text>
          <Text style={styles.hub}>{receipt.hub}</Text>
        </View>

        <View style={styles.bottom} pointerEvents="none">
          <Text style={styles.approved}>😊 Betaling godkendt</Text>
          <Clock />
          <Countdown />
          <Text style={styles.hint}>Rør ved skærmen – den reagerer</Text>
        </View>
      </View>

      {ripples.map((r) => (
        <RippleRing key={r.id} x={r.x} y={r.y} />
      ))}
    </Pressable>
  );
}

const shadow = {
  textShadowColor: 'rgba(0,0,0,0.35)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 3,
};

const styles = StyleSheet.create({
  screen: { flex: 1, minHeight: '100%', overflow: 'hidden' },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    justifyContent: 'space-between',
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flexShrink: 1 },
  badge: {
    backgroundColor: '#FFFFFF',
    color: '#1A1A1A',
    fontSize: 20,
    fontWeight: '800',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  badgeOutline: {
    backgroundColor: 'transparent',
    color: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  close: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.25)',
    marginLeft: 8,
  },
  closeText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  middle: { alignItems: 'center' },
  weekday: { color: '#FFFFFF', fontSize: 56, fontWeight: '800', ...shadow },
  date: { color: '#FFFFFF', fontSize: 30, fontWeight: '700', marginTop: 2, ...shadow },
  symbolCircle: {
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 6,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 22,
  },
  approved: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginBottom: 2, ...shadow },
  countdown: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', marginTop: 2, ...shadow },
  place: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
    ...shadow,
  },
  hub: { color: '#FFFFFF', fontSize: 24, fontWeight: '600', marginTop: 4, ...shadow },
  bottom: { alignItems: 'center' },
  clock: {
    color: '#FFFFFF',
    fontSize: 52,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    ...shadow,
  },
  hint: { color: '#FFFFFF', fontSize: 15, opacity: 0.9, marginTop: 4 },
  ripple: {
    position: 'absolute',
    width: RIPPLE_SIZE,
    height: RIPPLE_SIZE,
    borderRadius: RIPPLE_SIZE / 2,
    borderWidth: 6,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
});
