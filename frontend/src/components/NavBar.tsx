// Topnavigation pr. rolle. Store trykflader; den aktive side er markeret.
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useAuth } from '../auth/AuthContext';
import { colors, space } from '../ui/theme';

export type NavItem = { href: string; label: string };

export function NavBar({ items, title = 'Madkastellet' }: { items: NavItem[]; title?: string }) {
  const pathname = usePathname();
  const { logout, user } = useAuth();
  return (
    <View
      accessibilityRole="navigation"
      style={{ backgroundColor: colors.primary, paddingHorizontal: space.lg, paddingVertical: space.sm, gap: space.xs }}
    >
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          maxWidth: 1200,
          width: '100%',
          alignSelf: 'center',
        }}
      >
        <Text style={{ color: colors.primaryText, fontSize: 20, fontWeight: '800' }}>{title}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            logout();
            router.replace('/login');
          }}
          style={{ padding: space.sm, minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: colors.primaryText, fontWeight: '600' }}>Log ud{user ? ` (${user.name.split(' ')[0]})` : ''}</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, maxWidth: 1200, width: '100%', alignSelf: 'center' }}>
        {items.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Pressable
              key={item.href}
              accessibilityRole="link"
              accessibilityState={{ selected: active }}
              onPress={() => router.push(item.href as never)}
              style={{
                paddingHorizontal: space.md,
                paddingVertical: space.sm,
                borderRadius: 8,
                minHeight: 44,
                justifyContent: 'center',
                backgroundColor: active ? 'rgba(255,255,255,0.18)' : 'transparent',
              }}
            >
              <Text style={{ color: colors.primaryText, fontWeight: active ? '800' : '500', fontSize: 16 }}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
