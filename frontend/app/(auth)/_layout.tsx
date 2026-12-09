// Login og registrering. Er brugeren allerede logget ind, sendes den til rollens startside.
import { Redirect, Stack } from 'expo-router';
import { homeFor, useAuth } from '../../src/auth/AuthContext';

export default function AuthLayout() {
  const { user, loading } = useAuth();
  if (!loading && user) return <Redirect href={homeFor(user.role)} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
