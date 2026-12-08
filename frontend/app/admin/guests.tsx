// Gæstetyper: gæster, der har angivet intern uden bekræftet mail, og manuel bekræftelse (FR-023).
import React, { useState } from 'react';
import { api, qs } from '../../src/api/client';
import type { User } from '../../src/api/types';
import { useAction, useLoad } from '../../src/lib/useLoad';
import { Badge, Button, Card, Choice, Field, H2, Loading, Notice, P, Row, Screen, Title } from '../../src/ui';

export default function AdminGuests() {
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const path = `/admin/users${qs({ pendingGuestType: filter === 'pending' ? 'true' : undefined, q: search || undefined })}`;
  const { data: users, error, reload } = useLoad<User[]>(path);
  const { msg, busy, run } = useAction();

  const setType = async (u: User, confirmedGuestType: 'internal' | 'external') => {
    await run(
      () => api(`/admin/users/${u.id}/guest-type`, { method: 'POST', body: { confirmedGuestType } }),
      `${u.name} er nu ${confirmedGuestType === 'internal' ? 'intern' : 'ekstern'} gæst.`,
    );
    reload();
  };

  return (
    <Screen wide>
      <Title sub="Gæster, der har angivet, at de arbejder hos en lejer, men ikke har bekræftet med mail. Ændringen gælder for fremtidige køb.">
        Gæstetyper
      </Title>
      <Card>
        <Choice
          options={[
            { value: 'pending', label: 'Afventer bekræftelse' },
            { value: 'all', label: 'Alle brugere' },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <Row>
          <Field label="Søg på navn eller mail" value={q} onChangeText={setQ} onSubmitEditing={() => setSearch(q.trim())} />
          <Button title="Søg" variant="secondary" onPress={() => setSearch(q.trim())} />
        </Row>
      </Card>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Notice tone="error">{error}</Notice>
      {!users && !error ? <Loading /> : null}
      {users?.length === 0 ? <P muted>Ingen brugere matcher.</P> : null}
      {users?.map((u) => (
        <Card key={u.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>{u.name}</H2>
            <Row>
              <Badge label={u.role === 'guest' ? 'Gæst' : u.role === 'staff' ? 'Personale' : 'Administrator'} tone="neutral" />
              {u.role === 'guest' ? (
                <Badge
                  label={u.confirmedGuestType === 'internal' ? 'Intern' : u.declaredGuestType === 'internal' ? 'Angivet intern' : 'Ekstern'}
                  tone={u.confirmedGuestType === 'internal' ? 'success' : u.declaredGuestType === 'internal' ? 'warning' : 'neutral'}
                />
              ) : null}
            </Row>
          </Row>
          <P muted>{u.email}</P>
          {u.role === 'guest' ? (
            <Row>
              {u.confirmedGuestType !== 'internal' ? (
                <Button title="Bekræft som intern" onPress={() => setType(u, 'internal')} disabled={busy} />
              ) : null}
              {u.confirmedGuestType !== 'external' || u.declaredGuestType === 'internal' ? (
                <Button title="Sæt som ekstern" variant="secondary" onPress={() => setType(u, 'external')} disabled={busy} />
              ) : null}
            </Row>
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}
