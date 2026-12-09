// Viser en fejl med API'ets danske besked og evt. fejl pr. felt (FR-025).
import { StyleSheet, Text, View } from 'react-native';
import { ApiError, errorMessage } from '../api/client';

export function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null;
  const details = error instanceof ApiError ? (error.details ?? []) : [];
  return (
    <View accessibilityRole="alert" style={styles.box}>
      <Text style={styles.message}>{errorMessage(error)}</Text>
      {details.map((d, i) => (
        <Text key={`${d.field}-${i}`} style={styles.detail}>
          {d.message}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: '#FDECEA',
    borderColor: '#B3261E',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginVertical: 8,
  },
  message: { color: '#7A1C16', fontSize: 16, fontWeight: '600' },
  detail: { color: '#7A1C16', fontSize: 14, marginTop: 4 },
});
