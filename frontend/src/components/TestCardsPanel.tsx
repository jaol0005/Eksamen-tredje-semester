// Panelet "Testkort fra Nets" ved siden af eller lige over Nets' kortformular (FR-017a, R15).
// Gæsten vælger "Visa – godkendes", "Mastercard – godkendes" eller "Afvis betaling" og kopierer
// felterne i rækkefølge. Appen kan IKKE udfylde Nets' felter (de ligger i Nets' iframe på et andet
// domæne) og simulerer ikke kortbetalingen: kortet går gennem Nets' testmiljø (C2, C7).
// Ændret 2026-12-09 efter browsertest.
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  TEST_CARDS,
  TEST_CARDS_SOURCE,
  TEST_CVC,
  formatCardNumber,
  testExpiry,
} from '../config/test-cards';
import type { TestCard } from '../config/test-cards';
import { colors } from './ui';

function canUseClipboard(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    !!navigator.clipboard &&
    typeof window !== 'undefined' &&
    window.isSecureContext
  );
}

function CopyStep({
  step,
  label,
  display,
  value,
}: {
  step: number;
  label: string;
  display: string;
  value: string;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');

  async function copy() {
    if (!canUseClipboard()) {
      setState('manual');
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      setState('copied');
      setTimeout(() => setState('idle'), 2000);
    } catch {
      setState('manual');
    }
  }

  return (
    <View style={styles.step}>
      <Text style={styles.stepNumber}>{step}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.stepLabel}>{label}</Text>
        {state === 'manual' ? (
          <TextInput
            value={value}
            editable={false}
            selectTextOnFocus
            autoFocus
            accessibilityLabel={`${label}: marker og kopiér`}
            style={[styles.value, styles.manual]}
          />
        ) : (
          <Text selectable style={styles.value}>
            {display}
          </Text>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Kopiér ${label.toLowerCase()}`}
        onPress={copy}
        style={({ pressed }) => [
          styles.copy,
          state === 'copied' && styles.copied,
          pressed && { opacity: 0.7 },
        ]}
      >
        <Text style={[styles.copyText, state === 'copied' && styles.copiedText]}>
          {state === 'copied' ? 'Kopieret' : 'Kopiér'}
        </Text>
      </Pressable>
    </View>
  );
}

export function TestCardsPanel() {
  const [selected, setSelected] = useState<TestCard['id']>('visa');
  const card = TEST_CARDS.find((c) => c.id === selected) ?? TEST_CARDS[0];
  const expiry = testExpiry();

  return (
    <View style={styles.panel} accessibilityLabel="Testkort fra Nets">
      <Text style={styles.title}>Testkort fra Nets</Text>

      <View accessibilityRole="radiogroup" style={styles.options}>
        {TEST_CARDS.map((c) => {
          const active = c.id === selected;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => setSelected(c.id)}
              style={[
                styles.option,
                active && (c.outcome === 'declined' ? styles.optionDecline : styles.optionActive),
              ]}
            >
              <Text style={[styles.optionText, active && styles.optionTextActive]}>{c.option}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.description, card.outcome === 'declined' && styles.declined]}>
        {card.description}
      </Text>
      <Text style={styles.intro}>
        Kopiér felterne i rækkefølge, og indsæt dem i Nets&apos; formular:
      </Text>

      <CopyStep
        key={`${card.id}-number`}
        step={1}
        label="Kortnummer"
        display={formatCardNumber(card.number)}
        value={card.number}
      />
      <CopyStep
        key={`${card.id}-expiry`}
        step={2}
        label="Udløbsdato"
        display={expiry}
        value={expiry}
      />
      <CopyStep key={`${card.id}-cvc`} step={3} label="CVC" display={TEST_CVC} value={TEST_CVC} />

      <Text style={styles.source} onPress={() => Linking.openURL(TEST_CARDS_SOURCE)}>
        Kilde: Nets/Nexi Checkout, &quot;Test card processing&quot;. Testkort – ingen rigtige penge.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  title: { fontSize: 19, fontWeight: '700', color: colors.text, marginBottom: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.background,
  },
  optionActive: { backgroundColor: '#1E7B3C', borderColor: '#1E7B3C' },
  optionDecline: { backgroundColor: '#B3261E', borderColor: '#B3261E' },
  optionText: { fontSize: 15, fontWeight: '600', color: colors.text },
  optionTextActive: { color: colors.white },
  description: { fontSize: 14, color: '#1E7B3C', marginTop: 10 },
  declined: { color: '#B3261E' },
  intro: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: 4 },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primary,
    color: colors.white,
    textAlign: 'center',
    lineHeight: 26,
    fontWeight: '700',
    overflow: 'hidden',
  },
  stepLabel: { fontSize: 13, color: colors.muted },
  value: { fontSize: 18, fontFamily: 'monospace', color: colors.text },
  manual: { backgroundColor: '#FFF7D6', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 4 },
  copy: {
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 96,
    alignItems: 'center',
  },
  copied: { backgroundColor: colors.primary },
  copyText: { color: colors.primary, fontWeight: '600', fontSize: 15 },
  copiedText: { color: colors.white },
  source: { fontSize: 12, color: colors.primary, marginTop: 10, textDecorationLine: 'underline' },
});
