import { useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button } from '../src/components/Button';
import { Field } from '../src/components/Field';
import { getMe, login, logout } from '../src/api/client';
import { theme } from '../src/ui/theme';

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [name, setName] = useState(''); const [role, setRole] = useState('guest');
  useEffect(() => { getMe().then((user) => { setName(user.name); setRole(user.role); }).catch(() => {}); }, []);
  async function submit() {
    setBusy(true); setMessage('');
    try { const user = await login(email, password); setName(user.name); setRole(user.role); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Kunne ikke logge ind.'); }
    finally { setBusy(false); }
  }
  return <ScrollView contentContainerStyle={styles.page}>
    <View style={[styles.shell, width > 900 && styles.shellWide]}>
      <View style={[styles.hero, width > 900 && styles.heroWide]}>
        <View style={styles.brandLine}><View style={styles.brandMark}><Text style={styles.markText}>M</Text></View><Text style={styles.brandName}>MADKASTELLET</Text></View>
        <View style={styles.heroCopy}><Text style={styles.eyebrow}>DIN FROKOST, ENKELT</Text><Text style={styles.title}>God frokost.{ '\n' }God dag.</Text><Text style={styles.subtitle}>Betal frokosten på få sekunder, og hav din digitale betalingsbekræftelse klar ved buffeten.</Text><View style={styles.badge}><View style={styles.dot} /><Text style={styles.badgeText}>Hurtigt. Trygt. Lige ved hånden.</Text></View></View>
        <View style={styles.decor}><View style={styles.ringOne} /><View style={styles.ringTwo} /><Text style={styles.decorLeaf}>✳</Text></View>
      </View>
      <View style={styles.formCard}>
        {name ? <><Text style={styles.eyebrow}>VELKOMMEN</Text><Text style={styles.formTitle}>Hej, {name}</Text><Text style={styles.formHelp}>Du er logget ind og klar til din frokost.</Text><View style={{ marginTop: 24, gap: 12 }}><Link href="/lunch" asChild><Button>Se dagens frokost</Button></Link><Link href="/takeaway" asChild><Button variant="secondary">Se takeaway</Button></Link><Link href="/profile" asChild><Button variant="secondary">Min profil</Button></Link>{role === 'admin' && <Link href="/admin" asChild><Button variant="secondary">Administration</Button></Link>}<Button variant="secondary" onPress={async () => { await logout(); setName(''); }}>Log ud</Button></View></> : <>
          <Text style={styles.formTitle}>Velkommen tilbage</Text><Text style={styles.formHelp}>Log ind for at komme videre til frokosten.</Text>
          <View style={styles.fields}><Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" /><Field label="Adgangskode" value={password} onChangeText={setPassword} secureTextEntry /></View>
          {!!message && <Text accessibilityRole="alert" style={styles.error}>{message}</Text>}<Button onPress={submit} loading={busy}>Log ind</Button>
          <Text style={styles.registerLine}>Ny her? <Link href="/register" style={styles.link}>Opret en profil</Link></Text><Text style={styles.testTag}>Fase 1-demonstration · testbetalinger</Text>
        </>}
      </View>
    </View>
    <Text style={styles.footer}>MADKASTELLET KANTINEPLATFORM <Text style={styles.footerDot}>·</Text> EN GOD PAUSE MIDT PÅ DAGEN</Text>
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 22, paddingVertical: 36, alignItems: 'center', justifyContent: 'center' },
  shell: { width: '100%', maxWidth: 520, gap: 18 }, shellWide: { maxWidth: 1080, flexDirection: 'row', alignItems: 'stretch', gap: 0 },
  hero: { minHeight: 390, padding: 32, borderRadius: 28, overflow: 'hidden', backgroundColor: theme.colors.ink, justifyContent: 'space-between' }, heroWide: { flex: 1.1, borderTopRightRadius: 0, borderBottomRightRadius: 0 },
  brandLine: { flexDirection: 'row', alignItems: 'center', gap: 12 }, brandMark: { width: 36, height: 36, borderRadius: 12, backgroundColor: theme.colors.accent, justifyContent: 'center', alignItems: 'center' }, markText: { color: theme.colors.ink, fontWeight: '900', fontSize: 19 }, brandName: { color: '#ECF0E7', fontSize: 13, fontWeight: '800', letterSpacing: 2.2 },
  heroCopy: { maxWidth: 390, zIndex: 2 }, eyebrow: { color: theme.colors.accent, fontSize: 11, letterSpacing: 2, fontWeight: '800', marginBottom: 12 }, title: { color: '#F7F6F1', fontSize: 48, lineHeight: 52, fontWeight: '800', letterSpacing: -1.5 }, subtitle: { color: '#D0DBD4', fontSize: 16, lineHeight: 24, marginTop: 18 }, badge: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 28 }, dot: { height: 8, width: 8, borderRadius: 4, backgroundColor: '#7ABF91' }, badgeText: { color: '#D0DBD4', fontSize: 13 },
  decor: { position: 'absolute', right: -56, bottom: 58, width: 230, height: 230, borderRadius: 130, borderWidth: 1, borderColor: '#57756A', alignItems: 'center', justifyContent: 'center' }, ringOne: { position: 'absolute', width: 175, height: 175, borderRadius: 100, borderWidth: 1, borderColor: '#57756A' }, ringTwo: { position: 'absolute', width: 120, height: 120, borderRadius: 100, borderWidth: 1, borderColor: '#57756A' }, decorLeaf: { fontSize: 48, color: theme.colors.accent },
  formCard: { padding: 28, borderRadius: 28, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }, formTitle: { color: theme.colors.ink, fontSize: 27, fontWeight: '800', letterSpacing: -0.5 }, formHelp: { color: theme.colors.muted, fontSize: 14, lineHeight: 21, marginTop: 8 }, fields: { marginTop: 24 }, error: { color: theme.colors.danger, marginBottom: 12 }, registerLine: { color: theme.colors.muted, marginTop: 20, textAlign: 'center', fontSize: 14 }, link: { color: theme.colors.brand, fontWeight: '700' }, testTag: { color: theme.colors.muted, fontSize: 11, textAlign: 'center', marginTop: 28, letterSpacing: 0.4 }, footer: { color: theme.colors.muted, marginTop: 28, fontSize: 10, fontWeight: '700', letterSpacing: 1.1, textAlign: 'center' }, footerDot: { color: theme.colors.accent },
});
