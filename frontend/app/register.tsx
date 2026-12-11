// Opret profil med navn, arbejdsmail, adgangskode og standard-HUB (FR-001, FR-002). Kun medarbejdere hos en
// lejer har login; eksterne gæster tilføjes af en medarbejder, når der købes frokost (feedback 11/12).
import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useAuth } from '../src/auth/AuthContext';
import { api, errorMessage } from '../src/api/client';
import type { Hub } from '../src/api/types';
import { Button, Card, Choice, Field, Loading, Notice, P, Screen, Title } from '../src/ui';

export default function RegisterScreen() {
  const { register } = useAuth();
  const [hubs, setHubs] = useState<Hub[]>();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [hubId, setHubId] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Hub[]>('/hubs')
      .then((h) => setHubs(h.filter((x) => x.active)))
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const submit = async () => {
    if (!hubId) return;
    setError(undefined);
    setBusy(true);
    try {
      await register({ name: name.trim(), email: email.trim(), password, defaultHubId: hubId });
      router.replace('/');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Title sub="For medarbejdere hos lejerne i huset. Skal du have en gæst med, tilføjer du gæsten, når du køber frokost.">
        Opret profil
      </Title>
      <Card>
        <Field label="Navn" value={name} onChangeText={setName} autoComplete="name" />
        <Field
          label="Arbejdsmail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          inputMode="email"
        />
        <Field
          label="Adgangskode (mindst 8 tegn)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
        />
        {hubs ? (
          <Choice
            label="Hvor spiser du oftest? (standard-HUB)"
            options={hubs.map((h) => ({ value: h.id, label: h.code, hint: h.name !== h.code ? h.name : undefined }))}
            value={hubId}
            onChange={setHubId}
          />
        ) : (
          <Loading />
        )}
        <Notice tone="error">{error}</Notice>
        <Button title="Opret profil" onPress={submit} loading={busy} disabled={!name || !email || password.length < 8 || !hubId} big />
      </Card>
      <P muted>Har du allerede en profil?</P>
      <Button title="Log ind" variant="secondary" onPress={() => router.replace('/login')} />
    </Screen>
  );
}
