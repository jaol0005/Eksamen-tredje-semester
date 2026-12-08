// Køkkenets sider (personale; administratorer har også adgang).
import React from 'react';
import { Slot } from 'expo-router';
import { View } from 'react-native';
import { RoleGate } from '../../src/auth/RoleGate';
import { NavBar } from '../../src/components/NavBar';

const ITEMS = [
  { href: '/staff/takeaway', label: 'Bestillinger' },
  { href: '/staff/production', label: 'Produktion' },
];

export default function StaffLayout() {
  return (
    <RoleGate roles={['staff', 'admin']}>
      <View style={{ flex: 1 }}>
        <NavBar items={ITEMS} title="Madkastellet · Køkken" />
        <Slot />
      </View>
    </RoleGate>
  );
}
