import {useEffect,useState} from 'react';
import {Link,useLocalSearchParams} from 'expo-router';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import {api} from '../../src/api/client';
import {Button} from '../../src/components/Button';
import {ReceiptBackButton} from '../../src/components/ReceiptBackButton';

type Purchase={status:string;amountOre:number;outlet:string;hub:string;serviceDates:string[];takeaway?:{dish:string;quantity:number;amountOre:number}|null};
const money=(n:number)=>new Intl.NumberFormat('da-DK',{style:'currency',currency:'DKK'}).format(n/100);
export default function Receipt(){const {purchaseId}=useLocalSearchParams<{purchaseId:string}>();const [p,setP]=useState<Purchase|null>(null),[error,setError]=useState('');useEffect(()=>{api<Purchase>(`/lunch/purchases/${purchaseId}`).then(setP).catch(()=>setError('Kvitteringen kunne ikke hentes.'))},[purchaseId]);return <ScrollView contentContainerStyle={styles.page}><ReceiptBackButton/><View style={styles.card}><Text style={styles.title}>Betalingskvittering</Text><Text style={styles.text}>Kvitteringen er ikke en gyldig frokostbillet.</Text>{p&&p.status==='confirmed'&&<><Text style={styles.total}>{money(p.amountOre)}</Text><Text style={styles.text}>Frokost · {p.hub} · {p.outlet}</Text><Text style={styles.text}>{p.serviceDates?.join(' · ')}</Text>{p.takeaway&&<Text style={styles.text}>Takeaway · {p.takeaway.dish} · {p.takeaway.quantity} portioner · {money(p.takeaway.amountOre)}</Text>}<Text style={styles.text}>Betalt</Text></>}{!!error&&<Text style={styles.text}>{error}</Text>}<Link href="/profile" asChild><Button variant="secondary">Min profil</Button></Link></View></ScrollView>}
const styles=StyleSheet.create({page:{flexGrow:1,alignItems:'center',padding:22,paddingTop:45},card:{width:'100%',maxWidth:550,backgroundColor:'#fff',padding:24,borderRadius:22},title:{fontSize:25,fontWeight:'800',color:'#173A35'},total:{fontSize:26,fontWeight:'800',color:'#173A35',marginVertical:15},text:{color:'#40564C',lineHeight:22,marginVertical:7}});
