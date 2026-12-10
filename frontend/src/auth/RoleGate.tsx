// Viser kun indholdet for de rigtige roller. Uden login → /login; forkert rolle → rollens startside.
import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { homeFor, useAuth } from './AuthContext';
import { rememberReturnTo } from './return-to';
import type { User } from './AuthContext';

export function RoleGate({ roles, children }: { roles: User['role'][]; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator accessibilityLabel="Indlæser" />
      </View>
    );
  }
  if (!user) {
    // Fx linket fra verificeringsmailen: efter login sendes brugeren tilbage hertil.
    rememberReturnTo();
    return <Redirect href="/login" />;
  }
  if (!roles.includes(user.role)) return <Redirect href={homeFor(user.role)} />;
  return <>{children}</>;
}
