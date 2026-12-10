// Admins startside med links til stamdata og gæstetyper (FR-026, FR-027). Ingen rapporter eller
// dashboards i appen; ledelsen bruger Tableau (FR-028).
import { useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../src/auth/AuthContext';
import { Button, Screen, colors } from '../../src/components/ui';

const LINKS: { href: Href; title: string; text: string }[] = [
  { href: '/guest-types', title: 'Gæstetyper', text: 'Bekræft eller fjern intern gæstetype' },
  { href: '/products', title: 'Produkter og priser', text: 'Priser og prishistorik' },
  { href: '/hubs', title: "HUB'er", text: "Opret, omdøb og deaktivér HUB'er" },
  { href: '/sales-points', title: 'Salgssteder', text: 'Navne, kassenavne og deaktivering' },
  { href: '/tenants', title: 'Lejere', text: 'Lejere og deres maildomæner' },
  {
    href: '/admin/takeaway',
    title: 'Takeaway',
    text: 'Afhentningstider, retter og lukkedage pr. salgssted',
  },
];

export default function AdminHome() {
  const { user, logout } = useAuth();
  const router = useRouter();
  return (
    <Screen title="Admin">
      <Text style={styles.intro}>Hej {user?.name}.</Text>
      <View style={styles.list}>
        {LINKS.map((link) => (
          <Pressable
            key={link.title}
            accessibilityRole="link"
            onPress={() => router.push(link.href)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <Text style={styles.title}>{link.title}</Text>
            <Text style={styles.text}>{link.text}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ marginTop: 20 }}>
        <Button title="Log ud" variant="secondary" onPress={logout} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: 17, color: colors.text, marginBottom: 12 },
  list: { gap: 10 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  pressed: { backgroundColor: '#EEF3F9' },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, color: colors.muted, marginTop: 2 },
});
