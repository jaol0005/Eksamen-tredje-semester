// Admin: gæstetyper (FR-005, FR-027). Listen viser gæster, der har angivet intern uden at være
// bekræftet. Admin kan bekræfte intern eller fjerne en bekræftelse; det gælder fra næste køb.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { listUsers, setGuestType } from '../../src/api/admin';
import type { User } from '../../src/api/admin';
import { guestTypeLabel } from '../../src/api/me';
import {
  BackToAdmin,
  Card,
  CardTitle,
  Meta,
  Notice,
  useAdminData,
} from '../../src/components/admin';
import { ErrorMessage } from '../../src/components/ErrorMessage';
import { Button, Field, Screen, colors } from '../../src/components/ui';

export default function AdminGuestTypes() {
  const [mode, setMode] = useState<'waiting' | 'search'>('waiting');
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');

  const load = useCallback(
    () =>
      mode === 'waiting'
        ? listUsers({ unconfirmedInternal: true })
        : listUsers({ q: submitted || undefined }).then((users) =>
            users.filter((u) => u.role === 'guest'),
          ),
    [mode, submitted],
  );
  const { data, error, notice, busy, run } = useAdminData<User[]>(load);

  return (
    <Screen title="Gæstetyper">
      <View style={styles.tabs}>
        {(
          [
            ['waiting', 'Afventer bekræftelse'],
            ['search', 'Søg gæst'],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === key }}
            onPress={() => setMode(key)}
            style={[styles.tab, mode === key && styles.tabOn]}
          >
            <Text style={[styles.tabText, mode === key && styles.tabTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {mode === 'search' ? (
        <>
          <Field
            label="Navn, mail eller arbejdsmail"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            onSubmitEditing={() => setSubmitted(query.trim())}
          />
          <Button title="Søg" variant="secondary" onPress={() => setSubmitted(query.trim())} />
        </>
      ) : (
        <Text style={styles.hint}>
          Gæster, der har angivet, at de arbejder hos en lejer, men ikke har en verificeret
          arbejdsmail fra et lejerdomæne.
        </Text>
      )}

      <Notice text={notice} />
      <ErrorMessage error={error} />
      {!data ? <ActivityIndicator /> : null}
      {data?.length === 0 ? <Text style={styles.hint}>Ingen gæster at vise.</Text> : null}
      {data?.map((user) => {
        const internal = user.confirmedGuestType === 'internal';
        return (
          <Card key={user.id}>
            <CardTitle>{user.name}</CardTitle>
            <Meta>{user.email}</Meta>
            {user.workEmail ? (
              <Meta>
                Arbejdsmail: {user.workEmail} (
                {user.workEmailVerified ? 'verificeret' : 'ikke verificeret'})
              </Meta>
            ) : null}
            <Text style={styles.status}>{guestTypeLabel(user)}</Text>
            <Button
              title={internal ? 'Fjern intern' : 'Bekræft intern'}
              variant={internal ? 'secondary' : 'primary'}
              disabled={busy !== null}
              busy={busy === user.id}
              onPress={() =>
                run(
                  user.id,
                  () => setGuestType(user.id, internal ? 'external' : 'internal'),
                  internal
                    ? `${user.name} er ekstern fra næste køb.`
                    : `${user.name} er bekræftet intern fra næste køb.`,
                )
              }
            />
          </Card>
        );
      })}
      <BackToAdmin />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
  },
  tabOn: { backgroundColor: colors.primary },
  tabText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  tabTextOn: { color: colors.white },
  hint: { fontSize: 15, color: colors.muted, marginBottom: 8, lineHeight: 21 },
  status: { fontSize: 16, fontWeight: '700', color: colors.text, marginVertical: 6 },
});
