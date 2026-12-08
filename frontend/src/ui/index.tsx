// Små, genbrugelige byggeklodser til skærmene (knapper, kort, felter, beskeder).
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { colors, radius, space } from './theme';

export function Screen({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2 }}>
      <View style={{ width: '100%', maxWidth: wide ? 1200 : 640, alignSelf: 'center', gap: space.lg }}>{children}</View>
    </ScrollView>
  );
}

export function Title({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <View style={{ gap: space.xs }}>
      <Text accessibilityRole="header" style={styles.title}>
        {children}
      </Text>
      {sub ? <Text style={styles.muted}>{sub}</Text> : null}
    </View>
  );
}

export function H2({ children }: { children: React.ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.h2}>
      {children}
    </Text>
  );
}

export function P({ children, muted = false, style }: { children: React.ReactNode; muted?: boolean; style?: object }) {
  return <Text style={[muted ? styles.muted : styles.body, style]}>{children}</Text>;
}

export function Step({ current, total, label }: { current: number; total: number; label: string }) {
  return (
    <Text style={styles.step}>
      Trin {current} af {total} · {label}
    </Text>
  );
}

type ButtonProps = {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  big?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
};

export function Button({ title, onPress, variant = 'primary', disabled, loading, big, style, accessibilityLabel }: ButtonProps) {
  const isDisabled = disabled || loading;
  const v = buttonVariants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        big && { paddingVertical: space.lg, minHeight: 56 },
        { backgroundColor: v.bg, borderColor: v.border },
        pressed && { opacity: 0.85 },
        isDisabled && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <Text style={[styles.buttonText, { color: v.fg }, big && { fontSize: 18 }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const buttonVariants = {
  primary: { bg: colors.primary, fg: colors.primaryText, border: colors.primary },
  secondary: { bg: colors.surface, fg: colors.primary, border: colors.primary },
  danger: { bg: colors.danger, fg: '#fff', border: colors.danger },
  ghost: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
};

export function Card({ children, style, accent }: { children: React.ReactNode; style?: ViewStyle; accent?: string }) {
  return <View style={[styles.card, accent ? { borderLeftWidth: 6, borderLeftColor: accent } : null, style]}>{children}</View>;
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, error ? { borderColor: colors.danger } : null]}
        {...props}
      />
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
    </View>
  );
}

type Tone = 'error' | 'success' | 'warning' | 'info';
const tones: Record<Tone, { bg: string; fg: string }> = {
  error: { bg: colors.dangerBg, fg: colors.danger },
  success: { bg: colors.successBg, fg: colors.success },
  warning: { bg: colors.warningBg, fg: colors.warning },
  info: { bg: colors.infoBg, fg: colors.info },
};

export function Notice({ tone = 'info', children }: { tone?: Tone; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <View accessibilityRole={tone === 'error' ? 'alert' : undefined} style={[styles.notice, { backgroundColor: tones[tone].bg }]}>
      <Text style={{ color: tones[tone].fg, fontSize: 16 }}>{children}</Text>
    </View>
  );
}

export function Loading({ label = 'Henter…' }: { label?: string }) {
  return (
    <View style={{ padding: space.xl, alignItems: 'center', gap: space.sm }}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

/** Valg mellem få muligheder som store "chips" (fx HUB, salgssted, dag, tidspunkt). */
export function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; hint?: string }[];
  value: T | undefined;
  onChange: (v: T) => void;
  label?: string;
}) {
  return (
    <View style={{ gap: space.xs }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChange(o.value)}
              style={[styles.chip, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}
            >
              <Text style={{ color: selected ? colors.primaryText : colors.text, fontWeight: '600', fontSize: 16 }}>{o.label}</Text>
              {o.hint ? <Text style={{ color: selected ? colors.primaryText : colors.muted, fontSize: 13 }}>{o.hint}</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Badge({ label, tone = 'info' }: { label: string; tone?: Tone | 'neutral' }) {
  const t = tone === 'neutral' ? { bg: '#ECE8DF', fg: colors.text } : tones[tone];
  return (
    <View
      style={{ backgroundColor: t.bg, paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.sm, alignSelf: 'flex-start' }}
    >
      <Text style={{ color: t.fg, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }, style]}>{children}</View>;
}

export const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  h2: { fontSize: 20, fontWeight: '700', color: colors.text },
  body: { fontSize: 16, color: colors.text, lineHeight: 22 },
  muted: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  label: { fontSize: 15, fontWeight: '600', color: colors.text },
  step: { fontSize: 14, fontWeight: '700', color: colors.accent, textTransform: 'uppercase', letterSpacing: 0.5 },
  button: {
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  buttonText: { fontSize: 16, fontWeight: '700' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    fontSize: 16,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  notice: { padding: space.md, borderRadius: radius.md },
  chip: {
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: 48,
    justifyContent: 'center',
  },
});
