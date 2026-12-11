import { useEffect, useState } from 'react';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { api } from '../../src/api/client';
import { Button } from '../../src/components/Button';
import { theme } from '../../src/ui/theme';

type Purchase = { status: 'pending' | 'confirmed' | 'failed'; failureReason?: string | null; canShowReceipt: boolean; serviceDates?:string[] };
const statusMessage: Record<string, string> = { pending: 'Betalingen afventer stadig bekræftelse.', confirmed: 'Din frokost er betalt.', declined: 'Betalingen blev afvist. Du kan prøve igen.', cancelled: 'Betalingen blev annulleret.', expired: 'Betalingslinket er udløbet.', amount_mismatch: 'Beløbet kunne ikke bekræftes. Kontakt kantinen.' };
export default function PaymentReturnScreen() {
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>(); const [purchase, setPurchase] = useState<Purchase | null>(null); const [error, setError] = useState('');
  useEffect(() => {
    let active = true; let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        const verified = await api<Purchase>(`/lunch/purchases/${purchaseId}/verify`, { method: 'POST' });
        if (!active) return; setPurchase(verified);
        if (verified.status === 'confirmed') router.replace(verified.serviceDates?.length ? '/profile' : `/lunch/${purchaseId}`);
        else if (verified.status === 'pending') timer = setTimeout(check, 2200);
      } catch (e) { if (active) setError(e instanceof Error ? e.message : 'Kunne ikke kontrollere betalingen.'); }
    };
    if (purchaseId) void check();
    return () => { active = false; clearTimeout(timer); };
  }, [purchaseId]);
  const label = purchase?.status === 'failed' ? statusMessage[purchase.failureReason ?? ''] ?? 'Betalingen kunne ikke gennemføres.' : statusMessage[purchase?.status ?? 'pending'];
  return <View style={[styles.page,purchase?.status==='failed'&&{backgroundColor:'#9B2828'}]}><View style={styles.card}><View style={styles.icon}>{purchase?.status === 'confirmed' ? '✓' : purchase?.status === 'failed' ? '☹' : '…'}</View><Text style={styles.title}>{purchase?.status === 'confirmed' ? 'Tak for din betaling' : purchase?.status === 'failed' ? 'Betalingen blev ikke gennemført' : 'Vi kontrollerer betalingen'}</Text><Text style={styles.message}>{error || label}</Text>{purchase?.status === 'pending' && <ActivityIndicator style={{ marginTop: 22 }} color={theme.colors.brand} />}{purchase?.status === 'failed' && <View style={{ marginTop: 24 }}><Link href="/lunch" asChild><Button>Prøv igen</Button></Link></View>}<Text style={styles.small}>Returen fra betalingsvinduet er ikke i sig selv en betalingsbekræftelse.</Text></View></View>;
}
const styles = StyleSheet.create({ page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 22 }, card: { width: '100%', maxWidth: 500, backgroundColor: '#fff', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 28, padding: 30, alignItems: 'center' }, icon: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#E8F1EB', color: theme.colors.brand, textAlign: 'center', textAlignVertical: 'center', fontSize: 29, fontWeight: '800', overflow: 'hidden', paddingTop: 11 }, title: { color: theme.colors.ink, fontSize: 25, fontWeight: '800', textAlign: 'center', marginTop: 24 }, message: { color: theme.colors.muted, fontSize: 15, lineHeight: 23, textAlign: 'center', marginTop: 10 }, small: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 24 } });
