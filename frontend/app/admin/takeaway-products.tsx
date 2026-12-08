// Takeaway-retter pr. salgssted: hvilke retter kan bestilles hvor (FR-023).
import React, { useState } from 'react';
import { api } from '../../src/api/client';
import type { ProductAdmin, TakeawayAdminOutlet } from '../../src/api/types';
import { formatKr } from '../../src/lib/format';
import { useAction, useLoad } from '../../src/lib/useLoad';
import { Badge, Button, Card, Choice, H2, Loading, Notice, P, Row, Screen, Title } from '../../src/ui';

export default function AdminTakeawayProducts() {
  const products = useLoad<ProductAdmin[]>('/admin/products');
  const outlets = useLoad<TakeawayAdminOutlet[]>('/admin/takeaway-settings');
  const { msg, busy, run } = useAction();
  // Ændringer, der ikke er gemt endnu; ellers vises det gemte fra serveren.
  const [edits, setEdits] = useState<Record<string, string[]>>({});
  const saved = (productId: string) => outlets.data?.filter((o) => o.productIds.includes(productId)).map((o) => o.outletId) ?? [];
  const selectedFor = (productId: string) => edits[productId] ?? saved(productId);

  const takeaway = products.data?.filter((p) => p.kind === 'takeaway') ?? [];

  const toggle = (productId: string, outletId: string) => {
    const cur = selectedFor(productId);
    setEdits((e) => ({ ...e, [productId]: cur.includes(outletId) ? cur.filter((x) => x !== outletId) : [...cur, outletId] }));
  };

  const save = async (p: ProductAdmin) => {
    const ok = await run(
      () => api(`/admin/products/${p.id}/outlets`, { method: 'PUT', body: { outletIds: selectedFor(p.id) } }),
      `Salgssteder for ${p.name} er gemt.`,
    );
    if (ok) {
      setEdits((e) => Object.fromEntries(Object.entries(e).filter(([id]) => id !== p.id)));
      outlets.reload();
    }
  };

  const error = products.error ?? outlets.error;
  return (
    <Screen wide>
      <Title sub="Vælg, på hvilke salgssteder hver ret kan bestilles. Nye retter og priser oprettes under Produkter og priser.">
        Takeaway-retter
      </Title>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Notice tone="error">{error}</Notice>
      {(!products.data || !outlets.data) && !error ? <Loading /> : null}
      {outlets.data
        ? takeaway.map((p) => {
            const ext = p.prices.find((x) => x.guestType === 'external' && x.validTo === null);
            return (
              <Card key={p.id}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <H2>{p.name}</H2>
                  <Row>
                    {ext ? <P muted>{formatKr(ext.amountOre)} (ekstern)</P> : <Badge label="Mangler pris" tone="warning" />}
                    {!p.active ? <Badge label="Inaktiv" tone="neutral" /> : null}
                  </Row>
                </Row>
                <MultiChoice
                  options={outlets.data!.map((o) => ({ value: o.outletId, label: `${o.hubCode} · ${o.name}` }))}
                  values={selectedFor(p.id)}
                  onToggle={(id) => toggle(p.id, id)}
                />
                <Button title="Gem" onPress={() => save(p)} disabled={busy} />
              </Card>
            );
          })
        : null}
    </Screen>
  );
}

function MultiChoice({
  options,
  values,
  onToggle,
}: {
  options: { value: string; label: string }[];
  values: string[];
  onToggle: (v: string) => void;
}) {
  // Genbruger Choice-udseendet; hver knap slås til og fra.
  return (
    <Row>
      {options.map((o) => (
        <Choice
          key={o.value}
          options={[{ value: o.value, label: `${values.includes(o.value) ? '✓ ' : ''}${o.label}` }]}
          value={values.includes(o.value) ? o.value : undefined}
          onChange={onToggle}
        />
      ))}
    </Row>
  );
}
