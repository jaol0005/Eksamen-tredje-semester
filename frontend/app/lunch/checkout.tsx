import { useEffect, useRef, useState } from 'react';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../../src/api/client';
import { theme } from '../../src/ui/theme';

const scriptUrl = 'https://test.checkout.dibspayment.eu/v1/checkout.js?v=1';
type Checkout = { on: (event: string, callback: () => void) => void; cleanup?: () => void };
type Dibs = { Checkout: new (options: { checkoutKey: string; paymentId: string; containerId: string; language: string }) => Checkout };
type CheckoutDetails = { paymentId:string; checkoutKey?:string; checkoutMode:'embedded'|'hosted'; checkoutUrl?:string };

export default function LunchCheckout({purpose='lunch'}:{purpose?:'lunch'|'takeaway'}) {
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>();
  const [error, setError] = useState('');
  const completed = useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || !purchaseId) return;
    let active = true; let checkout: Checkout | undefined;
    const start = async () => {
      const data = await api<CheckoutDetails>(`/${purpose==='takeaway'?'takeaway/orders':'lunch/purchases'}/${encodeURIComponent(purchaseId)}/checkout`);
      if (data.checkoutMode === 'hosted') {
        const hostedUrl = data.checkoutUrl ? new URL(data.checkoutUrl) : null;
        if (!hostedUrl || hostedUrl.protocol !== 'https:' || hostedUrl.hostname !== 'test.checkout.dibspayment.eu') throw new Error('Nets’ Hosted Checkout-adresse kunne ikke valideres.');
        window.location.assign(hostedUrl.toString());
        return;
      }
      if (!data.checkoutKey) throw new Error('Nets’ checkout-nøgle kunne ikke indlæses.');
      await new Promise<void>((resolve, reject) => {
        if ((window as unknown as { Dibs?: Dibs }).Dibs) return resolve();
        const script = document.createElement('script'); script.src = scriptUrl; script.async = true;
        script.onload = () => resolve(); script.onerror = () => reject(new Error('Nets kunne ikke indlæses.')); document.head.appendChild(script);
      });
      if (!active) return;
      const Dibs = (window as unknown as { Dibs?: Dibs }).Dibs;
      if (!Dibs) throw new Error('Nets kunne ikke startes.');
      checkout = new Dibs.Checkout({ checkoutKey:data.checkoutKey, paymentId:data.paymentId, containerId:'nets-checkout', language:'da-DK' });
      checkout.on('payment-completed', () => {
        if (!active || completed.current) return;
        completed.current = true;
        router.replace(purpose==='takeaway' ? {pathname:'/takeaway/return',params:{purchaseId}} : { pathname:'/lunch/return', params:{ purchaseId } });
      });
    };
    start().catch(() => { if (active) setError('Nets’ testformular kunne ikke indlæses. Kontrollér forbindelsen, og prøv igen.'); });
    return () => { active = false; checkout?.cleanup?.(); };
  }, [purchaseId,purpose]);
  return <ScrollView contentContainerStyle={styles.page}><View style={styles.content}>
    <Link href={purpose==='takeaway'?'/takeaway':'/lunch'} style={styles.back}>‹ Tilbage</Link>
    <Text style={styles.title}>Nets testbetaling</Text>
    <Text style={styles.help}>Brug kun Nets-testkort. Betalingen kontrolleres af serveren, før en bekræftelse vises.</Text>
    {Platform.OS !== 'web' ? <Text style={styles.error}>Åbn betalingen i browseren.</Text> : <View nativeID="nets-checkout" style={styles.checkout} />}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </View></ScrollView>;
}
const styles = StyleSheet.create({page:{flexGrow:1,alignItems:'center',padding:22,paddingTop:40},content:{width:'100%',maxWidth:700},back:{color:theme.colors.brand,fontWeight:'700'},title:{color:theme.colors.ink,fontSize:30,fontWeight:'800',marginTop:28},help:{color:theme.colors.muted,lineHeight:22,marginVertical:16},checkout:{minHeight:420,backgroundColor:'#fff',borderRadius:18,overflow:'hidden'},error:{color:theme.colors.danger,marginTop:16}});
