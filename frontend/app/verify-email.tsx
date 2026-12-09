import { useEffect, useRef, useState } from 'react';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { api } from '../src/api/client';
import { Button } from '../src/components/Button';
import { theme } from '../src/ui/theme';

export default function VerifyEmailScreen() {
  const { token } = useLocalSearchParams<{ token?:string }>(); const consumed=useRef(false); const mounted=useRef(true); const [state,setState]=useState<'loading'|'success'|'error'>('loading'); const [message,setMessage]=useState('Bekræfter arbejds-e-mail…');
  useEffect(() => () => { mounted.current=false; },[]);
  useEffect(() => { if (consumed.current) return; if (!token) { setState('error'); setMessage('Linket mangler et engangstoken.'); return; }
    consumed.current=true; router.replace('/verify-email');
    api('/me/guest-type/email-verification/confirm',{method:'POST',body:JSON.stringify({token})}).then(() => { if(mounted.current){setState('success');setMessage('Din arbejds-e-mail er bekræftet. Du kan nu bruge intern gæstepris.');} }).catch((error) => { if(mounted.current){setState('error');setMessage(error instanceof Error?error.message:'Linket er udløbet eller allerede brugt.');} });
  },[token]);
  return <View style={styles.page}><View style={styles.card}><Text style={styles.kicker}>MADKASTELLET</Text><Text style={styles.title}>{state==='success'?'Tak for bekræftelsen':state==='error'?'Linket kunne ikke bruges':'Bekræfter e-mail'}</Text>{state==='loading'&&<ActivityIndicator style={{margin:22}} color={theme.colors.brand}/>}<Text style={styles.message}>{message}</Text><Link href="/profile" asChild><Button>Tilbage til min profil</Button></Link></View></View>;
}
const styles=StyleSheet.create({page:{flex:1,justifyContent:'center',alignItems:'center',padding:22},card:{width:'100%',maxWidth:500,padding:28,borderRadius:24,borderWidth:1,borderColor:theme.colors.border,backgroundColor:'#fff',gap:18},kicker:{color:theme.colors.brand,fontSize:11,fontWeight:'800',letterSpacing:2},title:{color:theme.colors.ink,fontSize:26,fontWeight:'800'},message:{color:theme.colors.muted,lineHeight:22}});
