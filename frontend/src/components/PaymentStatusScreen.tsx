// Fuldskærm for en betaling, der ikke er godkendt (feedback 2026-12-10): gul med 😐, når
// betalingen afventer eller ikke er registreret, og rød med 😠, når den er afvist eller
// annulleret. Rolig animation i baggrunden, så kokkene ikke forstyrres, og stor tekst med
// næste skridt. Knapperne (fx "Prøv igen") gives som children.
import type { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DailyThemeBackground } from './DailyThemeBackground';

export type PaymentMood = 'pending' | 'declined' | 'expired';

const MOODS: Record<PaymentMood, { color: string; text: string; emoji: string; title: string }> = {
  pending: {
    color: '#F2C230',
    text: '#1A1A1A',
    emoji: '😐',
    title: 'Betalingen er ikke registreret endnu',
  },
  declined: { color: '#C62828', text: '#FFFFFF', emoji: '😠', title: 'Betalingen blev afvist' },
  expired: {
    color: '#F2C230',
    text: '#1A1A1A',
    emoji: '😐',
    title: 'Betalingen gælder ikke længere',
  },
};

export function PaymentStatusScreen({
  mood,
  title,
  message,
  details,
  busy,
  children,
}: {
  mood: PaymentMood;
  /** Overskrift; standard efter tilstanden. */
  title?: string;
  message?: string | null;
  /** Fx "Frokost – Kantinen · 61,90 kr." */
  details?: string | null;
  /** Viser en spinner (fx mens betalingen afventer bekræftelse). */
  busy?: boolean;
  children?: ReactNode;
}) {
  const m = MOODS[mood];
  return (
    <View style={styles.screen} accessibilityRole="alert">
      <DailyThemeBackground color={m.color} emoji={m.emoji} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.content}>
          <Text style={styles.emoji} aria-hidden>
            {m.emoji}
          </Text>
          <Text style={[styles.title, { color: m.text }]}>{title ?? m.title}</Text>
          {details ? <Text style={[styles.details, { color: m.text }]}>{details}</Text> : null}
          {message ? <Text style={[styles.message, { color: m.text }]}>{message}</Text> : null}
          {busy ? (
            <ActivityIndicator size="large" color={m.text} style={{ marginVertical: 16 }} />
          ) : null}
          <View style={styles.actions}>{children}</View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, minHeight: '100%', overflow: 'hidden' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  content: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 24,
    padding: 24,
  },
  emoji: { fontSize: 96, marginBottom: 8 },
  title: { fontSize: 28, fontWeight: '800', textAlign: 'center' },
  details: { fontSize: 18, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  message: { fontSize: 17, textAlign: 'center', marginTop: 12, lineHeight: 24 },
  actions: { alignSelf: 'stretch', marginTop: 20 },
});
