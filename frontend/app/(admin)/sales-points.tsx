// Admin: salgssteder med kassenavn (pos_name) og deaktivering (FR-026). pos_name skal være præcis
// navnet i kassefilernes filnavne, så importen kan finde salgsstedet (R9).
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { createSalesPoint, listHubs, listSalesPoints, updateSalesPoint } from '../../src/api/admin';
import type { Hub, SalesPoint } from '../../src/api/admin';
import {
  ActiveBadge,
  BackToAdmin,
  Card,
  CardTitle,
  Meta,
  Notice,
  SectionTitle,
  useAdminData,
} from '../../src/components/admin';
import { ErrorMessage } from '../../src/components/ErrorMessage';
import { Button, Field, Screen, colors } from '../../src/components/ui';

type Edit = { name: string; posName: string };

export default function AdminSalesPoints() {
  const load = useCallback(async (): Promise<{ hubs: Hub[]; points: SalesPoint[] }> => {
    const [hubs, points] = await Promise.all([listHubs(), listSalesPoints()]);
    return { hubs, points };
  }, []);
  const { data, error, notice, busy, run } = useAdminData(load);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [hubId, setHubId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [posName, setPosName] = useState('');

  const editOf = (sp: SalesPoint): Edit =>
    edits[sp.id] ?? { name: sp.name, posName: sp.posName ?? '' };

  return (
    <Screen title="Salgssteder">
      <Notice text={notice} />
      <ErrorMessage error={error} />
      {!data ? <ActivityIndicator /> : null}
      {data?.points.map((sp) => {
        const edit = editOf(sp);
        const changed = edit.name !== sp.name || edit.posName !== (sp.posName ?? '');
        return (
          <Card key={sp.id} muted={!sp.active}>
            <CardTitle>
              {sp.hubCode} · {sp.name}
            </CardTitle>
            <Meta>Kassenavn: {sp.posName}</Meta>
            <ActiveBadge active={sp.active} />
            <Field
              label="Navn"
              value={edit.name}
              onChangeText={(v) => setEdits((e) => ({ ...e, [sp.id]: { ...edit, name: v } }))}
            />
            <Field
              label="Kassenavn (som i kassefilernes filnavn)"
              value={edit.posName}
              autoCapitalize="none"
              onChangeText={(v) => setEdits((e) => ({ ...e, [sp.id]: { ...edit, posName: v } }))}
            />
            <View style={styles.row}>
              <Button
                title="Gem"
                variant="secondary"
                disabled={!changed || !edit.name.trim() || !edit.posName.trim() || busy !== null}
                busy={busy === `save-${sp.id}`}
                onPress={() =>
                  run(
                    `save-${sp.id}`,
                    () =>
                      updateSalesPoint(sp.id, {
                        name: edit.name.trim(),
                        posName: edit.posName.trim(),
                      }),
                    'Salgsstedet er gemt.',
                  )
                }
              />
              <Button
                title={sp.active ? 'Deaktivér' : 'Aktivér'}
                variant="secondary"
                disabled={busy !== null}
                busy={busy === `active-${sp.id}`}
                onPress={() =>
                  run(
                    `active-${sp.id}`,
                    () => updateSalesPoint(sp.id, { active: !sp.active }),
                    sp.active
                      ? `${sp.name} er deaktiveret og kan ikke vælges i appen.`
                      : `${sp.name} er aktivt.`,
                  )
                }
              />
            </View>
          </Card>
        );
      })}

      <SectionTitle>Nyt salgssted</SectionTitle>
      <Text style={styles.label}>HUB</Text>
      <View style={styles.hubs}>
        {data?.hubs.map((hub) => (
          <Pressable
            key={hub.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: hub.id === hubId }}
            onPress={() => setHubId(hub.id)}
            style={[styles.chip, hub.id === hubId && styles.chipOn]}
          >
            <Text style={[styles.chipText, hub.id === hubId && styles.chipTextOn]}>{hub.code}</Text>
          </Pressable>
        ))}
      </View>
      <Field label="Navn" value={name} onChangeText={setName} />
      <Field
        label="Kassenavn (fx HUB2 Cafe)"
        value={posName}
        onChangeText={setPosName}
        autoCapitalize="none"
      />
      <Button
        title="Opret salgssted"
        disabled={!hubId || !name.trim() || !posName.trim() || busy !== null}
        busy={busy === 'create'}
        onPress={async () => {
          if (!hubId) return;
          const ok = await run(
            'create',
            () => createSalesPoint({ hubId, name: name.trim(), posName: posName.trim() }),
            `${name.trim()} er oprettet.`,
          );
          if (ok) {
            setName('');
            setPosName('');
          }
        }}
      />
      <BackToAdmin />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  label: { fontSize: 16, color: colors.text, marginBottom: 6 },
  hubs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 12 },
  chip: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
  },
  chipOn: { backgroundColor: colors.primary },
  chipText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  chipTextOn: { color: colors.white },
});
