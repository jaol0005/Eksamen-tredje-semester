// Administration af stamdata (FR-021–FR-025). Ingen rapporter eller dashboards – de laves i Tableau.
import React from 'react';
import { Slot } from 'expo-router';
import { View } from 'react-native';
import { RoleGate } from '../../src/auth/RoleGate';
import { NavBar } from '../../src/components/NavBar';

const ITEMS = [
  { href: '/admin/hubs', label: "HUB'er" },
  { href: '/admin/products', label: 'Produkter og priser' },
  { href: '/admin/lessees', label: 'Lejere' },
  { href: '/admin/guests', label: 'Gæstetyper' },
  { href: '/admin/takeaway-products', label: 'Takeaway-retter' },
  { href: '/admin/takeaway-settings', label: 'Takeaway-tider' },
  { href: '/staff/takeaway', label: 'Køkken' },
];

export default function AdminLayout() {
  return (
    <RoleGate roles={['admin']}>
      <View style={{ flex: 1 }}>
        <NavBar items={ITEMS} title="Madkastellet · Administration" />
        <Slot />
      </View>
    </RoleGate>
  );
}
