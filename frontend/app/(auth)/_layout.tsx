// Login og registrering. Er brugeren logget ind, sendes den tilbage til siden, den prøvede at
// åbne (fx verificeringslinket), ellers til rollens startside.
import { Redirect, Stack } from 'expo-router';
import type { Href } from 'expo-router';
import { useState } from 'react';
import { homeFor, useAuth } from '../../src/auth/AuthContext';
import { takeReturnTo } from '../../src/auth/return-to';

export default function AuthLayout() {
  const { user, loading } = useAuth();
  // Læses én gang, når login-siden åbnes (RoleGate gemte adressen lige før).
  const [back] = useState(takeReturnTo);
  if (!loading && user) return <Redirect href={(back ?? homeFor(user.role)) as Href} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
