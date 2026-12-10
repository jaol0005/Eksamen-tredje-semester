// Admin: takeaway pr. salgssted (fase 2 T056; FR-025, FR-026). Alle salgssteder pr. HUB med
// takeaway til eller fra. Adressen er /admin/takeaway, fordi /takeaway er gæstens side.
import { useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { listTakeawaySalesPoints } from '../../../../src/api/takeaway';
import { ActiveBadge, BackToAdmin, Notice, useAdminData } from '../../../../src/components/admin';
import { ErrorMessage } from '../../../../src/components/ErrorMessage';
import { Screen, colors } from '../../../../src/components/ui';

export default function AdminTakeaway() {
  const router = useRouter();
  const { data, error, notice } = useAdminData(listTakeawaySalesPoints);
  const hubs = [...new Set((data ?? []).map((s) => s.salesPoint.hubCode))];
  return (
    <Screen title="Takeaway">
      <Text style={styles.intro}>
        Vælg et salgssted for at slå takeaway til eller fra og sætte afhentningstider, retter og
        lukkedage. Retter og priser oprettes under &quot;Produkter og priser&quot;.
      </Text>
      <Notice text={notice} />
      <ErrorMessage error={error} />
      {!data ? <ActivityIndicator /> : null}
      {hubs.map((code) => (
        <View key={code} style={{ marginBottom: 12 }}>
          <Text style={styles.hub}>{code}</Text>
          {data
            ?.filter((s) => s.salesPoint.hubCode === code)
            .map((s) => (
              <Pressable
                key={s.salesPoint.id}
                accessibilityRole="link"
                onPress={() => router.push(`/admin/takeaway/${s.salesPoint.id}` as Href)}
                style={({ pressed }) => [styles.card, pressed && { backgroundColor: '#EEF3F9' }]}
              >
                <Text style={styles.name}>{s.salesPoint.name}</Text>
                <Text style={styles.meta}>
                  {s.enabled && s.settings
                    ? `Takeaway til · ${s.settings.windowStart.replace(':', '.')}–${s.settings.windowEnd.replace(':', '.')} · ${s.offeringProductIds.length} retter`
                    : 'Takeaway fra'}
                </Text>
                <ActiveBadge active={s.enabled} />
              </Pressable>
            ))}
        </View>
      ))}
      <BackToAdmin />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: 15, color: colors.muted, marginBottom: 12, lineHeight: 21 },
  hub: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 6 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
  },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
  meta: { fontSize: 15, color: colors.muted, marginTop: 2 },
});
