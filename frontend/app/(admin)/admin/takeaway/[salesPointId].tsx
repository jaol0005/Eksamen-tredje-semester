// Admin: takeaway-opsætning for ét salgssted (fase 2 T056; FR-005, FR-006, FR-025, FR-026):
// til/fra, ugedage, tidsrum, interval, frist, horisont, retter som afkrydsning og lukkedage med
// note. Fejl vises på dansk pr. felt (serverens details).
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { listProducts } from '../../../../src/api/admin';
import type { ProductAdmin } from '../../../../src/api/admin';
import {
  addClosedDate,
  listTakeawaySalesPoints,
  putTakeawayOfferings,
  putTakeawaySettings,
  removeClosedDate,
} from '../../../../src/api/takeaway';
import type { TakeawaySettings } from '../../../../src/api/takeaway';
import { BackToAdmin, Notice, SectionTitle, useAdminData } from '../../../../src/components/admin';
import { ErrorMessage } from '../../../../src/components/ErrorMessage';
import { Button, Field, Screen, colors } from '../../../../src/components/ui';

const DEFAULTS: TakeawaySettings = {
  enabled: true,
  weekdays: [1, 2, 3, 4, 5],
  windowStart: '15:00',
  windowEnd: '17:00',
  slotMinutes: 15,
  orderCutoff: '14:00',
  horizonDays: 5,
};
const DAYS = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'];
const SLOTS = [5, 10, 15, 20, 30, 60] as const;

