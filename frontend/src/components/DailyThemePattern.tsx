import { StyleSheet, Text, View } from 'react-native';

export function DailyThemePattern({ colors, symbol, seed }: { colors: string[]; symbol: string; seed: number }) {
  const [ink,accent] = colors;
  const rotation = seed % 360;
  return <View accessibilityLabel="Dagens farvetema" style={[styles.motif,{borderColor:`${ink}66`,transform:[{rotate:`${rotation}deg`}]}]}>
    <View style={[styles.inner,{borderColor:`${ink}66`}]} /><View style={[styles.core,{backgroundColor:`${accent}20`,borderColor:`${accent}66`}]} /><Text style={[styles.symbol,{color:accent,transform:[{rotate:`-${rotation}deg`}]}]}>{symbol}</Text>
  </View>;
}
const styles=StyleSheet.create({motif:{width:116,height:116,borderRadius:60,borderWidth:1,alignItems:'center',justifyContent:'center',marginBottom:24},inner:{position:'absolute',width:88,height:88,borderRadius:50,borderWidth:1},core:{position:'absolute',width:58,height:58,borderRadius:30,borderWidth:1},symbol:{fontSize:35,fontWeight:'700'}});
