// HUB'er og salgssteder: opret, omdøb, aktivér/deaktivér (FR-021).
import React, { useState } from 'react';
import { api } from '../../src/api/client';
import type { Hub, Outlet } from '../../src/api/types';
import { useAction, useLoad } from '../../src/lib/useLoad';
import { Badge, Button, Card, Field, H2, Loading, Notice, P, Row, Screen, Title } from '../../src/ui';

export default function AdminHubs() {
  const { data: hubs, error, reload } = useLoad<Hub[]>('/admin/hubs');
  const { msg, busy, run } = useAction();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [outletNames, setOutletNames] = useState<Record<string, string>>({});

  const createHub = async () => {
    if (await run(() => api('/admin/hubs', { method: 'POST', body: { code: code.trim(), name: name.trim() } }), 'HUB oprettet.')) {
      setCode('');
      setName('');
      reload();
    }
  };
  const toggleHub = async (h: Hub) => {
    await run(
      () => api(`/admin/hubs/${h.id}`, { method: 'PATCH', body: { active: !h.active } }),
      h.active ? `${h.code} er deaktiveret.` : `${h.code} er aktiveret.`,
    );
    reload();
  };
  const toggleOutlet = async (o: Outlet) => {
    await run(
      () => api(`/admin/outlets/${o.id}`, { method: 'PATCH', body: { active: !o.active } }),
      o.active ? `${o.name} er deaktiveret.` : `${o.name} er aktiveret.`,
    );
    reload();
  };
  const createOutlet = async (hubId: string) => {
    const n = (outletNames[hubId] ?? '').trim();
    if (await run(() => api('/admin/outlets', { method: 'POST', body: { hubId, name: n } }), 'Salgssted oprettet.')) {
      setOutletNames((x) => ({ ...x, [hubId]: '' }));
      reload();
    }
  };

  return (
    <Screen wide>
      <Title sub="Deaktiverede HUB'er og salgssteder kan ikke vælges af gæster, men historikken bevares.">HUB&apos;er og salgssteder</Title>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Notice tone="error">{error}</Notice>
      {!hubs && !error ? <Loading /> : null}
      {hubs?.map((h) => (
        <Card key={h.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>
              {h.code} · {h.name}
            </H2>
            <Row>
              <Badge label={h.active ? 'Aktiv' : 'Inaktiv'} tone={h.active ? 'success' : 'neutral'} />
              <Button title={h.active ? 'Deaktivér' : 'Aktivér'} variant="secondary" onPress={() => toggleHub(h)} disabled={busy} />
            </Row>
          </Row>
          {h.outlets.map((o) => (
            <Row key={o.id} style={{ justifyContent: 'space-between' }}>
              <P>
                {o.name} {o.active ? '' : '(inaktiv)'}
              </P>
              <Button title={o.active ? 'Deaktivér' : 'Aktivér'} variant="ghost" onPress={() => toggleOutlet(o)} disabled={busy} />
            </Row>
          ))}
          <Row>
            <Field
              label="Nyt salgssted"
              value={outletNames[h.id] ?? ''}
              onChangeText={(v) => setOutletNames((x) => ({ ...x, [h.id]: v }))}
              placeholder="Fx Kantinen"
            />
            <Button title="Tilføj" onPress={() => createOutlet(h.id)} disabled={busy || !(outletNames[h.id] ?? '').trim()} />
          </Row>
        </Card>
      ))}
      <Card>
        <H2>Ny HUB</H2>
        <Field label="Kode" value={code} onChangeText={setCode} placeholder="Fx HUB4" autoCapitalize="characters" />
        <Field label="Navn" value={name} onChangeText={setName} />
        <Button title="Opret HUB" onPress={createHub} disabled={busy || !code.trim() || !name.trim()} />
      </Card>
    </Screen>
  );
}
