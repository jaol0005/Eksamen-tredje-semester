import { useEffect, useState } from 'react';
import { Link, router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { api, register } from '../src/api/client';
import { Button } from '../src/components/Button';
import { Field } from '../src/components/Field';
import { theme } from '../src/ui/theme';

export default function RegisterScreen() {
  const [values, setValues] = useState({ email: '', password: '', name: '', defaultHubId: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    setBusy(true); setError('');
    try { await register(values); router.replace('/lunch'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Kunne ikke oprette profilen.'); }
    finally { setBusy(false); }
  }
  return <View style={styles.page}><View style={styles.card}><Text style={styles.kicker}>MADKASTELLET</Text><Text style={styles.title}>Opret profil</Text><Text style={styles.help}>Vælg først din arbejdsplads. Du kan ændre den senere.</Text>
    <View style={styles.fields}><Field label="Dit navn" value={values.name} onChangeText={(name) => setValues({ ...values, name })} /><Field label="E-mail" keyboardType="email-address" value={values.email} onChangeText={(email) => setValues({ ...values, email })} /><Field label="Adgangskode · mindst 8 tegn" secureTextEntry value={values.password} onChangeText={(password) => setValues({ ...values, password })} /><HubSelect onSelect={(defaultHubId) => setValues({ ...values, defaultHubId })} selected={values.defaultHubId} /></View>
    {!!error && <Text style={styles.error}>{error}</Text>}<Button onPress={submit} loading={busy} disabled={!values.defaultHubId}>Opret profil</Button><Text style={styles.login}>Har du allerede en profil? <Link href="/" style={styles.link}>Log ind</Link></Text>
  </View></View>;
}

function HubSelect({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const [hubs, setHubs] = useState<Array<{ id: string; name: string; code: string }>>([]);
  useEffect(() => { api<typeof hubs>('/hubs').then(setHubs).catch(() => setHubs([])); }, []);
  return <View style={{ gap: 8 }}><Text style={styles.label}>Din HUB</Text><View style={styles.options}>{hubs.map((hub) => <Text key={hub.id} onPress={() => onSelect(hub.id)} style={[styles.option, selected === hub.id && styles.optionActive]}>{hub.code} · {hub.name}</Text>)}</View></View>;
}

const styles = StyleSheet.create({ page: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 22 }, card: { width: '100%', maxWidth: 520, backgroundColor: '#fff', borderRadius: 28, padding: 30, borderWidth: 1, borderColor: theme.colors.border }, kicker: { color: theme.colors.brand, fontSize: 11, letterSpacing: 2, fontWeight: '800' }, title: { color: theme.colors.ink, fontSize: 30, fontWeight: '800', marginTop: 12 }, help: { color: theme.colors.muted, fontSize: 14, lineHeight: 21, marginTop: 6 }, fields: { gap: 6, marginVertical: 24 }, label: { color: theme.colors.ink, fontWeight: '700' }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, option: { color: theme.colors.ink, backgroundColor: theme.colors.paper, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, overflow: 'hidden' }, optionActive: { backgroundColor: '#E4F0E9', borderColor: theme.colors.brand, color: theme.colors.brand }, error: { color: theme.colors.danger, marginBottom: 12 }, login: { color: theme.colors.muted, textAlign: 'center', marginTop: 20 }, link: { color: theme.colors.brand, fontWeight: '700' } });
