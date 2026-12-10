// Køkkenets takeaway-oversigt (fase 2 T041, T051; FR-018–FR-024, FR-033, SC-003, R7).
// Valg af HUB og dag (standard i dag), bestillinger grupperet efter tidspunkt, produktionsliste,
// søgning og "Udsolgt i dag". Oversigten hentes igen hvert refreshSeconds sekund, mens skærmen er
// synlig, og med det samme efter hvert tryk.
// Adressen er /staff/takeaway, fordi /takeaway er gæstens side.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '../../../src/api/client';
import type { Schemas } from '../../../src/api/client';
import { getStaffOverview, setSoldOut, staffAction } from '../../../src/api/takeaway';
import type { StaffOverview } from '../../../src/api/takeaway';
import { ErrorMessage } from '../../../src/components/ErrorMessage';
import { ProductionList } from '../../../src/components/takeaway/ProductionList';
import { StaffOrderCard } from '../../../src/components/takeaway/StaffOrderCard';
import { Field, Screen, colors } from '../../../src/components/ui';
import { danishToday } from '../../../src/lib/danish-time';

type Hub = Schemas['Hub'];
type Product = { id: string; name: string };

const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const WEEKDAYS = ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'];
const dayLabel = (date: string, today: string) => {
  if (date === today) return 'I dag';
  const [y, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d}/${m}`;
};

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

export default function StaffTakeaway() {
  const today = danishToday();
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [hubId, setHubId] = useState<string | null>(null);
  const [date, setDate] = useState(today);
  const [overview, setOverview] = useState<StaffOverview | null>(null);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<{ id: string; action: string } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [showSoldOut, setShowSoldOut] = useState(false);
  const refreshMs = useRef(10_000);

  useEffect(() => {
    api<Hub[]>('GET', '/hubs')
      .then((list) => {
        setHubs(list);
        setHubId((current) => current ?? list[0]?.id ?? null);
      })
      .catch(setError);
    api<Product[]>('GET', '/products?kind=takeaway')
      .then(setProducts)
      .catch(() => setProducts([]));
  }, []);

  const load = useCallback(async () => {
    if (!hubId) return;
    try {
      const o = await getStaffOverview(hubId, date);
      setOverview(o);
      refreshMs.current = o.refreshSeconds * 1000;
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [hubId, date]);

  // Hentes, mens skærmen er synlig, hvert refreshSeconds sekund (SC-003: inden for 30 s).
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout>;
      let active = true;
      const tick = async () => {
        if (AppState.currentState === 'active') await load();
        if (active) timer = setTimeout(tick, refreshMs.current);
      };
      tick();
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }, [load]),
  );

  async function act(orderId: string, action: 'ready' | 'collect' | 'undo') {
    setBusy({ id: orderId, action });
    try {
      await staffAction(orderId, action);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
      await load();
    }
  }

  const hub = hubs.find((h) => h.id === hubId);
  const salesPoints = hub?.salesPoints ?? [];
  // Retter for HUB'en: dagens retter for andre HUB'er udelades (de udleveres ikke her).
  const hubProducts = products.filter((p) => {
    const m = /HUB(\d)/.exec(p.name);
    return !m || m[0] === hub?.code;
  });

  const slots = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!overview) return [];
    return overview.slots
      .map((s) => ({
        ...s,
        orders: s.orders.filter(
          (o) =>
            !q || o.orderNumber.toLowerCase().includes(q) || o.guestName.toLowerCase().includes(q),
        ),
      }))
      .filter((s) => s.orders.length > 0);
  }, [overview, search]);

  return (
    <Screen title="Takeaway – køkken">
      <View style={styles.row}>
        {hubs.map((h) => (
          <Chip key={h.id} label={h.code} on={h.id === hubId} onPress={() => setHubId(h.id)} />
        ))}
      </View>
      <View style={styles.row}>
        {[0, 1, 2, 3, 4].map((n) => {
          const d = addDays(today, n);
          return (
            <Chip key={d} label={dayLabel(d, today)} on={d === date} onPress={() => setDate(d)} />
          );
        })}
      </View>
      <Field
        label="Søg (ordrenummer eller navn)"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
      />
      <ErrorMessage error={error} />
      {!overview && !error ? <ActivityIndicator /> : null}

      {overview ? (
        <>
          <Text style={styles.section}>Produktion</Text>
          <ProductionList production={overview.production} />

          <Text style={styles.section}>Bestillinger</Text>
          {slots.length === 0 ? (
            <Text style={styles.muted}>Ingen betalte bestillinger.</Text>
          ) : null}
          {slots.map((slot) => (
            <View key={slot.pickupAt}>
              <Text style={styles.slot}>Kl. {slot.timeLocal.replace(':', '.')}</Text>
              <View style={styles.cards}>
                {slot.orders.map((o) => (
                  <StaffOrderCard
                    key={o.orderId}
                    order={o}
                    busy={busy?.id === o.orderId ? busy.action : null}
                    onAction={(a) => act(o.orderId, a)}
                  />
                ))}
              </View>
            </View>
          ))}

          <Pressable onPress={() => setShowSoldOut((v) => !v)} accessibilityRole="button">
            <Text style={styles.section}>
              Udsolgt {date === today ? 'i dag' : dayLabel(date, today)} {showSoldOut ? '▾' : '▸'}
            </Text>
          </Pressable>
          {showSoldOut
            ? salesPoints.map((sp) => (
                <View key={sp.id} style={styles.soldOutBox}>
                  <Text style={styles.soldOutTitle}>{sp.name}</Text>
                  <View style={styles.row}>
                    {hubProducts.map((p) => {
                      const on = overview.soldOut.some(
                        (s) => s.salesPointId === sp.id && s.productId === p.id,
                      );
                      return (
                        <Chip
                          key={p.id}
                          label={on ? `${p.name} (udsolgt)` : p.name}
                          on={on}
                          onPress={async () => {
                            try {
                              await setSoldOut(sp.id, p.id, !on, date);
                              setError(null);
                            } catch (err) {
                              setError(err);
                            }
                            await load();
                          }}
                        />
                      );
                    })}
                  </View>
                </View>
              ))
            : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.primary },
  chipText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  chipTextOn: { color: colors.white },
  section: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 18, marginBottom: 8 },
  slot: { fontSize: 18, fontWeight: '800', color: colors.primary, marginTop: 8, marginBottom: 6 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  muted: { fontSize: 16, color: colors.muted },
  soldOutBox: { backgroundColor: colors.white, borderRadius: 12, padding: 12, marginBottom: 8 },
  soldOutTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 8 },
});
