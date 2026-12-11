import { useState } from 'react';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../src/api/client';
import { Button } from '../../src/components/Button';
import { theme } from '../../src/ui/theme';

export default function FakeCheckoutScreen() {
  const { purchaseId, purpose } = useLocalSearchParams<{ purchaseId: string; purpose?:string }>(); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function approve() { setBusy(true); setError(''); try { await api(`/${purpose==='takeaway'?'takeaway/orders':'lunch/purchases'}/${purchaseId}/verify`, { method: 'POST' }); router.replace(purpose==='takeaway' ? {pathname:'/takeaway/return',params:{purchaseId}} : { pathname: '/lunch/return', params: { purchaseId } }); } catch (e) { setError(e instanceof Error ? e.message : 'Simuleringen fejlede.'); } finally { setBusy(false); } }
  return <View style={styles.page}><View style={styles.card}><View style={styles.badge}><Text style={styles.badgeText}>FAKE GATEWAY</Text></View><Text style={styles.title}>Simuleret betaling</Text><Text style={styles.body}>Dette er en offline demo. Ingen kortoplysninger indsamles, og ingen penge flyttes. Fortsæt for at simulere et godkendt testforløb.</Text>{!!error && <Text style={styles.error}>{error}</Text>}<Button onPress={approve} loading={busy}>Godkend simuleret betaling</Button><Link href="/lunch" style={styles.cancel}>Annullér og gå tilbage</Link><Text style={styles.note}>SIMULERET · ADskilt fra Nets/Nexi-testmiljø</Text></View></View>;
}
const styles = StyleSheet.create({ page: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.paper, padding: 22 }, card: { width: '100%', maxWidth: 490, backgroundColor: '#fff', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 28, padding: 30 }, badge: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#FFF2D8' }, badgeText: { color: '#806023', fontWeight: '900', letterSpacing: 1, fontSize: 10 }, title: { color: theme.colors.ink, fontWeight: '800', fontSize: 30, marginTop: 20 }, body: { color: theme.colors.muted, fontSize: 15, lineHeight: 23, marginVertical: 20 }, cancel: { color: theme.colors.brand, textAlign: 'center', marginTop: 20, fontWeight: '700' }, note: { color: theme.colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1, textAlign: 'center', marginTop: 26 }, error: { color: theme.colors.danger, marginBottom: 12 } });
