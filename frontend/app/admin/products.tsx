// Produkter og priser: opret produkt, aktivér/deaktivér og sæt ny pris pr. gæstetype (FR-022).
// En ny pris gælder fra nu; tidligere køb beholder deres pris.
import React, { useState } from 'react';
import { api } from '../../src/api/client';
import type { GuestType, ProductAdmin } from '../../src/api/types';
import { formatKr } from '../../src/lib/format';
import { useAction, useLoad } from '../../src/lib/useLoad';
import { Badge, Button, Card, Choice, Field, H2, Loading, Notice, P, Row, Screen, Title } from '../../src/ui';

// Medarbejdere betaler medarbejderprisen; gæsteprisen gælder gæster, som en medarbejder tager med til frokost.
const PRICE_LABEL: Record<GuestType, string> = { internal: 'Medarbejderpris', external: 'Gæstepris' };

function currentPrice(p: ProductAdmin, guestType: GuestType) {
  return p.prices.find((x) => x.guestType === guestType && x.validTo === null);
}

/** "61,90" eller "61" → 6190 øre; ugyldigt → undefined. */
function parseKr(v: string): number | undefined {
  const m = v
    .trim()
    .replace(/\s|kr\.?/g, '')
    .match(/^(\d+)(?:[,.](\d{1,2}))?$/);
  if (!m) return undefined;
  return Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0'));
}

export default function AdminProducts() {
  const { data: products, error, reload } = useLoad<ProductAdmin[]>('/admin/products');
  const { msg, busy, run } = useAction();
  const [kind, setKind] = useState<'lunch' | 'takeaway'>('takeaway');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceInput, setPriceInput] = useState<Record<string, string>>({});

  const create = async () => {
    const ok = await run(
      () =>
        api('/admin/products', {
          method: 'POST',
          body: { kind, name: name.trim(), ...(description.trim() ? { description: description.trim() } : {}) },
        }),
      'Produkt oprettet. Husk at sætte priser.',
    );
    if (ok) {
      setName('');
      setDescription('');
      reload();
    }
  };
  const toggle = async (p: ProductAdmin) => {
    await run(
      () => api(`/admin/products/${p.id}`, { method: 'PATCH', body: { active: !p.active } }),
      p.active ? `${p.name} er deaktiveret.` : `${p.name} er aktiveret.`,
    );
    reload();
  };
  const setPrice = async (p: ProductAdmin, guestType: GuestType) => {
    const key = `${p.id}:${guestType}`;
    const amountOre = parseKr(priceInput[key] ?? '');
    if (!amountOre) return;
    const ok = await run(
      () => api('/admin/prices', { method: 'POST', body: { productId: p.id, guestType, amountOre } }),
      `Ny ${PRICE_LABEL[guestType].toLowerCase()} for ${p.name}: ${formatKr(amountOre)}.`,
    );
    if (ok) {
      setPriceInput((x) => ({ ...x, [key]: '' }));
      reload();
    }
  };

  return (
    <Screen wide>
      <Title sub="Priser gælder fra det øjeblik, de gemmes. Tidligere køb og bestillinger beholder deres pris.">Produkter og priser</Title>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Notice tone="error">{error}</Notice>
      {!products && !error ? <Loading /> : null}
      {products?.map((p) => (
        <Card key={p.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>{p.name}</H2>
            <Row>
              <Badge label={p.kind === 'lunch' ? 'Frokost' : 'Takeaway'} tone="neutral" />
              <Badge label={p.active ? 'Aktiv' : 'Inaktiv'} tone={p.active ? 'success' : 'neutral'} />
              <Button title={p.active ? 'Deaktivér' : 'Aktivér'} variant="secondary" onPress={() => toggle(p)} disabled={busy} />
            </Row>
          </Row>
          {p.description ? <P muted>{p.description}</P> : null}
          {(p.kind === 'lunch' ? (['internal', 'external'] as const) : (['internal'] as const)).map((gt) => {
            const cur = currentPrice(p, gt);
            const key = `${p.id}:${gt}`;
            return (
              <Row key={gt}>
                <P style={{ minWidth: 160 }}>
                  {PRICE_LABEL[gt]}: {cur ? formatKr(cur.amountOre) : 'ingen pris'}
                </P>
                <Field
                  label="Ny pris (kr.)"
                  value={priceInput[key] ?? ''}
                  onChangeText={(v) => setPriceInput((x) => ({ ...x, [key]: v }))}
                  placeholder="Fx 45,00"
                  inputMode="decimal"
                />
                <Button title="Gem pris" onPress={() => setPrice(p, gt)} disabled={busy || !parseKr(priceInput[key] ?? '')} />
              </Row>
            );
          })}
        </Card>
      ))}
      <Card>
        <H2>Nyt produkt</H2>
        <Choice
          label="Type"
          options={[
            { value: 'takeaway', label: 'Takeaway-ret' },
            { value: 'lunch', label: 'Frokost' },
          ]}
          value={kind}
          onChange={setKind}
        />
        <Field label="Navn" value={name} onChangeText={setName} />
        <Field label="Beskrivelse (valgfri)" value={description} onChangeText={setDescription} />
        <Button title="Opret produkt" onPress={create} disabled={busy || !name.trim()} />
      </Card>
    </Screen>
  );
}
