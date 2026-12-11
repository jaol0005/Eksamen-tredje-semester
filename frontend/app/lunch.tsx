import { useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, getMe } from '../src/api/client';
import { Button } from '../src/components/Button';
import { lastOutletStorage } from '../src/lib/lastOutlet';
import { theme } from '../src/ui/theme';
import { menuUrl, openMenu } from '../src/lib/menuLinks';

type Hub = { id: string; code: string; name: string; outlets: Array<{ id: string; name: string }> };
export default function LunchScreen() {
  const [hubs, setHubs] = useState<Hub[]>([]); const [hubId, setHubId] = useState(''); const [outletId, setOutletId] = useState(''); const [error, setError] = useState('');
  useEffect(() => { Promise.all([api<Hub[]>('/hubs'),getMe(),lastOutletStorage.get()]).then(([items,user,lastOutletId]) => {
    setHubs(items);
    const saved = items.find((item) => item.outlets.some((outlet) => outlet.id === lastOutletId));
    setHubId(saved?.id ?? (items.some((item) => item.id === user.defaultHubId) ? user.defaultHubId! : items[0]?.id ?? ''));
    if (saved && lastOutletId) setOutletId(lastOutletId);
  }).catch((e) => setError(e.message)); }, []);
  const [amountOre,setAmountOre] = useState<number|null>(null);
  useEffect(() => { if (!outletId) { setAmountOre(null); return; } let active=true; api<{items:Array<{amountOre:number}>}>(`/lunch/menu?outletId=${encodeURIComponent(outletId)}`).then((menu) => { if(active) setAmountOre(menu.items[0]?.amountOre ?? null); }).catch((e) => { if(active) setError(e.message); }); return () => {active=false;}; },[outletId]);
  const hub = hubs.find((item) => item.id === hubId);
  return <ScrollView contentContainerStyle={styles.page}><View style={styles.content}>
    <Link href="/" style={styles.back}>‹ Tilbage</Link><Text style={styles.eyebrow}>DAGENS FROKOST</Text><Text style={styles.title}>Hvor skal vi ses?</Text><Text style={styles.subtitle}>Vælg din HUB og kantine. Din pris vises, før du betaler.</Text>
    {!!error && <Text style={styles.error}>{error}</Text>}
    <Text style={styles.label}>Vælg HUB</Text><View style={styles.row}>{hubs.map((item) => <Pressable key={item.id} onPress={() => { setHubId(item.id); setOutletId(''); }} style={[styles.choice, hubId === item.id && styles.selected]}><Text style={[styles.choiceTitle, hubId === item.id && styles.selectedText]}>{item.code}</Text><Text style={styles.choiceCaption}>{item.name}</Text></Pressable>)}</View>
    <Text style={[styles.label, { marginTop: 26 }]}>Vælg salgssted</Text><View style={styles.row}>{hub?.outlets.map((outlet) => <Pressable key={outlet.id} onPress={() => { setOutletId(outlet.id); void lastOutletStorage.set(outlet.id); }} style={[styles.outlet, outletId === outlet.id && styles.selected]}><Text style={[styles.choiceTitle, outletId === outlet.id && styles.selectedText]}>{outlet.name}</Text><Text style={styles.choiceCaption}>Frokostservering</Text></Pressable>)}</View>
    {hub && <View style={{marginTop:18}}><Button variant="secondary" onPress={()=>void openMenu(menuUrl(hub.code,hub.outlets.find((item)=>item.id===outletId)?.name))}>Se ugens menu ↗</Button></View>}
    {hub && !hub.outlets.length && <ActivityIndicator color={theme.colors.brand} />}
    <View style={styles.bottom}><View><Text style={styles.priceLabel}>DIN FROKOST</Text><Text style={styles.price}>{amountOre===null?'Vælg salgssted':new Intl.NumberFormat('da-DK',{style:'currency',currency:'DKK'}).format(amountOre/100)}</Text></View><Link href={{ pathname: '/lunch/pay', params: { outletId } }} asChild><Button disabled={!outletId}>Fortsæt</Button></Link></View>
    <Text style={styles.demo}>FASE 1 · BETALING I TESTMILJØ</Text>
  </View></ScrollView>;
}
const styles = StyleSheet.create({ page: { flexGrow: 1, alignItems: 'center', padding: 24, paddingTop: 42 }, content: { width: '100%', maxWidth: 760 }, back: { color: theme.colors.brand, fontWeight: '700', marginBottom: 34 }, eyebrow: { color: theme.colors.brand, fontSize: 11, letterSpacing: 2, fontWeight: '800' }, title: { color: theme.colors.ink, fontSize: 36, fontWeight: '800', marginTop: 10 }, subtitle: { color: theme.colors.muted, fontSize: 16, marginTop: 9, lineHeight: 24 }, label: { color: theme.colors.ink, fontWeight: '700', marginBottom: 12, marginTop: 28 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, choice: { flexGrow: 1, minWidth: 125, padding: 18, borderRadius: 18, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: '#fff' }, outlet: { flexGrow: 1, minWidth: 170, padding: 18, borderRadius: 18, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: '#fff' }, selected: { borderColor: theme.colors.brand, backgroundColor: '#E8F1EB' }, choiceTitle: { color: theme.colors.ink, fontSize: 16, fontWeight: '700' }, selectedText: { color: theme.colors.brand }, choiceCaption: { color: theme.colors.muted, marginTop: 6, fontSize: 13 }, bottom: { borderTopWidth: 1, borderColor: theme.colors.border, marginTop: 40, paddingTop: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 18 }, priceLabel: { color: theme.colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 }, price: { color: theme.colors.ink, fontSize: 17, fontWeight: '700', marginTop: 5 }, demo: { color: theme.colors.muted, textAlign: 'center', marginTop: 34, fontSize: 10, letterSpacing: 1.2 }, error: { color: theme.colors.danger, marginTop: 16 } });
