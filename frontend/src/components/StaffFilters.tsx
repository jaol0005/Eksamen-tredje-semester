// Valg af salgssted og dag for køkkenets sider. Salgsstedet huskes på tabletten.
import React, { useEffect, useState } from 'react';
import { api, errorMessage } from '../api/client';
import { storage } from '../api/storage';
import { addDays, capitalize, danishToday, formatDanishDate } from '../lib/format';
import { Button, Card, Choice, Loading, Notice, P, Row } from '../ui';

export type StaffOutlet = { outletId: string; name: string; hubCode: string };
const KEY = 'madkastellet.staffOutlet';

export function useStaffFilters() {
  const [outlets, setOutlets] = useState<StaffOutlet[]>();
  const [outletId, setOutletIdState] = useState<string>();
  const [date, setDate] = useState(danishToday());
  const [error, setError] = useState<string>();

  useEffect(() => {
    api<StaffOutlet[]>('/staff/takeaway/outlets')
      .then((list) => {
        setOutlets(list);
        const saved = storage.get(KEY);
        setOutletIdState(list.find((o) => o.outletId === saved)?.outletId ?? list[0]?.outletId);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const setOutletId = (id: string) => {
    storage.set(KEY, id);
    setOutletIdState(id);
  };
  return { outlets, outletId, setOutletId, date, setDate, error };
}

export function StaffFilters({ f }: { f: ReturnType<typeof useStaffFilters> }) {
  if (f.error) return <Notice tone="error">{f.error}</Notice>;
  if (!f.outlets) return <Loading />;
  if (f.outlets.length === 0)
    return <Notice tone="warning">Du er ikke tilknyttet et salgssted med takeaway. Kontakt en administrator.</Notice>;
  const today = danishToday();
  return (
    <Card>
      {f.outlets.length > 1 ? (
        <Choice
          options={f.outlets.map((o) => ({ value: o.outletId, label: `${o.hubCode} · ${o.name}` }))}
          value={f.outletId}
          onChange={f.setOutletId}
        />
      ) : (
        <P style={{ fontWeight: '700' }}>
          {f.outlets[0].hubCode} · {f.outlets[0].name}
        </P>
      )}
      <Row>
        <Button title="‹ Forrige dag" variant="secondary" onPress={() => f.setDate(addDays(f.date, -1))} />
        <P style={{ fontWeight: '800', fontSize: 18 }}>
          {f.date === today ? `I dag, ${formatDanishDate(f.date)}` : capitalize(formatDanishDate(f.date))}
        </P>
        <Button title="Næste dag ›" variant="secondary" onPress={() => f.setDate(addDays(f.date, 1))} />
        {f.date !== today ? <Button title="I dag" variant="ghost" onPress={() => f.setDate(today)} /> : null}
      </Row>
    </Card>
  );
}
