// Takeaway, trin 2: dag og afhentningstidspunkt; første ledige er forvalgt (FR-005–FR-007).
import React, { useEffect, useState } from 'react';
import { Redirect, router } from 'expo-router';
import { api, errorMessage, qs } from '../../../src/api/client';
import { addDays, danishToday, formatDanishDate, formatDanishTime } from '../../../src/lib/format';
import { cartCount } from '../../../src/lib/cart';
import { useTakeawayDraft } from '../../../src/lib/takeawayDraft';
import { Button, Card, Choice, Loading, Notice, P, Screen, Step, Title } from '../../../src/ui';

type Day = { date: string; cutoffPassed: boolean; slots: string[] };
const DAYS_AHEAD = 15; // dækker bestillingshorisonten (højst 14 åbningsdage)

export default function TakeawayTime() {
  const { draft, update } = useTakeawayDraft();
  const [days, setDays] = useState<Day[]>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!draft.outletId) return;
    const today = danishToday();
    Promise.all(
      Array.from({ length: DAYS_AHEAD }, (_, i) => api<Day>(`/takeaway/slots${qs({ outletId: draft.outletId, date: addDays(today, i) })}`)),
    )
      .then((all) => {
        const open = all.filter((d) => d.slots.length > 0);
        setDays(open);
        const current = open.find((d) => d.date === draft.date && d.slots.includes(draft.pickupAt ?? ''));
        if (!current && open[0]) update({ date: open[0].date, pickupAt: open[0].slots[0] });
      })
      .catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.outletId]);

  if (!draft.outletId || cartCount(draft.cart) === 0) return <Redirect href="/takeaway" />;

  const day = days?.find((d) => d.date === draft.date);
  return (
    <Screen>
      <Step current={2} total={3} label="Afhentning" />
      <Title sub={draft.outletLabel}>Hvornår vil du hente?</Title>
      <Notice tone="error">{error}</Notice>
      {!days && !error ? <Loading label="Finder ledige tider…" /> : null}
      {days?.length === 0 ? (
        <Notice tone="warning">Der er ingen ledige afhentningstider de næste dage. Prøv et andet salgssted.</Notice>
      ) : null}
      {days?.length ? (
        <Card>
          <Choice
            label="Dag"
            options={days.map((d) => ({ value: d.date, label: formatDanishDate(d.date) }))}
            value={draft.date}
            onChange={(date) => update({ date, pickupAt: days.find((d) => d.date === date)?.slots[0] })}
          />
          {day ? (
            <Choice
              label="Tidspunkt"
              options={day.slots.map((s) => ({ value: s, label: formatDanishTime(s) }))}
              value={draft.pickupAt}
              onChange={(pickupAt) => update({ pickupAt })}
            />
          ) : null}
          <P muted>Kun tidspunkter, der stadig kan bestilles, vises. Hent maden i kantinen på det valgte tidspunkt.</P>
        </Card>
      ) : null}
      <Button title="Videre til betaling" big disabled={!draft.pickupAt} onPress={() => router.push('/takeaway/pay')} />
      <Button title="Tilbage" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
