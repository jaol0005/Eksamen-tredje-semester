// Fælles byggeklodser til admins stamdatasider (FR-026, FR-025): kort, status og en hook, der
// henter en liste og kører handlinger med fejlvisning. Ingen rapporter eller dashboards (FR-028).
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, colors } from './ui';

export function Card({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <View style={[styles.card, muted && styles.cardMuted]}>{children}</View>;
}

export function CardTitle({ children }: { children: ReactNode }) {
  return <Text style={styles.cardTitle}>{children}</Text>;
}

export function Meta({ children }: { children: ReactNode }) {
  return <Text style={styles.meta}>{children}</Text>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={styles.section}>{children}</Text>;
}

export function ActiveBadge({ active }: { active: boolean }) {
  return (
    <Text style={[styles.badge, active ? styles.badgeOn : styles.badgeOff]}>
      {active ? 'Aktiv' : 'Deaktiveret'}
    </Text>
  );
}

export function Notice({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <Text accessibilityRole="alert" style={styles.notice}>
      {text}
    </Text>
  );
}

export function BackToAdmin() {
  const router = useRouter();
  return (
    <View style={{ marginTop: 20 }}>
      <Button
        title="Tilbage til admin"
        variant="secondary"
        onPress={() => router.replace('/admin')}
      />
    </View>
  );
}

/**
 * Henter data og kører handlinger. `run` viser en besked bagefter og henter listen igen.
 */
export function useAdminData<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await load());
    } catch (err) {
      setError(err);
    }
  }, [load]);

  useEffect(() => {
    let active = true;
    load()
      .then((d) => {
        if (active) setData(d);
      })
      .catch((err) => {
        if (active) setError(err);
      });
    return () => {
      active = false;
    };
  }, [load]);

  const run = useCallback(
    async (key: string, action: () => Promise<unknown>, message?: string) => {
      setBusy(key);
      setError(null);
      setNotice(null);
      try {
        await action();
        await reload();
        if (message) setNotice(message);
        return true;
      } catch (err) {
        setError(err);
        return false;
      } finally {
        setBusy(null);
      }
    },
    [reload],
  );

  return { data, error, notice, busy, run };
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  cardMuted: { backgroundColor: '#F1F3F5' },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  meta: { fontSize: 15, color: colors.muted, marginTop: 2 },
  section: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: 16, marginBottom: 8 },
  badge: {
    alignSelf: 'flex-start',
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 6,
  },
  badgeOn: { backgroundColor: '#E7F4EA', color: '#1E5631' },
  badgeOff: { backgroundColor: '#ECEFF3', color: '#4A5563' },
  notice: {
    fontSize: 16,
    color: '#1E5631',
    backgroundColor: '#E7F4EA',
    borderRadius: 8,
    padding: 12,
    marginVertical: 8,
  },
});
