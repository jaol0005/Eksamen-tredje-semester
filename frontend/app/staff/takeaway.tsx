// Køkkenets oversigt over betalte bestillinger pr. salgssted og dag. Opdateres hvert 10. sekund
// (ETag → 304 når intet er ændret), så nye bestillinger vises inden for 30 s (FR-016, FR-017, FR-019,
// FR-020, SC-003, research R5). Knapperne "Klar" og "Udleveret" og søgning på T-nummer eller navn.
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { api, apiConditional, errorMessage, qs } from '../../src/api/client';
import type { StaffOrder } from '../../src/api/types';
import { StaffFilters, useStaffFilters } from '../../src/components/StaffFilters';
import { formatDanishTime } from '../../src/lib/format';
import { ORDER_STATUS } from '../../src/lib/labels';
import { startPolling } from '../../src/lib/poller';
import { Badge, Button, Card, Field, Notice, P, Row, Screen, Title } from '../../src/ui';
import { colors, space } from '../../src/ui/theme';

const POLL_MS = 10_000;

export default function StaffOrders() {
  const f = useStaffFilters();
  const [loaded, setLoaded] = useState<{ path: string; orders: StaffOrder[] }>();
  const [updatedAt, setUpdatedAt] = useState<Date>();
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string>();
  const [busyId, setBusyId] = useState<string>();
  const [tick, setTick] = useState(0);

  const path = f.outletId ? `/staff/takeaway/orders${qs({ outletId: f.outletId, date: f.date })}` : undefined;

  useEffect(() => {
    if (!path) return;
    let tag: string | undefined;
    return startPolling(
      async () => {
        const res = await apiConditional<StaffOrder[]>(path, tag);
        tag = res.etag;
        setUpdatedAt(new Date());
        setError(undefined);
        return res.notModified ? undefined : res.data;
      },
      (orders) => setLoaded({ path, orders }),
      POLL_MS,
      (e) => setError(`Kunne ikke opdatere: ${errorMessage(e)}`),
    );
  }, [path, tick]);

  const act = useCallback(async (order: StaffOrder, action: 'ready' | 'handed-out') => {
    setBusyId(order.id);
    try {
      await api(`/staff/takeaway/orders/${order.id}/${action}`, { method: 'POST' });
      setTick((x) => x + 1); // hent med det samme
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(undefined);
    }
  }, []);

  const orders = loaded && loaded.path === path ? loaded.orders : undefined;
  const q = search.trim().toLowerCase();
  const shown = orders?.filter((o) => !q || o.orderNumber.toLowerCase().includes(q) || o.guestName.toLowerCase().includes(q)) ?? [];
  const waiting = orders?.filter((o) => o.status === 'paid' || o.status === 'ready').length ?? 0;

  return (
    <Screen wide>
      <Title sub={updatedAt ? `Opdateret kl. ${formatDanishTime(updatedAt, true)} · opdateres hvert 10. sekund` : undefined}>
        Takeaway-bestillinger
      </Title>
      <StaffFilters f={f} />
      <Notice tone="error">{error}</Notice>
      {orders ? (
        <Row>
          <Badge label={`${orders.length} ${orders.length === 1 ? 'bestilling' : 'bestillinger'}`} tone="neutral" />
          <Badge label={`${waiting} ikke udleveret`} tone="info" />
        </Row>
      ) : null}
      <Field label="Søg på T-nummer eller navn" value={search} onChangeText={setSearch} placeholder="Fx T-004 eller Anna" />
      {orders && shown.length === 0 ? (
        <P muted>{q ? 'Ingen bestillinger matcher søgningen.' : 'Ingen betalte bestillinger for dagen endnu.'}</P>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        {shown.map((o) => {
          const s = ORDER_STATUS[o.status];
          const done = o.status === 'handed_out' || o.status === 'not_collected';
          return (
            <Card
              key={o.id}
              accent={o.status === 'ready' ? colors.success : o.status === 'paid' ? colors.info : colors.border}
              style={{ flexGrow: 1, flexBasis: 320, maxWidth: 560, opacity: done ? 0.7 : 1 }}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <P style={{ fontSize: 32, fontWeight: '900' }}>{o.orderNumber}</P>
                <P style={{ fontSize: 24, fontWeight: '800' }}>kl. {formatDanishTime(o.pickupAt)}</P>
              </Row>
              <Row>
                <Badge label={s.label} tone={s.tone} />
                <P style={{ fontWeight: '700' }}>{o.guestName}</P>
              </Row>
              {o.lines.map((l) => (
                <P key={l.productId} style={{ fontSize: 18 }}>
                  {l.quantity} × {l.name}
                </P>
              ))}
              {!done ? (
                <Row>
                  {o.status === 'paid' ? (
                    <Button title="Klar" onPress={() => act(o, 'ready')} loading={busyId === o.id} style={{ flexGrow: 1 }} big />
                  ) : null}
                  <Button
                    title="Udleveret"
                    variant="secondary"
                    onPress={() => act(o, 'handed-out')}
                    loading={busyId === o.id}
                    style={{ flexGrow: 1 }}
                    big
                  />
                </Row>
              ) : null}
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
