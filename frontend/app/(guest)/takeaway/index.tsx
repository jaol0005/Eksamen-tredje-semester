// Takeaway skærm 2 (FR-003–FR-006, FR-008, FR-033): menu og kurv med den forvalgte afhentning
// øverst og "Skift". Ved et nyt sted eller en ny dag hentes menuen igen, og retter, der ikke kan
// fås, markeres i kurven. Udsolgte retter er grå.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { getPickupOptions, getTakeawayMenu, setCart, getCart } from '../../../src/api/takeaway';
import type { PickupOptions, TakeawayMenu } from '../../../src/api/takeaway';
import { ErrorMessage } from '../../../src/components/ErrorMessage';
import { Cart, totalQuantity } from '../../../src/components/takeaway/Cart';
import { PickupPicker } from '../../../src/components/takeaway/PickupPicker';
import type { PickupChoice } from '../../../src/components/takeaway/PickupPicker';
import { Button, Screen, colors } from '../../../src/components/ui';
import { danishToday } from '../../../src/lib/danish-time';

function describeChoice(options: PickupOptions, choice: PickupChoice) {
  for (const h of options.hubs) {
    for (const sp of h.salesPoints) {
      if (sp.salesPoint.id !== choice.salesPointId) continue;
      const day = sp.days.find((d) => d.date === choice.pickupDate);
      const slot = day?.slots.find((s) => s.pickupAt === choice.pickupAt);
      const dayText =
        choice.pickupDate === danishToday()
          ? 'i dag'
          : (day?.weekday.toLowerCase() ?? choice.pickupDate);
      return {
        place: `${h.hub.code} ${sp.salesPoint.name}`,
        text: `${h.hub.code} ${sp.salesPoint.name} · ${dayText} · ${slot?.timeLocal.replace(':', '.') ?? ''}`,
      };
    }
  }
  return { place: '', text: '' };
}

export default function TakeawayMenuScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ unavailable?: string }>();
  const [options, setOptions] = useState<PickupOptions | null>(null);
  const [choice, setChoice] = useState<PickupChoice | null>(null);
  const [menu, setMenu] = useState<TakeawayMenu | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    Object.fromEntries((getCart()?.lines ?? []).map((l) => [l.productId, l.quantity])),
  );
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    getPickupOptions()
      .then((o) => {
        setOptions(o);
        const saved = getCart();
        setChoice(
          saved
            ? {
                salesPointId: saved.salesPointId,
                pickupDate: saved.pickupDate,
                pickupAt: saved.pickupAt,
              }
            : o.preselected,
        );
      })
      .catch(setError);
  }, []);

  const loadMenu = useCallback((c: PickupChoice) => {
    getTakeawayMenu(c.salesPointId, c.pickupDate).then(setMenu).catch(setError);
  }, []);

  useEffect(() => {
    if (choice) loadMenu(choice);
  }, [choice?.salesPointId, choice?.pickupDate, loadMenu]); // eslint-disable-line react-hooks/exhaustive-deps

  // Retter i kurven, der ikke kan fås det valgte sted og den valgte dag (eller som serveren afviste).
  const unavailable = useMemo(() => {
    const ids = new Set((params.unavailable ?? '').split(',').filter(Boolean));
    for (const [id, q] of Object.entries(quantities)) {
      const item = menu?.items.find((i) => i.productId === id);
      if (q > 0 && (!item || !item.available)) ids.add(id);
    }
    return [...ids];
  }, [menu, quantities, params.unavailable]);

  const missing = Object.keys(quantities).filter(
    (id) => quantities[id] > 0 && !menu?.items.some((i) => i.productId === id),
  );
  const total = totalQuantity(quantities);

  function goToPay() {
    if (!menu || !choice || !options) return;
    const lines = menu.items
      .filter((i) => (quantities[i.productId] ?? 0) > 0)
      .map((i) => ({
        productId: i.productId,
        quantity: quantities[i.productId],
        name: i.name,
        priceOre: i.priceOre,
      }));
    const label = describeChoice(options, choice);
    setCart({
      ...choice,
      salesPointLabel: label.place,
      pickupLabel: label.text,
      lines,
      methods: menu.paymentMethods,
    });
    router.push('/takeaway/pay');
  }

  if (options && !options.preselected && !choice) {
    return (
      <Screen title="Takeaway">
        <Text style={styles.text}>Der kan ikke bestilles takeaway lige nu.</Text>
        <Text style={styles.muted}>
          Bestillingsfristen for i dag er overskredet, eller der er lukket. Prøv igen senere.
        </Text>
        <Button title="Til forsiden" variant="secondary" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  return (
    <Screen title="Takeaway">
      <ErrorMessage error={error} />
      {!options || !menu ? <ActivityIndicator style={{ marginTop: 24 }} /> : null}

      {options && choice ? (
        <View style={styles.pickup}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pickupLabel}>Afhentning</Text>
            <Text style={styles.pickupText}>{describeChoice(options, choice).text}</Text>
          </View>
          <Button
            title={picking ? 'Luk' : 'Skift'}
            variant="secondary"
            onPress={() => setPicking((p) => !p)}
          />
        </View>
      ) : null}
      {picking && options ? (
        <View style={styles.picker}>
          <PickupPicker
            options={options}
            value={choice}
            onChange={(c) => {
              setChoice(c);
            }}
          />
        </View>
      ) : null}

      {menu ? (
        <>
          <Cart
            items={menu.items}
            quantities={quantities}
            unavailable={unavailable}
            onChange={(id, q) => setQuantities((prev) => ({ ...prev, [id]: q }))}
          />
          {missing.length ? (
            <View style={styles.warning}>
              <Text style={styles.warningText}>
                {missing.length === 1 ? 'En ret' : `${missing.length} retter`} i kurven kan ikke fås
                det valgte sted eller den valgte dag. Fjern dem, eller vælg et andet sted.
              </Text>
              <Button
                title="Fjern fra kurven"
                variant="secondary"
                onPress={() =>
                  setQuantities((prev) =>
                    Object.fromEntries(
                      Object.entries(prev).filter(([id]) => !missing.includes(id)),
                    ),
                  )
                }
              />
            </View>
          ) : null}
          <Button
            title="Gå til betaling"
            disabled={total === 0 || unavailable.some((id) => (quantities[id] ?? 0) > 0)}
            onPress={goToPay}
          />
        </>
      ) : null}
      <Button
        title="Mine bestillinger"
        variant="secondary"
        onPress={() => router.push('/takeaway/orders')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 6 },
  muted: { fontSize: 15, color: colors.muted, marginBottom: 12 },
  pickup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  pickupLabel: { fontSize: 13, color: colors.muted },
  pickupText: { fontSize: 17, fontWeight: '700', color: colors.text },
  picker: { backgroundColor: colors.white, borderRadius: 12, padding: 12, marginBottom: 12 },
  warning: { backgroundColor: '#FFF4E5', borderRadius: 10, padding: 12, marginBottom: 8 },
  warningText: { fontSize: 15, color: '#8A5A00' },
});
