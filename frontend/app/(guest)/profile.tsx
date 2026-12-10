// Profil (FR-002, FR-005, FR-005a, FR-025): standard-HUB, "Jeg arbejder hos en lejer" med
// arbejdsmail og gæstetypens status. Den interne pris kræver en verificeret arbejdsmail fra en
// lejer eller admins bekræftelse; appen viser kun status, serveren afgør prisen.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { getHubs, guestTypeLabel, removeWorkEmail, setWorkEmail, updateMe } from '../../src/api/me';
import type { Hub } from '../../src/api/me';
import { useAuth } from '../../src/auth/AuthContext';
import { ErrorMessage } from '../../src/components/ErrorMessage';
import { HubPicker } from '../../src/components/HubPicker';
import { Button, Field, Screen, colors } from '../../src/components/ui';

export default function Profile() {
  const { user, refresh, logout } = useAuth();
  const router = useRouter();
  const [hubs, setHubs] = useState<Hub[] | null>(null);
  const [email, setEmail] = useState(user?.workEmail ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    getHubs().then(setHubs).catch(setError);
  }, []);

  if (!user) return null;

  async function run(key: string, action: () => Promise<unknown>, message?: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await action();
      await refresh();
      if (message) setNotice(message);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }

  const worksForTenant = user.declaredGuestType === 'internal';
  const internal = user.confirmedGuestType === 'internal';

  return (
    <Screen title="Profil">
      <Text style={styles.name}>{user.name}</Text>
      <Text style={styles.muted}>{user.email}</Text>

      <View style={[styles.status, internal && styles.statusInternal]}>
        <Text style={[styles.statusLabel, internal && styles.white]}>Gæstetype</Text>
        <Text style={[styles.statusValue, internal && styles.white]}>{guestTypeLabel(user)}</Text>
        <Text style={[styles.statusHint, internal && styles.white]}>
          {internal ? 'Du betaler den interne pris.' : 'Du betaler den eksterne pris.'}
        </Text>
      </View>

      <Text style={styles.section}>Historik</Text>
      <Button
        title="Mine køb (frokost)"
        variant="secondary"
        onPress={() => router.push('/purchases')}
      />
      <Button
        title="Mine takeaway-bestillinger"
        variant="secondary"
        onPress={() => router.push('/takeaway/orders')}
      />

      <Text style={styles.section}>Standard-HUB</Text>
      <Text style={styles.muted}>
        Forsiden viser altid din standard-HUB først. Spiser du et andet sted, vælger du HUB&apos;en på
        forsiden.
      </Text>
      {!user.defaultHubId ? (
        <Text style={styles.warning}>Vælg den HUB, hvor du normalt spiser frokost.</Text>
      ) : null}
      {hubs ? (
        <HubPicker
          hubs={hubs}
          value={user.defaultHubId ?? null}
          disabled={busy !== null}
          onChange={(hubId) =>
            run('hub', () => updateMe({ defaultHubId: hubId }), 'Standard-HUB er gemt.')
          }
        />
      ) : (
        <ActivityIndicator />
      )}

      <Text style={styles.section}>Arbejde</Text>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: worksForTenant, disabled: busy !== null }}
        disabled={busy !== null}
        onPress={() =>
          run('declared', () =>
            updateMe({ declaredGuestType: worksForTenant ? 'external' : 'internal' }),
          )
        }
        style={styles.checkRow}
      >
        <View style={[styles.checkbox, worksForTenant && styles.checkboxOn]}>
          {worksForTenant ? <Text style={styles.checkmark}>✓</Text> : null}
        </View>
        <Text style={styles.checkLabel}>Jeg arbejder hos en lejer</Text>
      </Pressable>

      {worksForTenant || user.workEmail ? (
        <View style={styles.workBox}>
          <Text style={styles.muted}>
            Skriv din arbejdsmail. Vi sender et link, der virker i 24 timer. Hører mailen til en
            lejer, får du den interne pris fra dit næste køb. Ellers kan Madkastellet bekræfte dig.
          </Text>
          <Field
            label="Arbejdsmail"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            inputMode="email"
          />
          {user.workEmail ? (
            <Text style={styles.muted}>
              {user.workEmail} ·{' '}
              {user.workEmailVerified ? 'verificeret' : 'ikke verificeret – tjek din mail'}
            </Text>
          ) : null}
          <Button
            title="Send link"
            busy={busy === 'send'}
            disabled={!email.trim() || busy !== null}
            onPress={() =>
              run(
                'send',
                () => setWorkEmail(email.trim()),
                `Vi har sendt et link til ${email.trim()}. Åbn det for at bekræfte mailen.`,
              )
            }
          />
          {user.workEmail ? (
            <Button
              title="Fjern"
              variant="secondary"
              busy={busy === 'remove'}
              disabled={busy !== null}
              onPress={() =>
                run(
                  'remove',
                  async () => {
                    await removeWorkEmail();
                    setEmail('');
                  },
                  'Arbejdsmailen er fjernet.',
                )
              }
            />
          ) : null}
        </View>
      ) : null}

      {notice ? (
        <Text accessibilityRole="alert" style={styles.notice}>
          {notice}
        </Text>
      ) : null}
      <ErrorMessage error={error} />

      <View style={{ marginTop: 24 }}>
        <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
        <Button title="Log ud" variant="secondary" onPress={logout} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 20, fontWeight: '700', color: colors.text },
  muted: { fontSize: 15, color: colors.muted, marginBottom: 8, lineHeight: 21 },
  status: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    borderRadius: 14,
    padding: 16,
    marginVertical: 12,
  },
  statusInternal: { backgroundColor: '#1E7B3C', borderColor: '#1E7B3C' },
  statusLabel: { fontSize: 14, color: colors.muted },
  statusValue: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: 2 },
  statusHint: { fontSize: 15, color: colors.muted, marginTop: 4 },
  white: { color: colors.white },
  section: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: 16, marginBottom: 8 },
  warning: { fontSize: 16, color: '#8A5A00', marginBottom: 8 },
  checkRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12 },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.primary },
  checkmark: { color: colors.white, fontSize: 18, fontWeight: '800' },
  checkLabel: { fontSize: 17, color: colors.text },
  workBox: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    borderRadius: 14,
    padding: 16,
    marginTop: 8,
  },
  notice: {
    fontSize: 16,
    color: '#1E5631',
    backgroundColor: '#E7F4EA',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
});
