// Rodlayout: login-tilstand for hele appen og fælles sidetitel.
import React from 'react';
import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { AuthProvider } from '../src/auth/AuthContext';
import { colors } from '../src/ui/theme';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Slot />
      </View>
    </AuthProvider>
  );
}
