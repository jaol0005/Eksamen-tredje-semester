// Takeaway, trin 1: afhentningssted (standard-HUB forvalgt), menu og kurv (FR-003–FR-005).
// Det første ledige afhentningstidspunkt forvælges her, så gæsten kan gå direkte til betaling og
// springe trin 2 over (FR-007, SC-001).
import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { api, errorMessage, qs } from '../../../src/api/client';
import type { MenuItem, TakeawayOutlet } from '../../../src/api/types';
import { MAX_ITEMS, cartCount, cartTotalOre, setQuantity } from '../../../src/lib/cart';
import { addDays, danishToday, formatDanishDate, formatDanishTime, formatKr } from '../../../src/lib/format';
import { useTakeawayDraft } from '../../../src/lib/takeawayDraft';
import { Button, Card, Choice, H2, Loading, Notice, P, Row, Screen, Step, Title } from '../../../src/ui';
import { space } from '../../../src/ui/theme';

const FIRST_SLOT_DAYS = 15; // dækker bestillingshorisonten (højst 14 åbningsdage)

export default function TakeawayStart() {
  const { draft, update } = useTakeawayDraft();
  const [outlets, setOutlets] = useState<TakeawayOutlet[]>();
  const [loaded, setLoaded] = useState<{ outletId: string; menu: MenuItem[] }>();
  const [error, setError] = useState<string>();
  const [slotsChecked, setSlotsChecked] = useState<string>(); // outletId, hvis tider er slået op

  useEffect(() => {
    api<TakeawayOutlet[]>('/takeaway/outlets')
      .then((list) => {
        setOutlets(list);
        if (!draft.outletId || !list.some((o) => o.outletId === draft.outletId)) {
          const first = list.find((o) => o.isDefaultHub) ?? list[0];
          if (first) update({ outletId: first.outletId, outletLabel: `${first.hubCode} · ${first.name}`, cart: {} });
        }
      })
      .catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const outletId = draft.outletId;
    if (!outletId) return;
    api<MenuItem[]>(`/takeaway/menu${qs({ outletId })}`)
      .then((m) => {
        setLoaded({ outletId, menu: m });
        // Fjern retter, der ikke længere er på menuen.
        const cart = Object.fromEntries(Object.entries(draft.cart).filter(([id]) => m.some((x) => x.productId === id)));
        update({ menu: m, cart });
      })
      .catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.outletId]);

  // Forvælg det første ledige afhentningstidspunkt (samme regel som trin 2).
  useEffect(() => {
    const outletId = draft.outletId;
    if (!outletId) return;
    let cancelled = false;
    (async () => {
      const stillValid = draft.pickupAt && new Date(draft.pickupAt).getTime() > Date.now();
      if (stillValid) return setSlotsChecked(outletId);
      const today = danishToday();
      for (let i = 0; i < FIRST_SLOT_DAYS && !cancelled; i++) {
        const day = await api<{ date: string; slots: string[] }>(`/takeaway/slots${qs({ outletId, date: addDays(today, i) })}`);
        if (day.slots.length) {
          if (!cancelled) update({ date: day.date, pickupAt: day.slots[0] });
          break;
        }
      }
      if (!cancelled) setSlotsChecked(outletId);
    })().catch(() => !cancelled && setSlotsChecked(outletId)); // trin 2 viser fejlen, hvis gæsten går videre
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.outletId]);

  const menu = loaded && loaded.outletId === draft.outletId ? loaded.menu : undefined;
  const pickupReady = slotsChecked === draft.outletId && draft.pickupAt && draft.date;
  const count = cartCount(draft.cart);
  return (
    <Screen>
      <Step current={1} total={3} label="Vælg retter" />
      <Title>Bestil takeaway</Title>
      <Notice tone="error">{error}</Notice>
      {outlets ? (
        outlets.length ? (
          <Card>
            <Choice
              label="Afhentningssted"
              options={outlets.map((o) => ({
                value: o.outletId,
                label: `${o.hubCode} · ${o.name}`,
                hint: o.isDefaultHub ? 'Din standard-HUB' : undefined,
              }))}
              value={draft.outletId}
              onChange={(id) => {
                const o = outlets.find((x) => x.outletId === id)!;
                update({ outletId: id, outletLabel: `${o.hubCode} · ${o.name}`, cart: {}, date: undefined, pickupAt: undefined });
              }}
            />
          </Card>
        ) : (
          <Notice tone="warning">Der er ingen salgssteder med takeaway lige nu.</Notice>
        )
      ) : (
        <Loading />
      )}
      {draft.outletId && !menu && !error ? <Loading label="Henter menu…" /> : null}
      {menu?.length === 0 ? <Notice tone="warning">Der er ingen retter på menuen her lige nu.</Notice> : null}
      {menu?.map((item) => {
        const q = draft.cart[item.productId] ?? 0;
        return (
          <Card key={item.productId}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1, minWidth: 180, gap: space.xs }}>
                <H2>{item.name}</H2>
                {item.description ? <P muted>{item.description}</P> : null}
                <P style={{ fontWeight: '700' }}>{formatKr(item.priceOre)}</P>
              </View>
              <Row>
                <Button
                  title="−"
                  accessibilityLabel={`Færre ${item.name}`}
                  variant="secondary"
                  disabled={q === 0}
                  onPress={() => update({ cart: setQuantity(draft.cart, item.productId, q - 1) })}
                  style={{ width: 52 }}
                />
                <P style={{ fontSize: 22, fontWeight: '800', minWidth: 28, textAlign: 'center' }}>{q}</P>
                <Button
                  title="+"
                  accessibilityLabel={`Flere ${item.name}`}
                  disabled={count >= MAX_ITEMS}
                  onPress={() => update({ cart: setQuantity(draft.cart, item.productId, q + 1) })}
                  style={{ width: 52 }}
                />
              </Row>
            </Row>
          </Card>
        );
      })}
      {count >= MAX_ITEMS ? <Notice tone="info">Du kan højst bestille {MAX_ITEMS} retter ad gangen.</Notice> : null}
      {menu?.length ? (
        <Card>
          <P style={{ fontSize: 20, fontWeight: '800' }}>
            {count} {count === 1 ? 'ret' : 'retter'} · {formatKr(cartTotalOre(draft.cart, menu))}
          </P>
          {pickupReady ? (
            <>
              <P>
                Afhentning {formatDanishDate(draft.date!)} kl. {formatDanishTime(draft.pickupAt!)}
              </P>
              <Button title="Videre til betaling" big disabled={count === 0} onPress={() => router.push('/takeaway/pay')} />
              <Button title="Vælg en anden tid" variant="secondary" disabled={count === 0} onPress={() => router.push('/takeaway/time')} />
            </>
          ) : (
            <Button title="Vælg afhentningstid" big disabled={count === 0} onPress={() => router.push('/takeaway/time')} />
          )}
        </Card>
      ) : null}
    </Screen>
  );
}
