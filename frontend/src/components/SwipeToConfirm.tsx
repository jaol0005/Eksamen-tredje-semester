// "Swipe for at betale" til den simulerede MobilePay (FR-017a, R15). onConfirm kaldes først, når
// skyderen er trukket helt ud; slipper gæsten før, glider den tilbage.
import { useMemo, useState } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

const KNOB = 56;

export function SwipeToConfirm({
  label = 'Swipe for at betale',
  onConfirm,
  disabled,
}: {
  label?: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const [x] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  const [done, setDone] = useState(false);
  const max = Math.max(0, width - KNOB - 8);

  const locked = done || !!disabled;

  // Gestus-handleren bygges ud fra de aktuelle værdier (bredde, lås og onConfirm).
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !locked,
        onMoveShouldSetPanResponder: () => !locked,
        onPanResponderMove: (_e, g) => {
          x.setValue(Math.min(Math.max(0, g.dx), max));
        },
        onPanResponderRelease: (_e, g) => {
          if (max > 0 && g.dx >= max - 4) {
            x.setValue(max);
            setDone(true);
            onConfirm();
          } else {
            Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
        },
      }),
    [x, max, locked, onConfirm],
  );

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityHint="Træk knappen helt til højre for at godkende betalingen"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, (disabled || done) && styles.trackDone]}
    >
      <Text style={styles.label}>{done ? 'Godkendt' : label}</Text>
      <Animated.View
        {...responder.panHandlers}
        style={[styles.knob, { transform: [{ translateX: x }] }]}
      >
        <Text style={styles.arrow}>›</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: KNOB + 8,
    borderRadius: (KNOB + 8) / 2,
    backgroundColor: '#5A78FF',
    justifyContent: 'center',
    padding: 4,
    marginVertical: 12,
    userSelect: 'none',
  },
  trackDone: { opacity: 0.7 },
  label: {
    position: 'absolute',
    alignSelf: 'center',
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: { fontSize: 32, color: '#5A78FF', fontWeight: '700', marginTop: -4 },
});
