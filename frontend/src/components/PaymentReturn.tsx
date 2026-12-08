// Fælles visning efter retur fra Nets: spørger backenden (verify) hvert 2. s i op til 30 s
// (research R3) og viser "afventer", fejl med næste skridt, eller sender videre ved succes.
import React, { useEffect, useRef, useState } from 'react';
import { verifyUntilSettled } from '../lib/poller';
import { failureText } from '../lib/labels';
import { Button, Card, Loading, Notice, P, Screen, Step, Title } from '../ui';

type Result = { status: string; failureReason?: string | null; checkoutUrl?: string | null };

export function PaymentReturn<T extends Result>({
  verify,
  isPending,
  isSuccess,
  onSuccess,
  onRetry,
  onList,
  listLabel,
  cancelled,
}: {
  verify: () => Promise<T>;
  isPending: (r: T) => boolean;
  isSuccess: (r: T) => boolean;
  onSuccess: (r: T) => void;
  onRetry: () => void;
  onList: () => void;
  listLabel: string;
  cancelled: boolean;
}) {
  const [state, setState] = useState<{ phase: 'checking' | 'done'; result?: T; timedOut?: boolean }>({ phase: 'checking' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    verifyUntilSettled(verify, (r) => !isPending(r), { intervalMs: 2000, timeoutMs: 30_000 }).then(({ result, timedOut }) => {
      if (result && isSuccess(result)) onSuccess(result);
      else setState({ phase: 'done', result, timedOut });
    });
  }, [verify, isPending, isSuccess, onSuccess]);

  const r = state.result;
  return (
    <Screen>
      <Step current={3} total={3} label="Bekræftelse" />
      <Title>Betaling</Title>
      {state.phase === 'checking' ? (
        <Card>
          <Loading label={cancelled ? 'Tjekker status…' : 'Betalingen afventer bekræftelse…'} />
          <P muted>Luk ikke siden. Vi spørger Nets, om betalingen er gennemført.</P>
        </Card>
      ) : r && isPending(r) ? (
        <Card>
          <Notice tone="warning">
            Betalingen afventer stadig bekræftelse. Vi tjekker igen automatisk, og du kan se status under {listLabel}.
          </Notice>
          {r.checkoutUrl ? <Button title="Fortsæt betalingen" onPress={() => window.location.assign(r.checkoutUrl!)} /> : null}
          <Button title={`Gå til ${listLabel}`} variant="secondary" onPress={onList} />
        </Card>
      ) : r ? (
        <Card>
          <Notice tone="error">{failureText(r.failureReason)}</Notice>
          <Button title="Prøv igen" onPress={onRetry} big />
          <Button title={`Gå til ${listLabel}`} variant="ghost" onPress={onList} />
        </Card>
      ) : (
        <Card>
          <Notice tone="error">Vi kunne ikke få svar fra betalingen lige nu. Se status under {listLabel} om lidt.</Notice>
          <Button title={`Gå til ${listLabel}`} onPress={onList} />
        </Card>
      )}
    </Screen>
  );
}
