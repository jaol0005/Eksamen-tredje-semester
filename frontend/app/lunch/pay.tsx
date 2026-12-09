import { useEffect, useState } from 'react';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../../src/api/client';
import { Button } from '../../src/components/Button';
import { theme } from '../../src/ui/theme';

type Menu = { guestType: string; outlet: { id: string; name: string; hub: { name: string } }; items: Array<{ id: string; name: string; amountOre: number }> };
type Started = { purchaseId: string; amountOre: number; paymentGateway: 'fake' | 'nets_test'; checkoutUrl: string; reused: boolean };
const kr = (ore: number) => new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK' }).format(ore / 100);

export default function LunchPayScreen() {
  const { outletId } = useLocalSearchParams<{ outletId: string }>();
  const [menu, setMenu] = useState<Menu | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [gateway, setGateway] = useState<'fake' | 'nets_test'>('fake');
  useEffect(() => { if (outletId) api<Menu>(`/lunch/menu?outletId=${encodeURIComponent(outletId)}`).then(setMenu).catch((e) => setError(e.message)); api<{ gateway: 'fake' | 'nets_test' }>('/payment-config').then((value) => setGateway(value.gateway)).catch(() => {}); }, [outletId]);
  async function pay() {
    if (!menu?.items[0]) return;
    setBusy(true); setError('');
    try {
      const purchase = await api<Started>('/lunch/purchases', { method: 'POST', body: JSON.stringify({ outletId, productId: menu.items[0].id, method: 'card' }) });
      if (Platform.OS === 'web') {
        // Nets/Fake return to the HTTPS app route. Do not race the provider's redirect.
        await Linking.openURL(purchase.checkoutUrl);
      } else {
        // Keep the authenticated return route ready while native opens the provider externally.
        router.push({ pathname: '/lunch/return', params: { purchaseId: purchase.purchaseId } });
        await Linking.openURL(purchase.checkoutUrl);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Kunne ikke starte betalingen.'); }
    finally { setBusy(false); }
  }
  return <ScrollView contentContainerStyle={styles.page}><View style={styles.content}>
    <Link href="/lunch" style={styles.back}>‹ Skift salgssted</Link><Text style={styles.kicker}>DIN FROKOST</Text><Text style={styles.title}>Klar til en god pause?</Text>
    {menu ? <>
      <View style={styles.order}><View><Text style={styles.itemName}>{menu.items[0]?.name ?? 'Dagens frokost'}</Text><Text style={styles.itemMeta}>{menu.outlet.hub.name} · {menu.outlet.name}</Text></View><Text style={styles.price}>{kr(menu.items[0]?.amountOre ?? 0)}</Text></View>
      <View style={styles.notice}><Text style={styles.noticeIcon}>↗</Text><View style={{ flex: 1 }}><Text style={styles.noticeTitle}>Sikker betaling</Text><Text style={styles.noticeText}>Du fortsætter til en hostet betalingsside. Kortoplysninger indtastes direkte hos Nets. Vi viser først betalingen som gennemført, når vores backend har verificeret den.</Text></View></View>
      <Text style={styles.paymentLabel}>BETALINGSMILJØ</Text><View style={styles.gateway}><View style={styles.gatewayDot} /><View style={{ flex: 1 }}><Text style={styles.gatewayTitle}>Testbetaling · {gateway === 'nets_test' ? 'Nets/Nexi Checkout' : 'FakePaymentGateway'}</Text><Text style={styles.gatewayText}>{gateway === 'nets_test' ? 'Nets testmiljø · brug et testkort' : 'Simuleret betaling · virker offline · ingen kortdata'}</Text></View><Text style={styles.test}>TEST</Text></View>
      {!!error && <Text style={styles.error}>{error}</Text>}<Button onPress={pay} loading={busy}>Fortsæt til betaling</Button>
      <Text style={styles.disclaimer}>Der trækkes ingen rigtige penge i eksamensprojektet.</Text>
    </> : error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={theme.colors.brand} />}
  </View></ScrollView>;
}
const styles = StyleSheet.create({ page: { flexGrow: 1, alignItems: 'center', padding: 22, paddingTop: 40 }, content: { width: '100%', maxWidth: 700 }, back: { color: theme.colors.brand, fontWeight: '700', marginBottom: 34 }, kicker: { color: theme.colors.brand, fontSize: 11, letterSpacing: 2, fontWeight: '800' }, title: { color: theme.colors.ink, fontSize: 34, fontWeight: '800', marginTop: 10, marginBottom: 26 }, order: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, alignItems: 'center', backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: theme.colors.border, padding: 22 }, itemName: { color: theme.colors.ink, fontSize: 18, fontWeight: '700' }, itemMeta: { color: theme.colors.muted, marginTop: 6 }, price: { color: theme.colors.ink, fontSize: 22, fontWeight: '800' }, notice: { flexDirection: 'row', gap: 14, marginVertical: 20, padding: 20, backgroundColor: '#E8F1EB', borderRadius: 18 }, noticeIcon: { color: theme.colors.brand, fontSize: 23, fontWeight: '800' }, noticeTitle: { color: theme.colors.ink, fontWeight: '800' }, noticeText: { color: theme.colors.muted, marginTop: 5, lineHeight: 20 }, paymentLabel: { color: theme.colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginTop: 8, marginBottom: 10 }, gateway: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: theme.colors.border, marginBottom: 24 }, gatewayDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.success }, gatewayTitle: { color: theme.colors.ink, fontWeight: '700' }, gatewayText: { color: theme.colors.muted, fontSize: 13, marginTop: 4 }, test: { color: theme.colors.brand, fontSize: 10, fontWeight: '900', letterSpacing: 1 }, disclaimer: { color: theme.colors.muted, fontSize: 12, textAlign: 'center', marginTop: 16 }, error: { color: theme.colors.danger, marginBottom: 14 } });
