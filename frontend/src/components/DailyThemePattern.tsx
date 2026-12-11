import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

export function DailyThemePattern({ colors, symbol, seed, reduceMotion = false }: { colors: string[]; symbol: string; seed: number; reduceMotion?: boolean }) {
  const [ink,accent] = colors;
  const rotation = seed % 360;
  const outer=useRef(new Animated.Value(0)).current; const inner=useRef(new Animated.Value(0)).current; const pulse=useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if(reduceMotion) { outer.stopAnimation(); inner.stopAnimation(); pulse.stopAnimation(); outer.setValue(0); inner.setValue(0); pulse.setValue(1); return; }
    const spin=(value:Animated.Value,duration:number)=>Animated.loop(Animated.timing(value,{toValue:1,duration,useNativeDriver:true}));
    const outerLoop=spin(outer,18000); const innerLoop=spin(inner,14000); const pulseLoop=Animated.loop(Animated.sequence([
      Animated.timing(pulse,{toValue:1.12,duration:1300,useNativeDriver:true}),
      Animated.timing(pulse,{toValue:1,duration:1300,useNativeDriver:true}),
    ]));
    outerLoop.start(); innerLoop.start(); pulseLoop.start();
    return ()=>{outerLoop.stop();innerLoop.stop();pulseLoop.stop();};
  },[inner,outer,pulse,reduceMotion]);
  const outerRotation=outer.interpolate({inputRange:[0,1],outputRange:[`${rotation}deg`,`${rotation+360}deg`]});
  const innerRotation=inner.interpolate({inputRange:[0,1],outputRange:['0deg','-360deg']});
  return <View accessibilityLabel="Dagens farvetema" style={styles.motif}>
    <Animated.View style={[styles.ring,{borderColor:`${ink}66`,transform:[{rotate:reduceMotion?`${rotation}deg`:outerRotation}]}]} />
    <Animated.View style={[styles.inner,{borderColor:`${ink}66`,transform:[{rotate:reduceMotion?'0deg':innerRotation}]}]} />
    <Animated.View style={[styles.core,{backgroundColor:`${accent}20`,borderColor:`${accent}66`,transform:[{scale:reduceMotion?1:pulse}]}]} />
    <Animated.Text style={[styles.symbol,{color:accent,transform:[{rotate:`-${rotation}deg`},{scale:reduceMotion?1:pulse}]}]}>{symbol}</Animated.Text>
  </View>;
}
const styles=StyleSheet.create({motif:{width:116,height:116,borderRadius:60,alignItems:'center',justifyContent:'center',marginBottom:24},ring:{position:'absolute',width:116,height:116,borderRadius:60,borderWidth:1,borderStyle:'dashed'},inner:{position:'absolute',width:88,height:88,borderRadius:50,borderWidth:1,borderStyle:'dotted'},core:{position:'absolute',width:58,height:58,borderRadius:30,borderWidth:1},symbol:{fontSize:35,fontWeight:'700'}});
