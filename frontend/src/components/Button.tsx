import type { PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { theme } from '../ui/theme';
export function Button({ children, onPress, disabled = false, loading = false, variant = 'primary' }: PropsWithChildren<{ onPress?: () => void; disabled?: boolean; loading?: boolean; variant?: 'primary' | 'secondary' }>) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || loading} style={({ pressed }) => [styles.button, variant === 'secondary' && styles.secondary, pressed && styles.pressed, (disabled || loading) && styles.disabled]}>
    {loading ? <ActivityIndicator color={variant === 'secondary' ? theme.colors.brand : 'white'} /> : <Text style={[styles.label, variant === 'secondary' && styles.secondaryLabel]}>{children}</Text>}
  </Pressable>;
}
const styles = StyleSheet.create({ button: { minHeight: 54, paddingHorizontal: 24, borderRadius: theme.radius.md, backgroundColor: theme.colors.brand, alignItems: 'center', justifyContent: 'center' }, secondary: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }, secondaryLabel: { color: theme.colors.brand }, pressed: { backgroundColor: theme.colors.brandDark, transform: [{ scale: 0.99 }] }, disabled: { opacity: 0.58 }, label: { color: '#fff', fontSize: 16, fontWeight: '700' } });
