// Medarbejderens forside: dagens ret, "Køb frokost", takeaway og genvej til dagens betalte frokost (FR-016).
// Billetten gælder hele dagen, så den kan vises igen, hvis man går op en gang til (feedback 11/12).
import React, { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { api } from '../../src/api/client';
import type { MenuDay, MenuWeek, Purchase } from '../../src/api/types';
import { useAuth } from '../../src/auth/AuthContext';
import { Badge, Button, Card, H2, P, Row, Screen, Title } from '../../src/ui';
import { colors } from '../../src/ui/theme';
import { danishToday, formatDanishTime } from '../../src/lib/format';

export default function GuestHome() {
  const { user } = useAuth();
  const [todays, setTodays] = useState<Purchase[]>([]);
  const [dish, setDish] = useState<MenuDay | null>();

  useFocusEffect(
    useCallback(() => {
      api<Purchase[]>('/lunch/purchases/mine')
        .then((p) => setTodays(p.filter((x) => x.canShowReceipt)))
        .catch(() => setTodays([]));
      api<MenuWeek>('/menu/week')
        .then((w) => setDish(w.days.find((d) => d.date === danishToday()) ?? null))
        .catch(() => setDish(null));
    }, []),
  );

  return (
    <Screen>
      <Title sub="Velkommen til Madkastellet.">Hej {user?.name.split(' ')[0]}</Title>
      {todays.map((p) => (
        <Card key={p.purchaseId} accent={colors.success}>
          <Row>
            <Badge label="Betalt i dag" tone="success" />
            <Badge label="Gælder hele dagen" tone="info" />
            <Badge label="Testbetaling" tone="warning" />
          </Row>
          <H2>
            {p.productName}
            {p.guestCount > 0 ? ` + ${p.guestCount} ${p.guestCount === 1 ? 'gæst' : 'gæster'}` : ''} · {p.hub} {p.outlet}
          </H2>
          <P muted>Betalt kl. {p.confirmedAt ? formatDanishTime(p.confirmedAt) : ''}</P>
          <Button title="Vis betalingsskærm" onPress={() => router.push(`/lunch/${p.purchaseId}`)} big />
        </Card>
      ))}
      <Card>
        <H2>Frokost</H2>
        {dish ? (
          <P>
            I dag: {dish.title}
            {dish.description ? ` – ${dish.description}` : ''}
          </P>
        ) : null}
        <P muted>Betal på forhånd og vis betalingsskærmen ved kassen. Har du gæster med, kan du betale for dem samtidig.</P>
        <Button title="Køb frokost" onPress={() => router.push('/lunch')} big />
        <Button title="Se ugens menu" onPress={() => router.push('/menu')} variant="ghost" />
      </Card>
      <Card>
        <H2>Takeaway</H2>
        <P muted>Bestil aftensmad og hent den i kantinen på et tidspunkt, der passer dig.</P>
        <Button title="Bestil takeaway" onPress={() => router.push('/takeaway')} big variant="secondary" />
        <Button title="Mine bestillinger" onPress={() => router.push('/takeaway/mine')} variant="ghost" />
      </Card>
    </Screen>
  );
}
