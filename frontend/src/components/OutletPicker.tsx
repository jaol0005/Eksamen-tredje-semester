// Valg af HUB og salgssted. Standard-HUB og sidst brugte salgssted er forvalgt (FR-002).
import React from 'react';
import { View } from 'react-native';
import type { Hub } from '../api/types';
import { Choice } from '../ui';
import { space } from '../ui/theme';

export function OutletPicker({
  hubs,
  hubId,
  outletId,
  onChange,
}: {
  hubs: Hub[];
  hubId: string | undefined;
  outletId: string | undefined;
  onChange: (hubId: string, outletId: string | undefined) => void;
}) {
  const hub = hubs.find((h) => h.id === hubId);
  const outlets = hub?.outlets.filter((o) => o.active) ?? [];
  return (
    <View style={{ gap: space.md }}>
      <Choice
        label="HUB"
        options={hubs.map((h) => ({ value: h.id, label: h.code, hint: h.name !== h.code ? h.name : undefined }))}
        value={hubId}
        onChange={(id) => {
          const first = hubs.find((h) => h.id === id)?.outlets.find((o) => o.active);
          onChange(id, first?.id);
        }}
      />
      {outlets.length ? (
        <Choice
          label="Salgssted"
          options={outlets.map((o) => ({ value: o.id, label: o.name }))}
          value={outletId}
          onChange={(id) => onChange(hubId!, id)}
        />
      ) : null}
    </View>
  );
}

/** Finder forvalg: sidst brugte aktive salgssted, ellers første salgssted i standard-HUB'en. */
export function defaultSelection(hubs: Hub[], defaultHubId: string | null, lastOutletId?: string): { hubId?: string; outletId?: string } {
  for (const h of hubs) {
    const o = h.outlets.find((x) => x.id === lastOutletId && x.active);
    if (o) return { hubId: h.id, outletId: o.id };
  }
  const hub = hubs.find((h) => h.id === defaultHubId) ?? hubs[0];
  return { hubId: hub?.id, outletId: hub?.outlets.find((o) => o.active)?.id };
}
