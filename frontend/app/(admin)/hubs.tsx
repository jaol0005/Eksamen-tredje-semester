// Admin: HUB'er (FR-026). Opret, omdøb og deaktivér. En deaktiveret HUB vises ikke for gæster.
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { createHub, listHubs, updateHub } from '../../src/api/admin';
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
import { Button, Field, Screen } from '../../src/components/ui';

export default function AdminHubs() {
  const { data, error, notice, busy, run } = useAdminData(listHubs);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});

  return (
    <Screen title="HUB'er">
      <Notice text={notice} />
      <ErrorMessage error={error} />
      {!data ? <ActivityIndicator /> : null}
      {data?.map((hub) => (
        <Card key={hub.id} muted={!hub.active}>
          <CardTitle>
            {hub.code} · {hub.name}
          </CardTitle>
          <Meta>
            {(hub.salesPoints ?? []).map((sp) => sp.name).join(', ') || 'Ingen salgssteder'}
          </Meta>
          <ActiveBadge active={hub.active} />
          <Field
            label="Navn"
            value={names[hub.id] ?? hub.name}
            onChangeText={(v) => setNames((n) => ({ ...n, [hub.id]: v }))}
          />
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button
              title="Gem navn"
              variant="secondary"
              disabled={!names[hub.id]?.trim() || names[hub.id] === hub.name || busy !== null}
              busy={busy === `name-${hub.id}`}
              onPress={() =>
                run(
                  `name-${hub.id}`,
                  () => updateHub(hub.id, { name: names[hub.id].trim() }),
                  'Navnet er gemt.',
                )
              }
            />
            <Button
              title={hub.active ? 'Deaktivér' : 'Aktivér'}
              variant="secondary"
              disabled={busy !== null}
              busy={busy === `active-${hub.id}`}
              onPress={() =>
                run(
                  `active-${hub.id}`,
                  () => updateHub(hub.id, { active: !hub.active }),
                  hub.active ? `${hub.code} er deaktiveret.` : `${hub.code} er aktiv.`,
                )
              }
            />
          </View>
        </Card>
      ))}

      <SectionTitle>Ny HUB</SectionTitle>
      <Field
        label="Kode (store bogstaver og tal, fx HUB4)"
        value={code}
        onChangeText={(v) => setCode(v.toUpperCase())}
        autoCapitalize="characters"
      />
      <Field label="Navn" value={name} onChangeText={setName} />
      <Button
        title="Opret HUB"
        disabled={!code.trim() || !name.trim() || busy !== null}
        busy={busy === 'create'}
        onPress={async () => {
          const ok = await run(
            'create',
            () => createHub({ code: code.trim(), name: name.trim() }),
            `${code.trim()} er oprettet.`,
          );
          if (ok) {
            setCode('');
            setName('');
          }
        }}
      />
      <BackToAdmin />
    </Screen>
  );
}
