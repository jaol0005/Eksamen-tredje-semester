// Takeaway-tider pr. salgssted: ugedage, afhentningsvindue, interval, bestillingsfrist og horisont (FR-024, FR-025).
import React, { useState } from 'react';
import { api } from '../../src/api/client';
import type { TakeawayAdminOutlet, TakeawaySettings } from '../../src/api/types';
import { useAction, useLoad } from '../../src/lib/useLoad';
import { Badge, Button, Card, Choice, Field, H2, Loading, Notice, P, Row, Screen, Title } from '../../src/ui';

const DAYS = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'];
const DEFAULTS: TakeawaySettings = {
  weekdays: [1, 2, 3, 4, 5],
  windowStart: '15:00',
  windowEnd: '17:00',
  slotMinutes: 15,
  orderCutoff: '14:00',
  horizonDays: 5,
};

type Form = { weekdays: number[]; windowStart: string; windowEnd: string; slotMinutes: string; orderCutoff: string; horizonDays: string };

const toForm = (s: TakeawaySettings): Form => ({ ...s, slotMinutes: String(s.slotMinutes), horizonDays: String(s.horizonDays) });

export default function AdminTakeawaySettings() {
  const { data, error, reload } = useLoad<TakeawayAdminOutlet[]>('/admin/takeaway-settings');
  return (
    <Screen wide>
      <Title sub="Ændringer gælder for nye bestillinger. Allerede betalte bestillinger bevares.">Takeaway-tider</Title>
      <Notice tone="error">{error}</Notice>
      {!data && !error ? <Loading /> : null}
      {data?.map((o) => (
        <OutletSettings key={o.outletId} outlet={o} onSaved={reload} />
      ))}
    </Screen>
  );
}

function OutletSettings({ outlet, onSaved }: { outlet: TakeawayAdminOutlet; onSaved: () => void }) {
  const [form, setForm] = useState<Form>(toForm(outlet.settings ?? DEFAULTS));
  const [open, setOpen] = useState(false);
  const { msg, busy, run } = useAction();
  const s = outlet.settings;

  const save = async () => {
    const body: TakeawaySettings = {
      weekdays: [...form.weekdays].sort(),
      windowStart: form.windowStart.trim(),
      windowEnd: form.windowEnd.trim(),
      slotMinutes: Number(form.slotMinutes),
      orderCutoff: form.orderCutoff.trim(),
      horizonDays: Number(form.horizonDays),
    };
    if (await run(() => api(`/admin/outlets/${outlet.outletId}/takeaway-settings`, { method: 'PUT', body }), 'Takeaway-tider er gemt.')) {
      setOpen(false);
      onSaved();
    }
  };

  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <H2>
          {outlet.hubCode} · {outlet.name}
        </H2>
        {s ? <Badge label="Takeaway aktiv" tone="success" /> : <Badge label="Ingen takeaway" tone="neutral" />}
      </Row>
      {s && !open ? (
        <P muted>
          {s.weekdays.map((d) => DAYS[d - 1]).join(', ')} · afhentning {s.windowStart}–{s.windowEnd} hvert {s.slotMinutes}. min · frist{' '}
          {s.orderCutoff} · {s.horizonDays} dage frem
        </P>
      ) : null}
      {open ? (
        <>
          <Row>
            {DAYS.map((label, i) => {
              const day = i + 1;
              const on = form.weekdays.includes(day);
              return (
                <Choice
                  key={day}
                  options={[{ value: String(day), label }]}
                  value={on ? String(day) : undefined}
                  onChange={() => setForm((f) => ({ ...f, weekdays: on ? f.weekdays.filter((x) => x !== day) : [...f.weekdays, day] }))}
                />
              );
            })}
          </Row>
          <Row>
            <Field
              label="Afhentning fra (TT:MM)"
              value={form.windowStart}
              onChangeText={(v) => setForm((f) => ({ ...f, windowStart: v }))}
            />
            <Field label="Afhentning til (TT:MM)" value={form.windowEnd} onChangeText={(v) => setForm((f) => ({ ...f, windowEnd: v }))} />
            <Field
              label="Interval (minutter)"
              value={form.slotMinutes}
              onChangeText={(v) => setForm((f) => ({ ...f, slotMinutes: v }))}
              inputMode="numeric"
            />
          </Row>
          <Row>
            <Field
              label="Bestillingsfrist samme dag (TT:MM)"
              value={form.orderCutoff}
              onChangeText={(v) => setForm((f) => ({ ...f, orderCutoff: v }))}
            />
            <Field
              label="Dage frem (0–14)"
              value={form.horizonDays}
              onChangeText={(v) => setForm((f) => ({ ...f, horizonDays: v }))}
              inputMode="numeric"
            />
          </Row>
          <Row>
            <Button title="Gem" onPress={save} loading={busy} />
            <Button title="Annullér" variant="ghost" onPress={() => setOpen(false)} />
          </Row>
        </>
      ) : (
        <Button title={s ? 'Ret tider' : 'Slå takeaway til'} variant="secondary" onPress={() => setOpen(true)} />
      )}
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </Card>
  );
}
