// Baggrunden på betalingsskærmen: dagens farve med et mønster af dagens symbol, der glider
// langsomt diagonalt. Bevægelsen gør skærmen let at skelne fra et skærmbillede (FR-019, FR-020,
// C3). Animationen kører med react-native-reanimated.
import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { DaySymbol } from './symbols';
import type { SymbolName } from './symbols';

const TILE = 88;
const ICON = 34;
// Mønsteret gentager sig efter 2 felter (hver anden række er forskudt et halvt felt), så det
// flyttes 2 felter pr. runde og starter forfra uden spring.
const PERIOD = TILE * 2;
const ROUND_MS = 36_000;

export function DailyThemeBackground({ color, symbol }: { color: string; symbol: SymbolName }) {
  const { width, height } = useWindowDimensions();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: ROUND_MS, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(progress);
  }, [progress]);

  const moving = useAnimatedStyle(() => ({
    transform: [{ translateX: -progress.value * PERIOD }, { translateY: -progress.value * PERIOD }],
  }));

  const cols = Math.ceil(width / TILE) + 3;
  const rows = Math.ceil(height / TILE) + 3;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: color }]}
    >
      <Animated.View style={[styles.grid, moving]}>
        {Array.from({ length: rows }, (_, r) => (
          <View key={r} style={[styles.row, r % 2 === 1 && { marginLeft: TILE / 2 }]}>
            {Array.from({ length: cols }, (_, c) => (
              <View key={c} style={styles.tile}>
                <DaySymbol name={symbol} size={ICON} decorative style={styles.icon} />
              </View>
            ))}
          </View>
        ))}
      </Animated.View>
      {/* Et blødt lag midt på skærmen, så teksten står klart på mønsteret. */}
      <View style={[StyleSheet.absoluteFill, styles.veil, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  grid: { position: 'absolute', top: 0, left: 0 },
  row: { flexDirection: 'row' },
  tile: { width: TILE, height: TILE, alignItems: 'center', justifyContent: 'center' },
  icon: { opacity: 0.16 },
  veil: { opacity: 0.25 },
});
