// Admin: produkter, priser og prishistorik (FR-008, FR-026). En ny pris gælder fra nu og lukker
// den gældende. Tidligere betalinger beholder deres beløb.
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  createPrice,
  createProduct,
  listProducts,
  parseKr,
  updateProduct,
} from '../../src/api/admin';
import type { GuestType, Price, ProductAdmin } from '../../src/api/admin';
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
import { formatDanishDateTime } from '../../src/lib/danish-time';
import { formatKr } from '../../src/lib/format';

const GUEST_LABEL: Record<GuestType, string> = { internal: 'Intern', external: 'Ekstern' };

function isCurrent(p: Price, now = Date.now()) {
  return (
    new Date(p.validFrom).getTime() <= now && (!p.validTo || new Date(p.validTo).getTime() > now)
  );
}

function PriceRows({ product }: { product: ProductAdmin }) {
  return (
    <View style={styles.history}>
      {(['external', 'internal'] as const).map((type) => (
        <View key={type} style={{ marginBottom: 6 }}>
          <Text style={styles.historyTitle}>{GUEST_LABEL[type]}</Text>
          {product.prices
            .filter((p) => p.guestType === type)
            .map((p) => (
              <Text key={p.id} style={[styles.historyRow, isCurrent(p) && styles.current]}>
                {formatKr(p.amountOre)} · fra {formatDanishDateTime(p.validFrom)}
                {p.validTo ? ` til ${formatDanishDateTime(p.validTo)}` : ''}
                {isCurrent(p) ? ' (gældende)' : ''}
              </Text>
            ))}
        </View>
      ))}
    </View>
  );
}

export default function AdminProducts() {
  const { data, error, notice, busy, run } = useAdminData(listProducts);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [name, setName] = useState('');
  // Fase 2 (T057): type ved oprettelse og filter på type.
  const [kind, setKind] = useState<'lunch' | 'takeaway'>('lunch');
  const [filter, setFilter] = useState<'all' | 'lunch' | 'takeaway'>('all');

  return (
    <Screen title="Produkter og priser">
      <Notice text={notice} />
      <ErrorMessage error={error} />
      {!data ? <ActivityIndicator /> : null}
      <View style={styles.filters}>
        {(
          [
            ['all', 'Alle'],
            ['lunch', 'Frokost'],
            ['takeaway', 'Takeaway'],
          ] as const
        ).map(([k, label]) => (
          <Button
            key={k}
            title={label}
            variant={filter === k ? 'primary' : 'secondary'}
            onPress={() => setFilter(k)}
          />
        ))}
      </View>
      {data
        ?.filter((p) => filter === 'all' || p.kind === filter)
        .map((product) => (
          <Card key={product.id} muted={!product.active}>
            <CardTitle>{product.name}</CardTitle>
            <Meta>{product.kind === 'takeaway' ? 'Takeaway' : 'Frokost'}</Meta>
            {product.description ? <Meta>{product.description}</Meta> : null}
            <ActiveBadge active={product.active} />
            <PriceRows product={product} />

            {(['external', 'internal'] as const).map((type) => {
              const key = `${product.id}-${type}`;
              const ore = parseKr(amounts[key] ?? '');
              return (
                <View key={type} style={styles.priceRow}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label={`Ny ${GUEST_LABEL[type].toLowerCase()} pris (kr.)`}
                      value={amounts[key] ?? ''}
                      placeholder="fx 61,90"
                      inputMode="decimal"
                      onChangeText={(v) => setAmounts((a) => ({ ...a, [key]: v }))}
                    />
                  </View>
                  <Button
                    title="Gem pris"
                    variant="secondary"
                    disabled={ore === null || busy !== null}
                    busy={busy === key}
                    onPress={async () => {
                      if (ore === null) return;
                      const ok = await run(
                        key,
                        () =>
                          createPrice({ productId: product.id, guestType: type, amountOre: ore }),
                        `${GUEST_LABEL[type]} pris er ${formatKr(ore)} fra nu. Tidligere betalinger er uændrede.`,
                      );
                      if (ok) setAmounts((a) => ({ ...a, [key]: '' }));
                    }}
                  />
                </View>
              );
            })}

            <Button
              title={product.active ? 'Deaktivér produkt' : 'Aktivér produkt'}
              variant="secondary"
              disabled={busy !== null}
              busy={busy === `active-${product.id}`}
              onPress={() =>
                run(
                  `active-${product.id}`,
                  () => updateProduct(product.id, { active: !product.active }),
                  product.active ? `${product.name} er deaktiveret.` : `${product.name} er aktivt.`,
                )
              }
            />
          </Card>
        ))}

      <SectionTitle>Nyt produkt</SectionTitle>
      <View style={styles.filters}>
        <Button
          title="Frokost"
          variant={kind === 'lunch' ? 'primary' : 'secondary'}
          onPress={() => setKind('lunch')}
        />
        <Button
          title="Takeaway"
          variant={kind === 'takeaway' ? 'primary' : 'secondary'}
          onPress={() => setKind('takeaway')}
        />
      </View>
      <Field label="Navn" value={name} onChangeText={setName} />
      <Text style={styles.hint}>Et nyt produkt kan købes, når det har en pris.</Text>
      <Button
        title="Opret produkt"
        disabled={!name.trim() || busy !== null}
        busy={busy === 'create'}
        onPress={async () => {
          const ok = await run(
            'create',
            () => createProduct({ kind, name: name.trim() }),
            `${name.trim()} er oprettet.`,
          );
          if (ok) setName('');
        }}
      />
      <BackToAdmin />
    </Screen>
  );
}

const styles = StyleSheet.create({
  history: {
    backgroundColor: '#F6F8FA',
    borderRadius: 10,
    padding: 12,
    marginVertical: 10,
  },
  historyTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  historyRow: { fontSize: 14, color: colors.muted, marginTop: 2 },
  current: { color: colors.text, fontWeight: '700' },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  hint: { fontSize: 14, color: colors.muted, marginBottom: 8 },
  filters: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 8 },
});
