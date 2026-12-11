import {useEffect,useState} from 'react';
import {router} from 'expo-router';
import {Linking,Platform,StyleSheet,Text,View} from 'react-native';
import {api} from '../api/client';
import {Button} from './Button';

type Pending={paymentId:string;gateway:'fake'|'nets_test';amountOre:number;checkoutUrl:string|null;purchaseId:string|null;orderId:string|null};
export function PendingPayments({onResolved}:{onResolved:()=>void}) {
 const [items,setItems]=useState<Pending[]>([]); const [message,setMessage]=useState(''); const [busy,setBusy]=useState('');
 const refresh=()=>api<Pending[]>('/payments/pending').then(setItems).catch(()=>setMessage('Kunne ikke hente afventende betalinger. Prøv igen senere.'));
 useEffect(()=>{void refresh()},[]);
 async function cancel(item:Pending){setBusy(item.paymentId);setMessage('');try{const result=await api<{status:string}>(`/payments/${item.paymentId}/cancel`,{method:'POST'});if(result.status==='failed'){setMessage('Betalingsforsøget er afsluttet. Du kan nu ændre bestillingen og betale igen.');onResolved();}else setMessage('Betalingen er allerede gennemført. Se dine køb under Min profil.');await refresh();}catch(e){setMessage(e instanceof Error?e.message:'Betalingen kunne ikke afklares sikkert.');}finally{setBusy('');}}
 async function resume(item:Pending){if(item.gateway==='nets_test'){if(item.purchaseId)router.push({pathname:'/lunch/checkout',params:{purchaseId:item.purchaseId}});else if(item.orderId)router.push({pathname:'/takeaway/checkout',params:{purchaseId:item.orderId}});else setMessage('Betalingen kan ikke åbnes endnu. Prøv igen senere.');}else if(item.checkoutUrl){if(Platform.OS==='web')window.location.assign(item.checkoutUrl);else await Linking.openURL(item.checkoutUrl);}else setMessage('Betalingen kan ikke åbnes endnu. Prøv igen senere.');}
 if(!items.length&&!message)return null;
 return <View style={styles.box}><Text style={styles.title}>Afventende betaling</Text>{items.map(item=><View key={item.paymentId} style={styles.item}><Text style={styles.text}>Du har en uafsluttet betaling på {new Intl.NumberFormat('da-DK',{style:'currency',currency:'DKK'}).format(item.amountOre/100)}. Fortsæt betalingen, eller afslut forsøget sikkert før du ændrer bestillingen.</Text><Button variant="secondary" disabled={!!busy} onPress={()=>void resume(item)}>Fortsæt betaling</Button><View style={{height:8}}/><Button variant="secondary" loading={busy===item.paymentId} disabled={!!busy} onPress={()=>void cancel(item)}>Annuller betalingsforsøg</Button></View>)}{!!message&&<Text accessibilityRole="alert" style={styles.text}>{message}</Text>}</View>;
}
const styles=StyleSheet.create({box:{backgroundColor:'#F3F4E8',padding:18,borderRadius:18,marginVertical:16},title:{color:'#173A35',fontSize:18,fontWeight:'800'},item:{marginTop:10},text:{color:'#173A35',lineHeight:21,marginVertical:8}});
