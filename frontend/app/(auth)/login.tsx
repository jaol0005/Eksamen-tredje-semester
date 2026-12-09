// Log ind (FR-001). Tokenet huskes i 30 dage.
import { Link } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { useAuth } from '../../src/auth/AuthContext';
import { ErrorMessage } from '../../src/components/ErrorMessage';
import { Button, Field, Screen, colors } from '../../src/components/ui';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
      // (auth)-layoutet sender videre til rollens startside.
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Log ind">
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
        label="Adgangskode"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={submit}
      />
      <ErrorMessage error={error} />
      <Button title="Log ind" onPress={submit} busy={busy} disabled={!email || !password} />
      <Text style={{ fontSize: 16, color: colors.muted, marginTop: 16, textAlign: 'center' }}>
        Ny gæst?{' '}
        <Link href="/register" style={{ color: colors.primary, fontWeight: '600' }}>
          Opret en profil
        </Link>
      </Text>
    </Screen>
  );
}
