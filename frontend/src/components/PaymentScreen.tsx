import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { DailyThemePattern } from './DailyThemePattern';
import { theme } from '../ui/theme';

export type Receipt = { label:string; serviceDate:string; hub:string; outlet:string; productName:string; paidAt:string; paymentGateway:string; theme:{date:string;colors:string[];symbol:string;patternSeed:number} };
export function PaymentScreen({ receipt }: { receipt:Receipt }) {
  const [time,setTime]=useState(new Date()); const [scale]=useState(()=>new Animated.Value(1));
  useEffect(() => { const timer=setInterval(()=>setTime(new Date()),1000); return () => clearInterval(timer); },[]);
  function delight() { Animated.sequence([Animated.spring(scale,{toValue:1.04,useNativeDriver:true}),Animated.spring(scale,{toValue:1,useNativeDriver:true})]).start(); }
  const [ink,accent,paper]=receipt.theme.colors;
  return <View style={[styles.page,{backgroundColor:ink}]}><Pressable onPress={delight} accessibilityRole="button" accessibilityLabel="Interaktiv digital betalingsbekræftelse"><Animated.View style={[styles.ticket,{backgroundColor:paper,transform:[{scale}]}]}>
    <DailyThemePattern colors={receipt.theme.colors} symbol={receipt.theme.symbol} seed={receipt.theme.patternSeed}/><Text style={styles.label}>{receipt.label.toUpperCase()}</Text><Text style={styles.heading}>Velbekomme</Text><Text style={styles.date}>{new Intl.DateTimeFormat('da-DK',{dateStyle:'full'}).format(new Date(`${receipt.serviceDate}T12:00:00`))}</Text><View style={styles.divider}/><Text style={styles.product}>{receipt.productName}</Text><Text style={styles.location}>{receipt.hub}</Text><Text style={styles.location}>{receipt.outlet}</Text><Text style={[styles.clock,{color:ink}]}>{new Intl.DateTimeFormat('da-DK',{hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(time)}</Text><Text style={styles.hint}>Tryk på skærmen</Text><Text style={[styles.fine,{color:accent}]}>{receipt.paymentGateway==='fake'?'SIMULERET BETALING':'NETS TESTBETALING'} · INGEN RIGTIGE PENGE</Text>
  </Animated.View></Pressable><Text style={styles.caption}>Vis denne skærm ved buffeten</Text></View>;
}
const styles=StyleSheet.create({page:{flex:1,alignItems:'center',justifyContent:'center',padding:20},ticket:{width:'100%',maxWidth:510,borderRadius:32,padding:28,alignItems:'center',overflow:'hidden'},label:{color:theme.colors.brand,fontWeight:'900',fontSize:11,letterSpacing:2},heading:{color:theme.colors.ink,fontWeight:'800',fontSize:39,marginTop:10,letterSpacing:-1},date:{color:theme.colors.muted,fontSize:15,marginTop:8,textAlign:'center'},divider:{width:'100%',height:1,backgroundColor:theme.colors.border,marginVertical:22},product:{color:theme.colors.ink,fontWeight:'800',fontSize:21},location:{color:theme.colors.muted,fontSize:15,marginTop:6},clock:{fontVariant:['tabular-nums'],fontWeight:'800',fontSize:35,marginTop:25},hint:{color:theme.colors.muted,fontSize:12,marginTop:8},fine:{fontWeight:'800',letterSpacing:1.1,fontSize:9,marginTop:22,textAlign:'center'},caption:{color:'#F7F6F1',fontWeight:'700',marginTop:18}});
