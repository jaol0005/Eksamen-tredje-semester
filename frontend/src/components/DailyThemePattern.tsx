// Animeret mønster i dagens farver og symbol (FR-013–FR-015, C3). Farver, symbol og placering kommer fra
// serverens dagstema, så et skærmbillede fra en anden dag ser tydeligt anderledes ud. Bevægelsen gør det
// svært at bruge et stillbillede.
import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import type { Theme } from '../api/types';
import { seededRandom } from '../lib/random';

// Symbolnavne fra backend (lib/daily-theme.js) → tegn. ︎ beder om tekstvisning, så farven kan styres.
const GLYPHS: Record<string, string> = {
  star: '★',
  leaf: '❦',
  wave: '≋',
  sun: '☀︎',
  moon: '☾',
  heart: '♥︎',
  diamond: '◆',
  flower: '✿',
  bolt: 'ϟ',
  cloud: '☁︎',
  drop: '⬮',
  flame: '♨︎',
  tree: '♣︎',
  fish: '∝',
  bird: 'ᨏ',
  anchor: '⚓︎',
  crown: '♛',
  key: '⚷',
  bell: '♫',
  snowflake: '❄︎',
  apple: '❍',
  cup: '☕︎',
  feather: '✒︎',
  shell: '꩜',
};

export function glyphFor(symbol: string): string {
  return GLYPHS[symbol] ?? '★';
}

const COUNT = 28;

export function DailyThemePattern({ theme, children }: { theme: Theme; children?: React.ReactNode }) {
  const [bg, pattern, accent] = theme.colors;
  const glyph = glyphFor(theme.symbol);
  const [drift] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));

  const items = useMemo(() => {
    const rnd = seededRandom(theme.patternSeed);
    return Array.from({ length: COUNT }, (_, i) => ({
      key: i,
      left: `${Math.round(rnd() * 92)}%` as const,
      top: `${Math.round(rnd() * 92)}%` as const,
      size: 18 + Math.round(rnd() * 34),
      rotate: `${Math.round(rnd() * 360)}deg`,
      useAccent: rnd() < 0.25,
      direction: rnd() < 0.5 ? -1 : 1,
    }));
  }, [theme.patternSeed]);

  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        Animated.timing(drift, { toValue: 0, duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      ]),
    );
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1200, useNativeDriver: false }),
        Animated.timing(pulse, { toValue: 0, duration: 1200, useNativeDriver: false }),
      ]),
    );
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [drift, pulse]);

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: bg, overflow: 'hidden' }]} accessibilityLabel="Dagens mønster">
      {items.map((it) => {
        const translate = drift.interpolate({ inputRange: [0, 1], outputRange: [0, 24 * it.direction] });
        const opacity = it.useAccent ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) : 0.55;
        return (
          <Animated.Text
            key={it.key}
            style={{
              position: 'absolute',
              left: it.left,
              top: it.top,
              fontSize: it.size,
              color: it.useAccent ? accent : pattern,
              opacity,
              transform: [{ translateX: translate }, { translateY: translate }, { rotate: it.rotate }],
            }}
          >
            {glyph}
          </Animated.Text>
        );
      })}
      {children}
    </View>
  );
}

/** Lille prøve på dagens udtryk, fx på ordrebekræftelsen. */
export function DailyThemeBadge({ theme }: { theme: Theme }) {
  return (
    <View style={{ height: 120, borderRadius: 16, overflow: 'hidden' }}>
      <DailyThemePattern theme={theme}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 56, color: theme.colors[2] }}>{glyphFor(theme.symbol)}</Text>
        </View>
      </DailyThemePattern>
    </View>
  );
}
