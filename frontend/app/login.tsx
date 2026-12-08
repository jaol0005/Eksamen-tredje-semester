// Login (FR-001). Efter login sendes brugeren til rollens forside.
import React, { useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useAuth, homeFor } from '../src/auth/AuthContext';
import { errorMessage } from '../src/api/client';
import { Button, Card, Field, Notice, P, Screen, Title } from '../src/ui';

export default function LoginScreen() {
  const { user, loading, login } = useAuth();
  const { next } = useLocalSearchParams<{ next?: string }>();
  // Kun interne stier (fx linket fra bekræftelsesmailen), aldrig andre domæner.
  const safeNext = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : undefined;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Redirect href={(safeNext ?? homeFor(user.role)) as never} />;

  const submit = async () => {
    setError(undefined);
    setBusy(true);
    try {
      const u = await login(email.trim(), password);
      router.replace((safeNext ?? homeFor(u.role)) as never);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Title sub="Køb frokost og bestil takeaway i Madkastellets kantiner.">Log ind</Title>
      <Card>
        <Field
          label="Mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          inputMode="email"
        />
        <Field
          label="Adgangskode"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          onSubmitEditing={submit}
        />
        <Notice tone="error">{error}</Notice>
        <Button title="Log ind" onPress={submit} loading={busy} disabled={!email || !password} big />
      </Card>
      <P muted>Ny bruger?</P>
      <Button title="Opret profil" variant="secondary" onPress={() => router.push('/register')} />
    </Screen>
  );
}