function Toggle({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

export default function AdminTakeawaySalesPoint() {
  const { salesPointId } = useLocalSearchParams<{ salesPointId: string }>();
  const load = useCallback(async () => {
    const [all, products] = await Promise.all([listTakeawaySalesPoints(), listProducts()]);
    return {
      sp: all.find((s) => s.salesPoint.id === salesPointId) ?? null,
      products: products.filter((p) => p.kind === 'takeaway'),
    };
  }, [salesPointId]);
  const { data, error, notice, busy, run } = useAdminData(load);
  const [form, setForm] = useState<TakeawaySettings | null>(null);
  const [offered, setOffered] = useState<string[]>([]);
  const [closedDate, setClosedDate] = useState('');
  const [closedNote, setClosedNote] = useState('');

  const sp = data?.sp;
  // Formularen følger det gemte, når det er hentet (og efter hver gemning): afledt state, der
  // opdateres under render, når salgsstedets data skifter (React: 'storing information from
  // previous renders').
  const [syncedWith, setSyncedWith] = useState<typeof sp>(undefined);
  if (sp && sp !== syncedWith) {
    setSyncedWith(sp);
    setForm(sp.settings ?? { ...DEFAULTS, enabled: false });
    setOffered(sp.offeringProductIds);
  }

  if (!data || !form) {
    return (
      <Screen title="Takeaway">
        <ErrorMessage error={error} />
        {!error ? <ActivityIndicator /> : null}
      </Screen>
    );
  }
  if (!sp) {
    return (
      <Screen title="Takeaway">
        <Text>Salgsstedet findes ikke.</Text>
        <BackToAdmin />
      </Screen>
    );
  }

  const set = (patch: Partial<TakeawaySettings>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const products: ProductAdmin[] = data.products;

  return (
    <Screen title={`Takeaway · ${sp.salesPoint.hubCode} ${sp.salesPoint.name}`}>
      <Notice text={notice} />
      <ErrorMessage error={error} />

      <SectionTitle>Afhentning</SectionTitle>
      <View style={styles.row}>
        <Toggle
          label={form.enabled ? 'Takeaway til' : 'Takeaway fra'}
          on={form.enabled}
          onPress={() => set({ enabled: !form.enabled })}
        />
      </View>
      <Text style={styles.label}>Ugedage</Text>
      <View style={styles.row}>
        {DAYS.map((d, i) => {
          const day = i + 1;
          const on = form.weekdays.includes(day);
          return (
            <Toggle
              key={d}
              label={d}
              on={on}
              onPress={() =>
                set({
                  weekdays: on
                    ? form.weekdays.filter((x) => x !== day)
                    : [...form.weekdays, day].sort(),
                })
              }
            />
          );
        })}
      </View>
      <View style={styles.twoCols}>
        <View style={{ flex: 1 }}>
          <Field
            label="Fra (TT:MM)"
            value={form.windowStart}
            onChangeText={(v) => set({ windowStart: v })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Til (TT:MM)"
            value={form.windowEnd}
            onChangeText={(v) => set({ windowEnd: v })}
          />
        </View>
      </View>
      <Text style={styles.label}>Interval (minutter)</Text>
      <View style={styles.row}>
        {SLOTS.map((n) => (
          <Toggle
            key={n}
            label={String(n)}
            on={form.slotMinutes === n}
            onPress={() => set({ slotMinutes: n })}
          />
        ))}
      </View>
      <View style={styles.twoCols}>
        <View style={{ flex: 1 }}>
          <Field
            label="Bestillingsfrist samme dag (TT:MM)"
            value={form.orderCutoff}
            onChangeText={(v) => set({ orderCutoff: v })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Dage frem (1–14)"
            value={String(form.horizonDays)}
            inputMode="numeric"
            onChangeText={(v) => set({ horizonDays: Number(v.replace(/\D/g, '')) || 0 })}
          />
        </View>
      </View>
      <Button
        title="Gem afhentning"
        busy={busy === 'settings'}
        disabled={busy !== null}
        onPress={() =>
          run(
            'settings',
            () => putTakeawaySettings(sp.salesPoint.id, form),
            'Afhentningen er gemt. Den gælder nye bestillinger.',
          )
        }
      />

      <SectionTitle>Retter</SectionTitle>
      {products.length === 0 ? (
        <Text style={styles.muted}>
          Der er ingen takeaway-retter. Opret dem under &quot;Produkter og priser&quot;.
        </Text>
      ) : null}
      <View style={styles.row}>
        {products.map((p) => {
          const on = offered.includes(p.id);
          return (
            <Toggle
              key={p.id}
              label={p.active ? p.name : `${p.name} (deaktiveret)`}
              on={on}
              onPress={() => setOffered((o) => (on ? o.filter((x) => x !== p.id) : [...o, p.id]))}
            />
          );
        })}
      </View>
      <Button
        title="Gem retter"
        variant="secondary"
        busy={busy === 'offerings'}
        disabled={busy !== null}
        onPress={() =>
          run(
            'offerings',
            () => putTakeawayOfferings(sp.salesPoint.id, offered),
            'Retterne er gemt.',
          )
        }
      />

      <SectionTitle>Lukkedage</SectionTitle>
      {sp.closedDates.length === 0 ? <Text style={styles.muted}>Ingen lukkedage.</Text> : null}
      {sp.closedDates.map((c) => (
        <View key={c.date} style={styles.closed}>
          <Text style={styles.closedText}>
            {c.date}
            {c.note ? ` · ${c.note}` : ''}
          </Text>
          <Button
            title="Åbn igen"
            variant="secondary"
            disabled={busy !== null}
            onPress={() =>
              run(
                `open-${c.date}`,
                () => removeClosedDate(sp.salesPoint.id, c.date),
                `${c.date} er åben igen.`,
              )
            }
          />
        </View>
      ))}
      <View style={styles.twoCols}>
        <View style={{ flex: 1 }}>
          <Field label="Dato (ÅÅÅÅ-MM-DD)" value={closedDate} onChangeText={setClosedDate} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Note (valgfri)" value={closedNote} onChangeText={setClosedNote} />
        </View>
      </View>
      <Button
        title="Luk dagen"
        variant="secondary"
        disabled={!/^\d{4}-\d{2}-\d{2}$/.test(closedDate) || busy !== null}
        onPress={async () => {
          const ok = await run(
            'close',
            () => addClosedDate(sp.salesPoint.id, closedDate, closedNote.trim() || undefined),
            `${closedDate} er lukket for takeaway.`,
          );
          if (ok) {
            setClosedDate('');
            setClosedNote('');
          }
        }}
      />
      <BackToAdmin />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  twoCols: { flexDirection: 'row', gap: 10 },
  label: { fontSize: 16, color: colors.text, marginBottom: 6 },
  muted: { fontSize: 15, color: colors.muted, marginBottom: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.primary },
  chipText: { fontSize: 15, fontWeight: '600', color: colors.primary },
  chipTextOn: { color: colors.white },
  closed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  closedText: { fontSize: 16, color: colors.text, flexShrink: 1 },
});
