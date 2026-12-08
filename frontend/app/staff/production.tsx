// Produktionsliste: antal pr. ret for dagen og pr. tidspunkt; kommende dage kan vælges (FR-018).
import React, { useEffect, useState } from 'react';
import { api, errorMessage, qs } from '../../src/api/client';
import type { Production } from '../../src/api/types';
import { StaffFilters, useStaffFilters } from '../../src/components/StaffFilters';
import { formatDanishTime } from '../../src/lib/format';
import { Card, H2, Loading, Notice, P, Row, Screen, Title } from '../../src/ui';

export default function ProductionList() {
  const f = useStaffFilters();
  const [loaded, setLoaded] = useState<{ key: string; data?: Production; error?: string }>();
  const key = f.outletId ? `${f.outletId}/${f.date}` : undefined;

  useEffect(() => {
    if (!f.outletId || !key) return;
    api<Production>(`/staff/takeaway/production${qs({ outletId: f.outletId, date: f.date })}`)
      .then((data) => setLoaded({ key, data }))
      .catch((e) => setLoaded({ key, error: errorMessage(e) }));
  }, [f.outletId, f.date, key]);

  const current = loaded?.key === key ? loaded : undefined;
  const data = current?.data;
  const error = current?.error;

  return (
    <Screen wide>
      <Title sub="Summer over betalte bestillinger.">Produktion</Title>
      <StaffFilters f={f} />
      <Notice tone="error">{error}</Notice>
      {f.outletId && !data && !error ? <Loading /> : null}
      {data ? (
        <Card>
          <H2>I alt for dagen</H2>
          {data.totals.length === 0 ? <P muted>Ingen betalte bestillinger.</P> : null}
          {data.totals.map((p) => (
            <Row key={p.productId} style={{ justifyContent: 'space-between' }}>
              <P style={{ fontSize: 20 }}>{p.name}</P>
              <P style={{ fontSize: 24, fontWeight: '900' }}>{p.quantity}</P>
            </Row>
          ))}
        </Card>
      ) : null}
      {data?.bySlot.map((slot) => (
        <Card key={slot.pickupAt}>
          <H2>Kl. {formatDanishTime(slot.pickupAt)}</H2>
          {slot.items.map((p) => (
            <Row key={p.productId} style={{ justifyContent: 'space-between' }}>
              <P>{p.name}</P>
              <P style={{ fontWeight: '800' }}>{p.quantity}</P>
            </Row>
          ))}
        </Card>
      ))}
    </Screen>
  );
}
