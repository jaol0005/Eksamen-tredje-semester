import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppState, Text, View } from 'react-native';
import { api, HttpError } from '../../src/api/client';
import { ExpiredTicket, PaymentScreen, type Receipt } from '../../src/components/PaymentScreen';
import { Button } from '../../src/components/Button';
import { theme } from '../../src/ui/theme';

export default function ReceiptRoute() {
  const {purchaseId}=useLocalSearchParams<{purchaseId:string}>(); const [receipt,setReceipt]=useState<Receipt|null>(null); const [expiredSummary,setExpiredSummary]=useState<Receipt|null>(null); const [error,setError]=useState(''); const [attempt,setAttempt]=useState(0);
  useEffect(() => { const sub=AppState.addEventListener('change',(state)=>{if(state==='active')setAttempt((value)=>value+1);}); return ()=>sub.remove(); },[]);
  useEffect(() => { let active=true; setReceipt(null); setError(''); api<Receipt>(`/lunch/purchases/${purchaseId}/receipt`).then((value)=>{if(active)setReceipt(value);}).catch((failure)=>{if(!active)return;if(failure instanceof HttpError&&failure.status===410){setError('expired');void api<Receipt>(`/lunch/purchases/${purchaseId}`).then((value)=>{if(active)setExpiredSummary(value);}).catch(()=>{});}else setError('Kunne ikke hente en gyldig betalingsbekræftelse. Kontrollér forbindelsen, og prøv igen.');}); return ()=>{active=false;}; },[purchaseId,attempt]);
  if(receipt) return <PaymentScreen receipt={receipt}/>;
  if(error==='expired') return <ExpiredTicket summary={expiredSummary}/>;
  return <View style={{flex:1,alignItems:'center',justifyContent:'center',padding:24,backgroundColor:theme.colors.ink}}><Text accessibilityRole="alert" style={{color:'#F7F6F1',textAlign:'center'}}>{error||'Henter betalingsbekræftelsen…'}</Text>{!!error&&<View style={{marginTop:20}}><Button variant="secondary" onPress={()=>setAttempt((value)=>value+1)}>Prøv igen</Button></View>}</View>;
}
