import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { api } from '../../src/api/client';
import { PaymentScreen, type Receipt } from '../../src/components/PaymentScreen';
import { theme } from '../../src/ui/theme';

export default function ReceiptRoute() {
  const {purchaseId}=useLocalSearchParams<{purchaseId:string}>(); const [receipt,setReceipt]=useState<Receipt|null>(null); const [failed,setFailed]=useState(false);
  useEffect(() => { let active=true; api<Receipt>(`/lunch/purchases/${purchaseId}/receipt`).then((value)=>{if(active)setReceipt(value);}).catch(()=>{if(active)setFailed(true);}); return ()=>{active=false;}; },[purchaseId]);
  if(receipt) return <PaymentScreen receipt={receipt}/>;
  return <View style={{flex:1,alignItems:'center',justifyContent:'center',padding:24,backgroundColor:theme.colors.ink}}><Text accessibilityRole="alert" style={{color:'#F7F6F1',textAlign:'center'}}>{failed?'Betalingsbekræftelsen kunne ikke åbnes.':'Henter betalingsbekræftelsen…'}</Text></View>;
}
