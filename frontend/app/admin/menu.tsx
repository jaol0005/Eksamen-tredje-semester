// Ugens menu for admin: se, hvad der er hentet, og hent den igen fra menu-API'et (feedback 11/12).
import React from 'react';
import { api } from '../../src/api/client';
import type { MenuWeek } from '../../src/api/types';
import { WeekMenu } from '../../src/components/WeekMenu';
import { formatDanishDateTime } from '../../src/lib/format';
import { useAction, useLoad } from '../../src/lib/useLoad';
import { Button, Card, H2, Loading, Notice, P, Screen, Title } from '../../src/ui';

export default function AdminMenu() {
  const { data: week, error, reload } = useLoad<MenuWeek>('/menu/week');
  const { msg, busy, run } = useAction();

  const refresh = async () => {
    if (await run(() => api('/admin/menu/refresh', { method: 'POST', body: {} }), 'Denne og næste uges menu er hentet.')) reload();
  };

  return (
    <Screen>
      <Title sub="Menuen hentes automatisk fra menu-API'et hver søndag for den kommende uge.">Ugens menu</Title>
      <Card>
        <H2>Hent menuen nu</H2>
        <P muted>{week?.fetchedAt ? `Sidst hentet ${formatDanishDateTime(week.fetchedAt)}.` : 'Menuen er ikke hentet endnu.'}</P>
        <Button title="Hent denne og næste uge" onPress={refresh} loading={busy} />
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      </Card>
      <Notice tone="error">{error}</Notice>
      {!week && !error ? <Loading /> : null}
      {week ? <WeekMenu week={week} /> : null}
    </Screen>
  );
}
