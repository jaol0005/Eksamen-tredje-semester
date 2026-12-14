import { useEffect, useState } from 'react';
import { Link, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, HttpError, register } from '../src/api/client';
import { Button } from '../src/components/Button';
import { Field } from '../src/components/Field';
import { theme } from '../src/ui/theme';

export default function RegisterScreen() {
  const [values, setValues] = useState({ email: '', password: '', name: '', defaultHubId: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    if (!values.name.trim()) return setError('Skriv dit navn.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) return setError('Skriv en gyldig e-mailadresse.');
    if (values.password.length < 8) return setError('Adgangskoden skal have mindst 8 tegn.');
    if (!values.defaultHubId) return setError('Vælg din foretrukne HUB.');
    setBusy(true); setError('');
    try {
      const result = await register({ ...values, name: values.name.trim(), email: values.email.trim().toLowerCase() });
      if (result.user.verificationStatus === 'pending') router.replace({ pathname: '/profile', params: { registeredInternal: '1', mailSent: result.verificationEmailSent ? '1' : '0' } });
      else router.replace('/lunch');
    }
    catch (e) { const details = e instanceof HttpError && Array.isArray(e.payload.details) ? e.payload.details as Array<{field:string}> : []; const field=details[0]?.field; setError(field === 'email' ? 'Kontrollér e-mailadressen.' : field === 'password' ? 'Adgangskoden skal have 8–128 tegn.' : field === 'name' ? 'Skriv et navn på højst 120 tegn.' : field === 'defaultHubId' ? 'Vælg en gyldig HUB.' : e instanceof Error ? e.message : 'Kunne ikke oprette profilen.'); }
    finally { setBusy(false); }
  }
  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"><View style={styles.card}><Text style={styles.kicker}>MADKASTELLET</Text><Text style={styles.title}>Opret profil</Text><Text style={styles.help}>Vælg din foretrukne HUB. Hvis din e-mail tilhører en lejer, sender vi et bekræftelseslink.</Text>
    <View style={styles.fields}><Field label="Dit navn" value={values.name} onChangeText={(name) => setValues((v) => ({ ...v, name }))} /><Field label="E-mail" keyboardType="email-address" value={values.email} onChangeText={(email) => setValues((v) => ({ ...v, email }))} /><Field label="Adgangskode · mindst 8 tegn" secureTextEntry value={values.password} onChangeText={(password) => setValues((v) => ({ ...v, password }))} />
      <HubSelect onSelect={(defaultHubId) => setValues((v) => ({ ...v, defaultHubId }))} selected={values.defaultHubId} /></View>
    {!!error && <Text style={styles.error}>{error}</Text>}<Button onPress={submit} loading={busy} disabled={!values.defaultHubId}>Opret profil</Button><Text style={styles.login}>Har du allerede en profil? <Link href="/" style={styles.link}>Log ind</Link></Text>
  </View></ScrollView>;
}

function HubSelect({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const [hubs, setHubs] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  async function loadHubs() {
    setLoading(true);
    setLoadError(false);
    try { setHubs(await api<typeof hubs>('/hubs')); }
    catch { setHubs([]); setLoadError(true); }
    finally { setLoading(false); }
  }
  useEffect(() => { void loadHubs(); }, []);
  return <View style={{ gap: 8 }}><Text style={styles.label}>Din HUB</Text>
    {loading ? <Text style={styles.hubMessage} accessibilityLiveRegion="polite">Henter HUB'er…</Text> : null}
    {loadError ? <View accessibilityLiveRegion="assertive" style={styles.hubError}><Text style={styles.error}>HUB'erne kunne ikke hentes. Kontrollér forbindelsen og adgang til appen, og prøv igen.</Text><Pressable accessibilityRole="button" onPress={() => void loadHubs()} style={styles.retry}><Text style={styles.retryText}>Prøv igen</Text></Pressable></View> : null}
    {!loading && !loadError && hubs.length === 0 ? <View style={styles.hubError}><Text style={styles.hubMessage}>Der blev ikke fundet nogen HUB'er.</Text><Pressable accessibilityRole="button" onPress={() => void loadHubs()} style={styles.retry}><Text style={styles.retryText}>Hent igen</Text></Pressable></View> : null}
    <View style={styles.options}>{hubs.map((hub) => <Pressable key={hub.id} accessibilityRole="button" accessibilityState={{selected:selected===hub.id}} onPress={() => onSelect(hub.id)} style={[styles.option, selected === hub.id && styles.optionActive]}><Text>{hub.code} · {hub.name}</Text></Pressable>)}</View>
  </View>;
}

const styles = StyleSheet.create({ page: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 18 }, card: { width: '100%', maxWidth: 520, backgroundColor: '#fff', borderRadius: 28, padding: 24, borderWidth: 1, borderColor: theme.colors.border }, kicker: { color: theme.colors.brand, fontSize: 11, letterSpacing: 2, fontWeight: '800' }, title: { color: theme.colors.ink, fontSize: 30, fontWeight: '800', marginTop: 12 }, help: { color: theme.colors.muted, fontSize: 14, lineHeight: 21, marginTop: 6 }, fields: { gap: 6, marginVertical: 24 }, label: { color: theme.colors.ink, fontWeight: '700' }, hubMessage: { color: theme.colors.muted, fontSize: 14 }, hubError: { gap: 8, padding: 12, borderRadius: 14, backgroundColor: '#FFF4F0', borderWidth: 1, borderColor: theme.colors.danger }, retry: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.colors.brand }, retryText: { color: '#fff', fontWeight: '800' }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, option: { backgroundColor: theme.colors.paper, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 14, overflow: 'hidden' }, optionActive: { backgroundColor: '#E4F0E9', borderColor: theme.colors.brand }, error: { color: theme.colors.danger, marginBottom: 12 }, login: { color: theme.colors.muted, textAlign: 'center', marginTop: 20 }, link: { color: theme.colors.brand, fontWeight: '700' } });
