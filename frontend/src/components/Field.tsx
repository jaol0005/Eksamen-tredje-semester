import { StyleSheet, Text, TextInput, View } from 'react-native';
import { theme } from '../ui/theme';
export function Field({ label, value, onChangeText, secureTextEntry, keyboardType }: { label: string; value: string; onChangeText: (value: string) => void; secureTextEntry?: boolean; keyboardType?: 'email-address' | 'default' }) {
  return <View style={styles.wrap}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} autoCapitalize="none" keyboardType={keyboardType} secureTextEntry={secureTextEntry} value={value} onChangeText={onChangeText} style={styles.input} placeholderTextColor={theme.colors.muted} /></View>;
}
const styles = StyleSheet.create({ wrap: { gap: 8, marginBottom: 16 }, label: { color: theme.colors.ink, fontWeight: '600', fontSize: 14 }, input: { height: 54, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, color: theme.colors.ink, backgroundColor: theme.colors.surface, fontSize: 16 } });
