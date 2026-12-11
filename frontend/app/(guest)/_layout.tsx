// Gæstens sider. Betalingsskærmen vises i fuld skærm uden navigation.
import React from 'react';
import { Slot, usePathname } from 'expo-router';
import { View } from 'react-native';
import { RoleGate } from '../../src/auth/RoleGate';
import { NavBar } from '../../src/components/NavBar';

const ITEMS = [
  { href: '/', label: 'Forside' },
  { href: '/lunch', label: 'Frokost' },
  { href: '/menu', label: 'Ugens menu' },
  { href: '/takeaway', label: 'Takeaway' },
  { href: '/purchases', label: 'Mine køb' },
  { href: '/profile', label: 'Profil' },
];

export default function GuestLayout() {
  const pathname = usePathname();
  // /lunch/<id> er betalingsskærmen (fuld skærm).
  const fullScreen = /^\/lunch\/[0-9a-f-]{36}$/.test(pathname);
  return (
    <RoleGate roles={['guest']}>
      <View style={{ flex: 1 }}>
        {fullScreen ? null : <NavBar items={ITEMS} />}
        <Slot />
      </View>
    </RoleGate>
  );
}
