import { useEffect, useRef, useState } from 'react';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../../src/api/client';
import { Button } from '../../src/components/Button';
import { theme } from '../../src/ui/theme';

type Menu = { guestType: string; prices: { internal: number; external: number }; outlet: { id: string; name: string; hub: { name: string } }; items: Array<{ id: string; name: string; amountOre: number }> };
type Day = {date:string;available:boolean};
const labelDate=(date:string)=>new Intl.DateTimeFormat('da-DK',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(`${date}T12:00:00Z`));
type Started = { status?: 'pending'|'confirmed'|'failed'; purchaseId: string; amountOre: number; paymentGateway: 'fake' | 'nets_test'; checkoutUrl: string; reused: boolean };
const kr = (ore: number) => new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK' }).format(ore / 100);

export default function LunchPayScreen() {
  const { outletId } = useLocalSearchParams<{ outletId: string }>();
  const requestKey=useRef(`${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`).current;
  const [days,setDays]=useState<Day[]>([]); const [selectedDates,setSelectedDates]=useState<string[]>([]);
  const [internalCount,setInternalCount] = useState(1); const [externalCount,setExternalCount] = useState(0);
  const [menu, setMenu] = useState<Menu | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [gatewayError, setGatewayError] = useState(false); const [gatewayAttempt, setGatewayAttempt] = useState(0); const [gateway, setGateway] = useState<'fake' | 'nets_test' | null>(null);
  useEffect(() => { let active=true; if (outletId) api<Day[]>(`/lunch/availability?outletId=${encodeURIComponent(outletId)}`).then((value)=>{if(active){setDays(value);setSelectedDates(value[0]?.available?[value[0].date]:[]);}}).catch((e)=>{if(active)setError(e.message);}); if (outletId) api<Menu>(`/lunch/menu?outletId=${encodeURIComponent(outletId)}`).then((value)=>{if(active)setMenu(value);}).catch((e) => {if(active)setError(e.message);}); api<{ gateway: 'fake' | 'nets_test' }>('/payment-config').then((value) => {if(active){setGateway(value.gateway);setGatewayError(false);}}).catch(() => {if(active){setGateway(null);setGatewayError(true);}}); return ()=>{active=false;}; }, [outletId,gatewayAttempt]);
  async function pay() {
    if (!menu?.items[0]) return;
    setBusy(true); setError('');
    try {
      const purchase = await api<Started>('/lunch/purchases', { method: 'POST', body: JSON.stringify({ outletId, productId: menu.items[0].id, method: 'card', internalCount: menu.guestType === 'internal' ? internalCount : 0, externalCount: menu.guestType === 'internal' ? externalCount : 1, serviceDates: selectedDates, requestKey }) });
      setGateway(purchase.paymentGateway);
      if (purchase.status === 'confirmed') { router.replace('/profile'); return; }
      if (purchase.status === 'failed') { router.push({ pathname:'/lunch/return', params:{purchaseId:purchase.purchaseId} }); return; }
      if (purchase.paymentGateway === 'nets_test') {
        if (Platform.OS !== 'web') throw new Error('Nets testbetaling åbnes i browseren på localhost.');
        router.push({ pathname: '/lunch/checkout', params: { purchaseId: purchase.purchaseId } });
        return;
      }
      if (Platform.OS === 'web') {
        // Navigation happens after an API request, so a new window can be
        // blocked by mobile/browser popup protection.
        window.location.assign(purchase.checkoutUrl);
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
      <Text style={styles.itemName}>Vælg frokostdage</Text><Text style={styles.itemMeta}>Vælg én eller flere tilgængelige dage op til syv dage frem.</Text>
      <View style={styles.calendar}>{days.map((day)=><Pressable key={day.date} accessibilityRole="checkbox" accessibilityState={{checked:selectedDates.includes(day.date),disabled:!day.available}} disabled={!day.available} onPress={()=>setSelectedDates((items)=>items.includes(day.date)?items.filter((value)=>value!==day.date):[...items,day.date].sort())} style={[styles.day,!day.available&&styles.dayDisabled,selectedDates.includes(day.date)&&styles.daySelected]}><Text style={styles.dayText}>{labelDate(day.date)}</Text><Text style={styles.itemMeta}>{!day.available?'Lukket':selectedDates.includes(day.date)?'Valgt':'Tilgængelig'}</Text></Pressable>)}</View>
      <Button variant="secondary" onPress={()=>setSelectedDates(days.filter((day)=>day.available).map((day)=>day.date))}>Vælg alle tilgængelige dage</Button><View style={{height:16}}/>
      <View style={[styles.order,{flexDirection:'column',alignItems:'stretch'}]}><Text style={styles.itemName}>{menu.items[0]?.name ?? 'Dagens frokost'}</Text><Text style={styles.itemMeta}>{menu.outlet.hub.name} · {menu.outlet.name}</Text>
      {menu.guestType==='internal' ? <><Pressable accessibilityRole="checkbox" accessibilityState={{checked:internalCount===1}} onPress={()=>setInternalCount((n)=>n?0:1)} style={styles.countRow}><Text style={styles.itemName}>{internalCount?'☑':'□'} Min frokost</Text><Text>{kr(menu.prices.internal)}</Text></Pressable><View style={styles.countRow}><Text style={styles.itemName}>Eksterne gæster</Text><View style={styles.counter}><Pressable accessibilityRole="button" accessibilityLabel="Fjern ekstern gæst" onPress={()=>setExternalCount((n)=>Math.max(0,n-1))} style={styles.countButton}><Text style={styles.itemName}>−</Text></Pressable><Text style={styles.itemName}>{externalCount}</Text><Pressable accessibilityRole="button" accessibilityLabel="Tilføj ekstern gæst" onPress={()=>setExternalCount((n)=>Math.min(20,n+1))} style={styles.countButton}><Text style={styles.itemName}>+</Text></Pressable></View></View><Text style={styles.itemMeta}>{externalCount} × {kr(menu.prices.external)} = {kr(externalCount*menu.prices.external)}</Text><Text style={styles.itemMeta}>Antal personer: {internalCount+externalCount}</Text><Text style={styles.itemMeta}>Pris pr. dag: {kr(internalCount*menu.prices.internal+externalCount*menu.prices.external)}</Text><Text style={styles.price}>I alt {kr(selectedDates.length*(internalCount*menu.prices.internal+externalCount*menu.prices.external))}</Text></> : <><Text style={styles.itemMeta}>1 ekstern frokost · 1 person</Text><Text style={styles.itemMeta}>Pris pr. dag: {kr(menu.prices.external)}</Text><Text style={styles.price}>I alt {kr(selectedDates.length*menu.prices.external)}</Text></>}{selectedDates.map((date)=><Text key={date} style={styles.itemMeta}>{labelDate(date)} · {menu.guestType==='internal'?internalCount+externalCount:1} {(menu.guestType==='internal'?internalCount+externalCount:1)===1?'person':'personer'} · {kr(menu.guestType==='internal'?internalCount*menu.prices.internal+externalCount*menu.prices.external:menu.prices.external)}</Text>)}
      </View>
      {!!gateway && <><View style={styles.notice}><Text style={styles.noticeIcon}>{gateway === 'nets_test' ? '↗' : '✓'}</Text><View style={{ flex: 1 }}><Text style={styles.noticeTitle}>{gateway === 'nets_test' ? 'Sikker betaling hos Nets' : 'Sikker, simuleret betaling'}</Text><Text style={styles.noticeText}>{gateway === 'nets_test' ? 'Indtast et testkort i Nets’ indlejrede formular. Vi viser først betalingen som gennemført, når vores backend har verificeret den.' : 'Betalingen simuleres i Madkastellet. Ingen kortoplysninger indsamles, og ingen penge flyttes. Vi viser først købet, når vores backend har verificeret simuleringen.'}</Text></View></View>
      <Text style={styles.paymentLabel}>BETALINGSMILJØ</Text><View style={styles.gateway}><View style={styles.gatewayDot} /><View style={{ flex: 1 }}><Text style={styles.gatewayTitle}>{gateway === 'nets_test' ? 'Testbetaling · Nets/Nexi Checkout' : 'Simuleret betaling · FakePaymentGateway'}</Text><Text style={styles.gatewayText}>{gateway === 'nets_test' ? 'Nets testmiljø · brug et testkort' : 'Simuleret betaling · ingen kortdata'}</Text></View><Text style={styles.test}>TEST</Text></View></>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}{gatewayError&&<Text accessibilityRole="alert" style={styles.error}>Betalingsmiljøet kunne ikke kontrolleres. Kontrollér forbindelsen, og prøv igen.</Text>}{gatewayError&&<Button variant="secondary" onPress={()=>setGatewayAttempt((value)=>value+1)}>Prøv at hente betalingsmiljø igen</Button>}<Button onPress={pay} loading={busy} disabled={selectedDates.length===0 || !gateway || !!error || gatewayError || (menu.guestType==='internal' && internalCount+externalCount===0)}>Fortsæt til betaling</Button>
      <Text style={styles.disclaimer}>Der trækkes ingen rigtige penge i eksamensprojektet.</Text>
    </> : error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={theme.colors.brand} />}
  </View></ScrollView>;
}
const styles = StyleSheet.create({ calendar:{flexDirection:'row',flexWrap:'wrap',gap:8,marginVertical:16},day:{minHeight:70,minWidth:100,flexGrow:1,padding:12,borderWidth:1,borderColor:'#9AAFA5',borderRadius:15,backgroundColor:'#fff'},dayDisabled:{opacity:0.4},daySelected:{borderColor:'#173A35',backgroundColor:'#D8E9DB',borderWidth:2},dayText:{fontWeight:'800',color:'#173A35'}, countRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:16},counter:{flexDirection:'row',alignItems:'center',gap:15},countButton:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',backgroundColor:'#E8F1EB',borderRadius:22}, page: { flexGrow: 1, alignItems: 'center', padding: 22, paddingTop: 40 }, content: { width: '100%', maxWidth: 700 }, back: { color: theme.colors.brand, fontWeight: '700', marginBottom: 34 }, kicker: { color: theme.colors.brand, fontSize: 11, letterSpacing: 2, fontWeight: '800' }, title: { color: theme.colors.ink, fontSize: 34, fontWeight: '800', marginTop: 10, marginBottom: 26 }, order: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, alignItems: 'center', backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: theme.colors.border, padding: 22 }, itemName: { color: theme.colors.ink, fontSize: 18, fontWeight: '700' }, itemMeta: { color: theme.colors.muted, marginTop: 6 }, price: { color: theme.colors.ink, fontSize: 22, fontWeight: '800' }, notice: { flexDirection: 'row', gap: 14, marginVertical: 20, padding: 20, backgroundColor: '#E8F1EB', borderRadius: 18 }, noticeIcon: { color: theme.colors.brand, fontSize: 23, fontWeight: '800' }, noticeTitle: { color: theme.colors.ink, fontWeight: '800' }, noticeText: { color: theme.colors.muted, marginTop: 5, lineHeight: 20 }, paymentLabel: { color: theme.colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginTop: 8, marginBottom: 10 }, gateway: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: theme.colors.border, marginBottom: 24 }, gatewayDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.success }, gatewayTitle: { color: theme.colors.ink, fontWeight: '700' }, gatewayText: { color: theme.colors.muted, fontSize: 13, marginTop: 4 }, test: { color: theme.colors.brand, fontSize: 10, fontWeight: '900', letterSpacing: 1 }, disclaimer: { color: theme.colors.muted, fontSize: 12, textAlign: 'center', marginTop: 16 }, error: { color: theme.colors.danger, marginBottom: 14 } });
