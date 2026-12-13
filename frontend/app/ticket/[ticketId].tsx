import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppState, Text, View } from 'react-native';
import { api } from '../../src/api/client';
import { ExpiredTicket, PaymentScreen, type Receipt } from '../../src/components/PaymentScreen';
import { Button } from '../../src/components/Button';
import { ReceiptBackButton } from '../../src/components/ReceiptBackButton';

type Ticket = Receipt & { status:'upcoming'|'active'|'expired'; validFrom:string };
export default function TicketRoute() {
  const {ticketId}=useLocalSearchParams<{ticketId:string}>(); const [ticket,setTicket]=useState<Ticket|null>(null); const [error,setError]=useState(''); const [attempt,setAttempt]=useState(0);
  useEffect(()=>{const timer=setInterval(()=>setAttempt((n)=>n+1),30000);const sub=AppState.addEventListener('change',(state)=>{if(state==='active')setAttempt((n)=>n+1);});return()=>{clearInterval(timer);sub.remove();};},[]);
  useEffect(()=>{let active=true;setError('');api<Ticket>(`/lunch/tickets/${ticketId}`).then((value)=>{if(active)setTicket(value);}).catch(()=>{if(active){setTicket(null);setError('Kunne ikke hente billetten. Kontrollér forbindelsen.');}});return()=>{active=false;};},[ticketId,attempt]);
  if(ticket?.status==='active')return <PaymentScreen receipt={ticket}/>;
  if(ticket?.status==='expired')return <ExpiredTicket summary={ticket}/>;
  if(ticket?.status==='upcoming')return <View style={{flex:1,justifyContent:'center',alignItems:'center',padding:24,backgroundColor:'#e6e8e5'}}><ReceiptBackButton/><Text style={{fontSize:28,fontWeight:'800',color:'#173A35'}}>Endnu ikke gyldig</Text><Text style={{fontSize:19,marginTop:16,textAlign:'center'}}>{ticket.serviceDate} · {ticket.hub} · {ticket.outlet}</Text><Text style={{fontSize:17,marginTop:12}}>{ticket.internalCount+ticket.externalCount} {ticket.internalCount+ticket.externalCount===1?'person':'personer'} · {new Intl.NumberFormat('da-DK',{style:'currency',currency:'DKK'}).format(ticket.amountOre/100)}</Text><Text style={{marginTop:12}}>Frokosten er betalt</Text><Text style={{marginTop:8}}>Gyldig fra {new Intl.DateTimeFormat('da-DK',{dateStyle:'long',timeZone:'UTC'}).format(new Date(`${ticket.serviceDate}T12:00:00Z`))}</Text></View>;
  return <View style={{flex:1,alignItems:'center',justifyContent:'center',padding:24}}><Text>{error||'Henter billet…'}</Text>{!!error&&<Button onPress={()=>setAttempt((n)=>n+1)}>Prøv igen</Button>}</View>;
}
