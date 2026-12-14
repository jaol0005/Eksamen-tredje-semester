import { Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../src/ui/theme';

const tabs = [
  { label:'Hjem', icon:'⌂', path:'/' as const },
  { label:'Frokost', icon:'◉', path:'/lunch' as const },
  { label:'Takeaway', icon:'▧', path:'/takeaway' as const },
  { label:'Profil', icon:'○', path:'/profile' as const },
];
export default function RootLayout() {
  const path=usePathname(); const showNav=path==='/' || path==='/lunch' || path==='/profile' || path==='/takeaway';
  return <View style={styles.root}><StatusBar style="dark"/><Stack screenOptions={{ headerShown:false, contentStyle:{backgroundColor:theme.colors.paper} }}/>{showNav&&<SafeAreaView edges={['bottom']} style={styles.safe}><View style={styles.nav}>{tabs.map((tab)=>{const selected=tab.path===path;return <Pressable key={tab.label} accessibilityRole="button" accessibilityState={{selected,disabled:!tab.path}} accessibilityLabel={tab.path?tab.label:'Takeaway, kommer senere'} disabled={!tab.path} onPress={()=>{if(tab.path)router.replace(tab.path);}} style={styles.item}><Text style={[styles.icon,selected&&styles.active,!tab.path&&styles.disabled]}>{tab.icon}</Text><Text style={[styles.label,selected&&styles.active,!tab.path&&styles.disabled]}>{tab.label}</Text></Pressable>})}</View></SafeAreaView>}</View>;
}
const styles=StyleSheet.create({root:{flex:1},safe:{backgroundColor:'#fff',borderTopWidth:1,borderTopColor:theme.colors.border},nav:{height:64,flexDirection:'row',alignSelf:'center',width:'100%',maxWidth:680},item:{flex:1,alignItems:'center',justifyContent:'center',minHeight:48},icon:{fontSize:24,lineHeight:28,color:theme.colors.muted},label:{fontSize:11,fontWeight:'700',color:theme.colors.muted},active:{color:theme.colors.brand},disabled:{opacity:0.45}});
