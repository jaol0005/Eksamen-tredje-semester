// Mine køb: frokostkøb med status. "Vis betalingsskærm" kun ved canShowReceipt (FR-016).
import React, { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { api, errorMessage } from '../../src/api/client';
import type { Purchase } from '../../src/api/types';
import { formatDanishDate, formatKr } from '../../src/lib/format';
import { METHOD_LABEL, PAYMENT_STATUS, failureText } from '../../src/lib/labels';
import { Badge, Button, Card, H2, Loading, Notice, P, Row, Screen, Title } from '../../src/ui';

export default function Purchases() {
  const [items, setItems] = useState<Purchase[]>();
  const [error, setError] = useState<string>();

  useFocusEffect(
    useCallback(() => {
      api<Purchase[]>('/lunch/purchases/mine')
        .then(setItems)
        .catch((e) => setError(errorMessage(e)));
    }, []),
  );

  return (
    <Screen>
      <Title sub="Takeaway-bestillinger finder du under Takeaway → Mine bestillinger.">Mine køb</Title>
      <Notice tone="error">{error}</Notice>
      {!items && !error ? <Loading /> : null}
      {items?.length === 0 ? <P muted>Du har ingen køb endnu.</P> : null}
      {items?.map((p) => {
        const s = PAYMENT_STATUS[p.status];
        return (
          <Card key={p.purchaseId}>
            <Row>
              <Badge label={s.label} tone={s.tone} />
              {p.isTest ? <Badge label="Testbetaling" tone="neutral" /> : null}
            </Row>
            <H2>
              {p.productName}
              {p.guestCount > 0 ? ` + ${p.guestCount} ${p.guestCount === 1 ? 'gæst' : 'gæster'}` : ''} · {formatKr(p.amountOre)}
            </H2>
            <P muted>
              {formatDanishDate(p.serviceDate)} · {p.hub} {p.outlet} · {METHOD_LABEL[p.method]}
            </P>
            {p.status === 'failed' ? <P muted>{failureText(p.failureReason)}</P> : null}
            {p.canShowReceipt ? (
              <Button title="Vis betalingsskærm (gælder hele dagen)" onPress={() => router.push(`/lunch/${p.purchaseId}`)} />
            ) : null}
            {p.status === 'pending' && p.checkoutUrl ? (
              <Button title="Fortsæt betalingen" variant="secondary" onPress={() => window.location.assign(p.checkoutUrl!)} />
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}
