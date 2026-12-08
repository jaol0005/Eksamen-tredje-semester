// Lejere og deres maildomæner. Gæster med mail på et aktivt domæne kan bekræfte sig som interne (FR-003, FR-023).
import React, { useState } from 'react';
import { api } from '../../src/api/client';
import type { Lessee } from '../../src/api/types';
import { useAction, useLoad } from '../../src/lib/useLoad';
import { Badge, Button, Card, Field, H2, Loading, Notice, P, Row, Screen, Title } from '../../src/ui';

const splitDomains = (v: string) =>
  v
    .split(/[\s,;]+/)
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);

export default function AdminLessees() {
  const { data: lessees, error, reload } = useLoad<Lessee[]>('/admin/lessees');
  const { msg, busy, run } = useAction();
  const [name, setName] = useState('');
  const [domains, setDomains] = useState('');
  const [edit, setEdit] = useState<Record<string, string>>({});

  const create = async () => {
    if (
      await run(
        () => api('/admin/lessees', { method: 'POST', body: { name: name.trim(), domains: splitDomains(domains) } }),
        'Lejer oprettet.',
      )
    ) {
      setName('');
      setDomains('');
      reload();
    }
  };
  const save = async (l: Lessee) => {
    if (
      await run(
        () => api(`/admin/lessees/${l.id}`, { method: 'PATCH', body: { domains: splitDomains(edit[l.id] ?? '') } }),
        `Domæner for ${l.name} er gemt.`,
      )
    ) {
      setEdit((x) => {
        const n = { ...x };
        delete n[l.id];
        return n;
      });
      reload();
    }
  };
  const toggle = async (l: Lessee) => {
    await run(
      () => api(`/admin/lessees/${l.id}`, { method: 'PATCH', body: { active: !l.active } }),
      l.active ? `${l.name} er deaktiveret.` : `${l.name} er aktiveret.`,
    );
    reload();
  };

  return (
    <Screen wide>
      <Title sub="Skriv domæner adskilt af komma, fx firma.dk, firma.com">Lejere</Title>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Notice tone="error">{error}</Notice>
      {!lessees && !error ? <Loading /> : null}
      {lessees?.map((l) => (
        <Card key={l.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>{l.name}</H2>
            <Row>
              <Badge label={l.active ? 'Aktiv' : 'Inaktiv'} tone={l.active ? 'success' : 'neutral'} />
              <Button title={l.active ? 'Deaktivér' : 'Aktivér'} variant="secondary" onPress={() => toggle(l)} disabled={busy} />
            </Row>
          </Row>
          {edit[l.id] === undefined ? (
            <Row>
              <P muted>Domæner: {l.domains.join(', ') || 'ingen'}</P>
              <Button title="Ret domæner" variant="ghost" onPress={() => setEdit((x) => ({ ...x, [l.id]: l.domains.join(', ') }))} />
            </Row>
          ) : (
            <Row>
              <Field label="Domæner" value={edit[l.id]} onChangeText={(v) => setEdit((x) => ({ ...x, [l.id]: v }))} autoCapitalize="none" />
              <Button title="Gem" onPress={() => save(l)} disabled={busy} />
            </Row>
          )}
        </Card>
      ))}
      <Card>
        <H2>Ny lejer</H2>
        <Field label="Navn" value={name} onChangeText={setName} />
        <Field label="Domæner" value={domains} onChangeText={setDomains} autoCapitalize="none" placeholder="firma.dk" />
        <Button title="Opret lejer" onPress={create} disabled={busy || !name.trim()} />
      </Card>
    </Screen>
  );
}
