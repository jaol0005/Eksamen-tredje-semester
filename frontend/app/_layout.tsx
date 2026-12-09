// Rodlayout: login-tilstand for hele appen. Grupperne (auth), (guest), (admin) og (staff)
// sender selv brugeren videre efter rolle (FR-003).
import { Stack } from 'expo-router';
import { AuthProvider } from '../src/auth/AuthContext';

export default function RootLayout() {
  return (
    <AuthProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </AuthProvider>
  );
}
