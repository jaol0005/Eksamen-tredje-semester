// Opret gæsteprofil med navn, mail, adgangskode og standard-HUB (FR-001, FR-002).
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '../../src/api/client';
import type { Schemas } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthContext';
import { ErrorMessage } from '../../src/components/ErrorMessage';
import { Button, Field, Screen, colors } from '../../src/components/ui';

type Hub = Schemas['Hub'];

export default function Register() {
  const { register } = useAuth();
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [hubError, setHubError] = useState<unknown>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [defaultHubId, setDefaultHubId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    api<Hub[]>('GET', '/hubs', { auth: false }).then(setHubs).catch(setHubError);
  }, []);

  async function submit() {
    if (!defaultHubId) return;
    setBusy(true);
    setError(null);
    try {
      await register({ name: name.trim(), email: email.trim(), password, defaultHubId });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const tooShort = password.length > 0 && password.length < 8;

  return (
    <Screen title="Opret profil">
      <Field label="Navn" value={name} onChangeText={setName} autoComplete="name" />
      <Field
        label="Mail"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
      <Field
        label="Adgangskode (mindst 8 tegn)"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
      />
      {tooShort ? <Text style={styles.hint}>Adgangskoden skal have mindst 8 tegn.</Text> : null}

      <Text style={styles.label}>Hvor spiser du normalt frokost?</Text>
      <ErrorMessage error={hubError} />
      <View accessibilityRole="radiogroup" style={styles.hubs}>
        {hubs.map((hub) => {
          const selected = hub.id === defaultHubId;
          const points = (hub.salesPoints ?? []).map((sp) => sp.name).join(', ');
          return (
            <Pressable
              key={hub.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setDefaultHubId(hub.id)}
              style={[styles.hub, selected && styles.hubSelected]}
            >
              <Text style={[styles.hubName, selected && styles.hubNameSelected]}>{hub.code}</Text>
              {points ? (
                <Text style={[styles.hubPoints, selected && styles.hubNameSelected]}>{points}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.hint}>Du kan altid skifte standard-HUB under din profil.</Text>

      <ErrorMessage error={error} />
      <Button
        title="Opret profil"
        onPress={submit}
        busy={busy}
        disabled={!name.trim() || !email.trim() || password.length < 8 || !defaultHubId}
      />
      <Text style={[styles.hint, { textAlign: 'center', marginTop: 16 }]}>
        Har du en profil?{' '}
        <Link href="/login" style={{ color: colors.primary, fontWeight: '600' }}>
          Log ind
        </Link>
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 16, color: colors.text, marginTop: 8, marginBottom: 8 },
  hint: { fontSize: 14, color: colors.muted, marginBottom: 8 },
  hubs: { gap: 8, marginBottom: 8 },
  hub: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 14,
  },
  hubSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  hubName: { fontSize: 18, fontWeight: '700', color: colors.text },
  hubPoints: { fontSize: 15, color: colors.muted, marginTop: 2 },
  hubNameSelected: { color: colors.white },
});
