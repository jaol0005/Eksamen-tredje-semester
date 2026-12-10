// Admin: lejere og deres maildomæner (FR-026). En gæst med en verificeret arbejdsmail på et
// domæne fra en aktiv lejer bliver intern automatisk (FR-005a).
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { createTenant, listTenants, updateTenant } from '../../src/api/admin';
import type { Tenant } from '../../src/api/admin';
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

/** 'Nordlys.dk, @havblik.dk' → ['nordlys.dk', 'havblik.dk'] */
function parseDomains(input: string): string[] {
  return input
    .split(/[\s,;]+/)
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
}

export default function AdminTenants() {
  const { data, error, notice, busy, run } = useAdminData(listTenants);
  const [domainEdits, setDomainEdits] = useState<Record<string, string>>({});
  const [name, setName] = useState('');
  const [domains, setDomains] = useState('');

  const domainsOf = (t: Tenant) => domainEdits[t.id] ?? t.domains.join(', ');

  return (
    <Screen title="Lejere">
      <Notice text={notice} />
      <ErrorMessage error={error} />
      {!data ? <ActivityIndicator /> : null}
      {data?.map((tenant) => {
        const list = parseDomains(domainsOf(tenant));
        const changed = list.join(',') !== tenant.domains.join(',');
        return (
          <Card key={tenant.id} muted={!tenant.active}>
            <CardTitle>{tenant.name}</CardTitle>
            <Meta>{tenant.domains.join(', ')}</Meta>
            <ActiveBadge active={tenant.active} />
            <Field
              label="Maildomæner (adskilt med komma)"
              value={domainsOf(tenant)}
              autoCapitalize="none"
              onChangeText={(v) => setDomainEdits((e) => ({ ...e, [tenant.id]: v }))}
            />
            <View style={styles.row}>
              <Button
                title="Gem domæner"
                variant="secondary"
                disabled={!changed || list.length === 0 || busy !== null}
                busy={busy === `domains-${tenant.id}`}
                onPress={() =>
                  run(
                    `domains-${tenant.id}`,
                    () => updateTenant(tenant.id, { domains: list }),
                    'Domænerne er gemt.',
                  )
                }
              />
              <Button
                title={tenant.active ? 'Deaktivér' : 'Aktivér'}
                variant="secondary"
                disabled={busy !== null}
                busy={busy === `active-${tenant.id}`}
                onPress={() =>
                  run(
                    `active-${tenant.id}`,
                    () => updateTenant(tenant.id, { active: !tenant.active }),
                    tenant.active ? `${tenant.name} er deaktiveret.` : `${tenant.name} er aktiv.`,
                  )
                }
              />
            </View>
          </Card>
        );
      })}

      <SectionTitle>Ny lejer</SectionTitle>
      <Field label="Navn" value={name} onChangeText={setName} />
      <Field
        label="Maildomæner (fx nordlys.dk, nordlys.com)"
        value={domains}
        onChangeText={setDomains}
        autoCapitalize="none"
      />
      <Text style={styles.hint}>Skriv domænet uden @. Store bogstaver laves om til små.</Text>
      <Button
        title="Opret lejer"
        disabled={!name.trim() || parseDomains(domains).length === 0 || busy !== null}
        busy={busy === 'create'}
        onPress={async () => {
          const ok = await run(
            'create',
            () => createTenant({ name: name.trim(), domains: parseDomains(domains) }),
            `${name.trim()} er oprettet.`,
          );
          if (ok) {
            setName('');
            setDomains('');
          }
        }}
      />
      <BackToAdmin />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  hint: { fontSize: 14, color: colors.muted, marginBottom: 8 },
});
