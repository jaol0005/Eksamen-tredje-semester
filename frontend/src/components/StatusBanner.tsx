// Status for en betaling med næste skridt (FR-012, FR-014). Teksten i `message` kommer fra API'et.
import { StyleSheet, Text, View } from 'react-native';
import type { Schemas } from '../api/client';

type Status = Schemas['PaymentStatus'];

const TONE: Record<Status, { bg: string; border: string; fg: string }> = {
  pending: { bg: '#EAF2FB', border: '#2F6DB5', fg: '#173A63' },
  confirmed: { bg: '#E7F6EC', border: '#1E7B3C', fg: '#114423' },
  declined: { bg: '#FDECEA', border: '#B3261E', fg: '#7A1C16' },
  cancelled: { bg: '#F1F3F5', border: '#5F6B7A', fg: '#2C333B' },
  expired: { bg: '#F1F3F5', border: '#5F6B7A', fg: '#2C333B' },
};

const DEFAULT_LABEL: Record<Status, string> = {
  pending: 'Afventer bekræftelse',
  confirmed: 'Betalt',
  declined: 'Afvist',
  cancelled: 'Annulleret',
  expired: 'Udløbet',
};

export function StatusBanner({
  status,
  label,
  message,
}: {
  status: Status;
  label?: string | null;
  message?: string | null;
}) {
  const tone = TONE[status];
  return (
    <View
      accessibilityRole="alert"
      style={[styles.box, { backgroundColor: tone.bg, borderColor: tone.border }]}
    >
      <Text style={[styles.label, { color: tone.fg }]}>{label ?? DEFAULT_LABEL[status]}</Text>
      {message ? <Text style={[styles.message, { color: tone.fg }]}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 2, borderRadius: 10, padding: 14, marginVertical: 8 },
  label: { fontSize: 20, fontWeight: '700' },
  message: { fontSize: 16, marginTop: 6 },
});
