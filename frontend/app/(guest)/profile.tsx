// Profil: standard-HUB (FR-002, FR-031). Gæstetyper er fjernet efter feedback 11/12.
import React, { useEffect, useState } from 'react';
import { api, errorMessage } from '../../src/api/client';
import type { Hub, User } from '../../src/api/types';
import { useAuth } from '../../src/auth/AuthContext';
import { Card, Choice, H2, Loading, Notice, P, Screen, Title } from '../../src/ui';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [hubs, setHubs] = useState<Hub[]>();
  const [hubMsg, setHubMsg] = useState<{ tone: 'success' | 'error'; text: string }>();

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
    </Screen>
  );
}
