// Det simulerede Apple Pay-ark på telefonen (FR-017a, US1 scenarie 8). iOS-lignende, men uden
// Apples logo. "Betal med Face ID" viser en simuleret Face ID-animation og godkender derefter
// (confirmation = 'biometric'). "Annullér" afviser. Der bruges ikke enhedens rigtige Face ID og
// ikke Nets' Apple Pay; det er en simulering (princip 2 og 7). Ændret 2026-12-09 efter browsertest.
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatKr } from '../lib/format';

export type WalletConfirmation = 'biometric';
type Phase = 'ready' | 'scanning' | 'done';

const SCAN_MS = 1400;

export function WalletSheet({
  amountOre,
  salesPoint,
  busy,
  onConfirm,
  onCancel,
}: {
  amountOre: number;
  salesPoint?: string | null;
  busy?: boolean;
  onConfirm: (confirmation: WalletConfirmation) => void;
  onCancel: () => void;
}) {
  const [slide] = useState(() => new Animated.Value(500));
  const [pulse] = useState(() => new Animated.Value(0));
  const [phase, setPhase] = useState<Phase>('ready');

  useEffect(() => {
    Animated.timing(slide, {
      toValue: 0,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [slide]);

  function payWithFaceId() {
    if (busy || phase !== 'ready') return;
    setPhase('scanning');
    // Simuleret Face ID: rammen pulserer, og derefter vises et flueben.
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 350, useNativeDriver: false }),
        Animated.timing(pulse, { toValue: 0, duration: 350, useNativeDriver: false }),
      ]),
      { iterations: 2 },
    ).start();
    setTimeout(() => {
      setPhase('done');
      setTimeout(() => onConfirm('biometric'), 400);
    }, SCAN_MS);
  }

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });

  return (
    <Animated.View style={[styles.sheet, { transform: [{ translateY: slide }] }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Apple Pay (simuleret)</Text>
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          disabled={busy || phase !== 'ready'}
          hitSlop={12}
        >
          <Text style={styles.cancel}>Annullér</Text>
        </Pressable>
      </View>

      <View style={styles.rows}>
        <Row label="Kort" value="Testkort (simuleret)" />
        <Row label="Køb" value={salesPoint ? `Frokost – ${salesPoint}` : 'Frokost'} />
        <Row label="Betal" value={formatKr(amountOre)} strong />
      </View>

      <View style={styles.faceArea}>
        {phase === 'ready' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Betal med Face ID (simuleret)"
            onPress={payWithFaceId}
            disabled={busy}
            style={({ pressed }) => [styles.payButton, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.payText}>Betal med Face ID</Text>
          </Pressable>
        ) : (
          <View style={styles.scan} accessibilityLiveRegion="polite">
            <Animated.View
              style={[
                styles.faceFrame,
                phase === 'done' && styles.faceFrameDone,
                { transform: [{ scale }] },
              ]}
            >
              <Text style={[styles.faceIcon, phase === 'done' && styles.faceIconDone]}>
                {phase === 'done' ? '✓' : '☺'}
              </Text>
            </Animated.View>
            <Text style={styles.scanText}>
              {phase === 'done' ? 'Godkendt' : 'Face ID (simuleret) …'}
            </Text>
          </View>
        )}
        <Text style={styles.note}>
          Simulering – der bruges ikke rigtig Face ID eller Apple Pay.
        </Text>
      </View>
    </Animated.View>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.rowStrong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: '#F2F2F7',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
    marginTop: 16,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: '#000000' },
  cancel: { fontSize: 17, color: '#007AFF' },
  rows: { backgroundColor: '#FFFFFF', borderRadius: 12, marginTop: 16, paddingHorizontal: 14 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomColor: '#E5E5EA',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { fontSize: 16, color: '#8E8E93' },
  rowValue: { fontSize: 16, color: '#000000', flexShrink: 1, textAlign: 'right' },
  rowStrong: { fontSize: 20, fontWeight: '700' },
  faceArea: { alignItems: 'center', marginTop: 20 },
  payButton: {
    backgroundColor: '#000000',
    borderRadius: 12,
    paddingVertical: 16,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  payText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  scan: { alignItems: 'center', paddingVertical: 4 },
  faceFrame: {
    width: 84,
    height: 84,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  faceFrameDone: { borderColor: '#34C759' },
  faceIcon: { fontSize: 44, color: '#007AFF' },
  faceIconDone: { color: '#34C759', fontWeight: '800' },
  scanText: { fontSize: 16, color: '#000000', marginTop: 10, fontWeight: '600' },
  note: { fontSize: 13, color: '#8E8E93', marginTop: 14, textAlign: 'center' },
});
