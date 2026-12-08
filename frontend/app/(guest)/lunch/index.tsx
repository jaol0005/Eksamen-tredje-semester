// Køb frokost, trin 1: salgssted og frokost med pris (FR-002, FR-004–FR-006, FR-031).
import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { api, errorMessage, qs } from '../../../src/api/client';
import type { GuestType, Hub, Outlet, ProductWithPrice } from '../../../src/api/types';
import { useAuth } from '../../../src/auth/AuthContext';
import { OutletPicker, defaultSelection } from '../../../src/components/OutletPicker';
import { formatKr } from '../../../src/lib/format';
import { lastOutlet } from '../../../src/lib/lastOutlet';
import { Button, Card, H2, Loading, Notice, P, Screen, Step, Title } from '../../../src/ui';

type Menu = { outlet: Outlet; guestType: GuestType; items: ProductWithPrice[] };

export default function LunchStart() {
  const { user } = useAuth();
  const [hubs, setHubs] = useState<Hub[]>();
  const [sel, setSel] = useState<{ hubId?: string; outletId?: string }>({});
  const [loaded, setLoaded] = useState<{ outletId: string; menu?: Menu; error?: string }>();
  const [hubError, setHubError] = useState<string>();

  useEffect(() => {
    api<Hub[]>('/hubs')
      .then((h) => {
        const active = h.filter((x) => x.active);
        setHubs(active);
        setSel(defaultSelection(active, user?.defaultHubId ?? null, lastOutlet.get()));
      })
      .catch((e) => setHubError(errorMessage(e)));
  }, [user?.defaultHubId]);

  useEffect(() => {
    const outletId = sel.outletId;
    if (!outletId) return;
    api<Menu>(`/lunch/menu${qs({ outletId })}`)
      .then((menu) => setLoaded({ outletId, menu }))
      .catch((e) => setLoaded({ outletId, error: errorMessage(e) }));
  }, [sel.outletId]);

  // Kun menuen for det valgte salgssted vises (ikke den forrige, mens den nye hentes).
  const current = loaded?.outletId === sel.outletId ? loaded : undefined;
  const menu = current?.menu;
  const error = hubError ?? current?.error;
  const item = menu?.items[0];

  return (
    <Screen>
      <Step current={1} total={3} label="Vælg sted" />
      <Title>Køb frokost</Title>
      {hubs ? (
        <Card>
          <OutletPicker hubs={hubs} hubId={sel.hubId} outletId={sel.outletId} onChange={(hubId, outletId) => setSel({ hubId, outletId })} />
        </Card>
      ) : (
        <Loading />
      )}
      <Notice tone="error">{error}</Notice>
      {sel.outletId && !menu && !error ? <Loading /> : null}
      {menu && !item ? <Notice tone="warning">Der er ingen frokost til salg her lige nu.</Notice> : null}
      {item ? (
        <Card>
          <H2>{item.name}</H2>
          {item.description ? <P muted>{item.description}</P> : null}
          <P style={{ fontSize: 28, fontWeight: '800' }}>{formatKr(item.priceOre)}</P>
          <P muted>
            {menu?.guestType === 'internal'
              ? 'Intern pris – du er bekræftet som intern gæst.'
              : 'Ekstern pris. Arbejder du hos en lejer? Bekræft det under Profil.'}
          </P>
          <Button
            title="Fortsæt til betaling"
            big
            onPress={() => {
              lastOutlet.set(sel.outletId!);
              router.push(`/lunch/pay${qs({ outletId: sel.outletId, productId: item.id })}` as never);
            }}
          />
        </Card>
      ) : null}
    </Screen>
  );
}
