// Profil: standard-HUB og intern gæst via mail hos en lejer (FR-002, FR-003, FR-031).
import React, { useEffect, useState } from 'react';
import { api, errorMessage } from '../../src/api/client';
import type { Hub, User } from '../../src/api/types';
import { useAuth } from '../../src/auth/AuthContext';
import { Badge, Button, Card, Choice, Field, H2, Loading, Notice, P, Row, Screen, Title } from '../../src/ui';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [hubs, setHubs] = useState<Hub[]>();
  const [hubMsg, setHubMsg] = useState<{ tone: 'success' | 'error'; text: string }>();
  const [showInternal, setShowInternal] = useState(false);
  const [workEmail, setWorkEmail] = useState('');
  const [mailMsg, setMailMsg] = useState<{ tone: 'success' | 'error'; text: string }>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Hub[]>('/hubs')
      .then((h) => setHubs(h.filter((x) => x.active)))
      .catch(() => setHubs([]));
  }, []);

  if (!user) return <Loading />;

  const changeHub = async (defaultHubId: string) => {
    setHubMsg(undefined);
    try {
      setUser(await api<User>('/me', { method: 'PATCH', body: { defaultHubId } }));
      setHubMsg({ tone: 'success', text: 'Standard-HUB er gemt.' });
    } catch (e) {
      setHubMsg({ tone: 'error', text: errorMessage(e) });
    }
  };

  const requestLink = async () => {
    setBusy(true);
    setMailMsg(undefined);
    try {
      // Markér, at gæsten mener at være intern; prisen ændres først, når linket er bekræftet.
      if (user.declaredGuestType !== 'internal')
        setUser(await api<User>('/me', { method: 'PATCH', body: { declaredGuestType: 'internal' } }));
      const res = await api<{ message: string }>('/me/guest-type/email-verification', {
        method: 'POST',
        body: { email: workEmail.trim() },
      });
      setMailMsg({ tone: 'success', text: res.message });
    } catch (e) {
      setMailMsg({ tone: 'error', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const confirmedInternal = user.confirmedGuestType === 'internal';
  const pending = user.declaredGuestType === 'internal' && !confirmedInternal;

  return (
    <Screen>
      <Title sub={user.email}>{user.name}</Title>
      <Card>
        <H2>Standard-HUB</H2>
        <P muted>Den HUB, der er forvalgt, når du køber frokost og takeaway.</P>
        {hubs ? (
          <Choice
            options={hubs.map((h) => ({ value: h.id, label: h.code, hint: h.name !== h.code ? h.name : undefined }))}
            value={user.defaultHubId ?? undefined}
            onChange={changeHub}
          />
        ) : (
          <Loading />
        )}
        {hubMsg ? <Notice tone={hubMsg.tone}>{hubMsg.text}</Notice> : null}
      </Card>
      <Card>
        <H2>Gæstetype</H2>
        <Row>
          {confirmedInternal ? (
            <Badge
              label={user.guestTypeConfirmedBy === 'admin' ? 'Intern – bekræftet af administrator' : 'Intern bekræftet'}
              tone="success"
            />
          ) : pending ? (
            <Badge label="Afventer bekræftelse" tone="warning" />
          ) : (
            <Badge label="Ekstern gæst" tone="neutral" />
          )}
        </Row>
        {confirmedInternal ? (
          <P muted>Du betaler intern pris.</P>
        ) : (
          <>
            <P muted>
              Arbejder du hos en af lejerne i huset, betaler du intern pris. Bekræft det med din arbejdsmail – vi sender et link, der virker
              i 24 timer.
            </P>
            {showInternal || pending ? (
              <>
                <Field
                  label="Arbejdsmail"
                  value={workEmail}
                  onChangeText={setWorkEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  inputMode="email"
                />
                <Button title="Send bekræftelseslink" onPress={requestLink} loading={busy} disabled={!workEmail.includes('@')} />
              </>
            ) : (
              <Button title="Jeg arbejder hos en lejer" variant="secondary" onPress={() => setShowInternal(true)} />
            )}
            {mailMsg ? <Notice tone={mailMsg.tone}>{mailMsg.text}</Notice> : null}
          </>
        )}
      </Card>
    </Screen>
  );
}
