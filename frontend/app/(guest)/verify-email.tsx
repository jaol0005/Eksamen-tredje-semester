// Linket fra verificeringsmailen (FR-005a, US3 scenarie 5 og 6). Læser token fra adressen og
// beder serveren verificere. Tokenet sendes kun til API'et og vises ikke.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ApiError, errorMessage } from '../../src/api/client';
import { guestTypeLabel, verifyWorkEmail } from '../../src/api/me';
import type { User } from '../../src/api/me';
import { useAuth } from '../../src/auth/AuthContext';
import { Button, Screen, colors } from '../../src/components/ui';

type State =
  | { kind: 'working' }
  | { kind: 'done'; user: User }
  | { kind: 'failed'; title: string; message: string };

function failure(err: unknown): State {
  if (err instanceof ApiError && err.status === 410) {
    return {
      kind: 'failed',
      title: 'Linket er udløbet eller brugt – send et nyt',
      message: 'Gå til din profil, og tryk "Send link" igen.',
    };
  }
  if (err instanceof ApiError && err.status === 409) {
    return {
      kind: 'failed',
      title: 'Arbejdsmailen er allerede i brug',
      message: 'Mailen er bekræftet på en anden profil. Kontakt Madkastellet, hvis det er en fejl.',
    };
  }
  return { kind: 'failed', title: 'Mailen kunne ikke bekræftes', message: errorMessage(err) };
}

export default function VerifyEmail() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { refresh } = useAuth();
  const router = useRouter();
  const [state, setState] = useState<State>(() =>
    token
      ? { kind: 'working' }
      : { kind: 'failed', title: 'Linket mangler en kode', message: 'Åbn linket fra mailen igen.' },
  );
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    verifyWorkEmail(token)
      .then(async (user) => {
        setState({ kind: 'done', user });
        await refresh();
      })
      .catch((err) => setState(failure(err)));
  }, [token, refresh]);

  return (
    <Screen title="Arbejdsmail">
      {state.kind === 'working' ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.text}>Bekræfter din arbejdsmail …</Text>
        </View>
      ) : null}

      {state.kind === 'done' ? (
        <View
          style={[styles.box, state.user.confirmedGuestType === 'internal' && styles.boxInternal]}
        >
          <Text
            style={[styles.title, state.user.confirmedGuestType === 'internal' && styles.white]}
          >
            {state.user.confirmedGuestType === 'internal'
              ? 'Intern (bekræftet)'
              : 'Arbejdsmailen er bekræftet'}
          </Text>
          <Text style={[styles.text, state.user.confirmedGuestType === 'internal' && styles.white]}>
            {state.user.confirmedGuestType === 'internal'
              ? 'Du får den interne pris fra dit næste køb.'
              : `Mailens domæne hører ikke til en lejer. Din status er: ${guestTypeLabel(state.user)}.`}
          </Text>
        </View>
      ) : null}

      {state.kind === 'failed' ? (
        <View accessibilityRole="alert" style={styles.box}>
          <Text style={styles.title}>{state.title}</Text>
          <Text style={styles.text}>{state.message}</Text>
        </View>
      ) : null}

      {state.kind !== 'working' ? (
        <>
          <Button title="Til profilen" onPress={() => router.replace('/profile')} />
          <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', marginTop: 32, gap: 12 },
  box: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    marginBottom: 12,
  },
  boxInternal: { backgroundColor: '#1E7B3C', borderColor: '#1E7B3C' },
  title: { fontSize: 22, fontWeight: '700', color: colors.text, marginBottom: 6 },
  text: { fontSize: 17, color: colors.text, lineHeight: 24 },
  white: { color: colors.white },
});
