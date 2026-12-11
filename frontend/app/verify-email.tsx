import { useEffect, useRef, useState } from 'react';
import { Link, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { api } from '../src/api/client';
import { Button } from '../src/components/Button';
import { theme } from '../src/ui/theme';

export default function VerifyEmailScreen() {
  const { token } = useLocalSearchParams<{ token?:string }>(); const tokenRef=useRef<string|null>(null); const [state,setState]=useState<'ready'|'loading'|'success'|'error'>('ready'); const [message,setMessage]=useState('Tryk for at bekræfte arbejdsmailen. Linket kan bruges én gang inden for 24 timer.');
  useEffect(() => { if (!token) { if (!tokenRef.current) { setState('error'); setMessage('Linket mangler et engangstoken.'); } return; }
    tokenRef.current=Array.isArray(token)?token[0]:token;
    // Keep the mounted screen and its in-memory token; router.replace remounts it.
    // On web, remove the token from the visible URL without another navigation.
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  },[token]);
  async function confirm() {
    if (!tokenRef.current || state==='loading') return;
    // Expo Router can restore the initial URL while it hydrates; clear it again
    // on the user's confirmation before sending the token to the API.
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
    setState('loading');setMessage('Bekræfter arbejds-e-mail…');
    try { await api('/me/guest-type/email-verification/confirm',{method:'POST',body:JSON.stringify({token:tokenRef.current})}); tokenRef.current=null;setState('success');setMessage('Din arbejds-e-mail er bekræftet. Log ind igen, hvis du åbnede linket på en anden enhed.'); }
    catch(error) { setState('error');setMessage(error instanceof Error?error.message:'Linket er udløbet eller allerede brugt.'); }
  }
  return <View style={styles.page}><View style={styles.card}><Text style={styles.kicker}>MADKASTELLET</Text><Text style={styles.title}>{state==='success'?'Tak for bekræftelsen':state==='error'?'Linket kunne ikke bruges':state==='loading'?'Bekræfter e-mail':'Bekræft arbejdsmail'}</Text>{state==='loading'&&<ActivityIndicator style={{margin:22}} color={theme.colors.brand}/>}<Text style={styles.message}>{message}</Text>{state==='ready'&&<Button onPress={confirm}>Bekræft arbejdsmail</Button>}{state==='error'&&tokenRef.current&&<Button onPress={confirm}>Prøv igen</Button>}{state==='success'&&<Link href="/" asChild><Button>Tilbage til log ind</Button></Link>}</View></View>;
}
const styles=StyleSheet.create({page:{flex:1,justifyContent:'center',alignItems:'center',padding:22},card:{width:'100%',maxWidth:500,padding:28,borderRadius:24,borderWidth:1,borderColor:theme.colors.border,backgroundColor:'#fff',gap:18},kicker:{color:theme.colors.brand,fontSize:11,fontWeight:'800',letterSpacing:2},title:{color:theme.colors.ink,fontSize:26,fontWeight:'800'},message:{color:theme.colors.muted,lineHeight:22}});
