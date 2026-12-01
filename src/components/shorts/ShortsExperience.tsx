import React,{useEffect,useState,useRef} from 'react';
import {View,Text,Pressable,StyleSheet,useWindowDimensions,PanResponder,Animated,Platform} from 'react-native';
import {VideoView,useVideoPlayer} from 'expo-video';
import {approvedVideoPlayback,type PublicVideoEntry} from '../../lib/videoPlatform';

function Clip({entry}:{entry:PublicVideoEntry}){
 const player=useVideoPlayer(null,p=>{p.loop=true;p.muted=true;});
 const [muted,setMuted]=useState(true);
 const [paused,setPaused]=useState(false);
 const [status,setStatus]=useState('Video wird geladen …');
 useEffect(()=>{
  let active=true;
  void (async()=>{try{
   const uri=await approvedVideoPlayback(entry.id);
   if(!active)return;
   await player.replaceAsync({uri});
   if(active){player.play();setStatus('');}
  }catch{if(active)setStatus('Video nicht verfügbar.');}})();
  return ()=>{active=false;};
 },[entry.id,player]);
 return <View style={StyleSheet.absoluteFill}>
  <VideoView player={player} nativeControls={false} contentFit="contain" style={StyleSheet.absoluteFill}/>
  <Pressable accessibilityRole="button" accessibilityLabel={paused?'Video abspielen':'Video pausieren'} style={StyleSheet.absoluteFill} onPress={()=>{if(status)return;if(paused)player.play();else player.pause();setPaused(!paused);}}>{paused&&<View style={s.pause}><Text style={s.play}>▶</Text></View>}</Pressable>
  {!!status&&<Text accessibilityLiveRegion="polite" style={s.status}>{status}</Text>}
  <Pressable accessibilityRole="button" style={s.sound} onPress={()=>{player.muted=!muted;setMuted(!muted);}}>
   <Text style={s.text}>{muted?'Ton einschalten':'Ton ausschalten'}</Text>
  </Pressable>
 </View>;
}
export default function ShortsExperience({entries,onChannel}:{entries:PublicVideoEntry[];onChannel:(handle:string)=>void}){
 const {width,height}=useWindowDimensions();
 const [index,setIndex]=useState(0);
 const [explain,setExplain]=useState(false);
 const fade=useRef(new Animated.Value(1)).current;
 const shorts=entries.filter(v=>v.kind==='short').sort((a,b)=>b.published_at.localeCompare(a.published_at)||a.id.localeCompare(b.id));
 const current=Math.min(index,Math.max(0,shorts.length-1));
 const entry=shorts[current];
 const move=(delta:number)=>{setIndex(Math.max(0,Math.min(shorts.length-1,current+delta)));setExplain(false);};
 useEffect(()=>{fade.setValue(0);const animation=Animated.timing(fade,{toValue:1,duration:180,useNativeDriver:Platform.OS!=='web'});animation.start();return ()=>animation.stop();},[entry?.id,fade]);
 const gesture=PanResponder.create({onMoveShouldSetPanResponderCapture:(_,g)=>Math.abs(g.dy)>30&&Math.abs(g.dy)>Math.abs(g.dx)*1.5,onPanResponderRelease:(_,g)=>{if(Math.abs(g.dy)>60)move(g.dy<0?1:-1);}});
 const frameHeight=Math.max(240,Math.min(820,height-120,(width-32)*16/9));
 if(!entry)return <View style={s.empty}><Text style={s.brand}>ASPEKT · SHORTS</Text><Text style={s.text}>Noch keine freigegebenen Kurzvideos geladen.</Text></View>;
 return <View style={s.root}>
  <Animated.View {...gesture.panHandlers} style={[s.frame,{height:frameHeight,width:frameHeight*9/16,opacity:fade}]}>
   <Clip key={entry.id} entry={entry}/>
   <View style={s.top}><Text style={s.brand}>ASPEKT <Text style={s.white}>SHORTS</Text></Text><View style={s.pill}><Text style={s.text}>Neueste · {current+1}/{shorts.length}</Text></View></View>
   <View style={s.bottom}>
    <Pressable accessibilityRole="button" onPress={()=>onChannel(entry.channel_handle)}><View style={s.creator}><View style={s.avatar}><Text style={s.author}>{entry.channel_name.slice(0,1).toUpperCase()}</Text></View><View style={{flex:1}}><Text style={s.author}>{entry.channel_name}</Text><Text style={s.text}>@{entry.channel_handle}</Text></View></View></Pressable>
    <Text style={s.title}>{entry.title}</Text>
    <Text style={s.text} numberOfLines={3}>{entry.description}</Text>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:explain}} onPress={()=>setExplain(!explain)}><Text style={s.text}>ⓘ Warum sehe ich das?</Text></Pressable>
    {explain&&<Text style={s.text}>Freigegebene Kurzvideos, nach Veröffentlichungsdatum sortiert. Keine personalisierte Gewichtung.</Text>}
   </View>
   <View style={s.track}><View style={[s.progress,{width:((current+1)/shorts.length*100)+'%' as `${number}%`}]}/></View>
  </Animated.View>
  <View style={s.nav}>
   <Pressable accessibilityRole="button" disabled={current===0} style={[s.button,current===0&&s.disabled]} onPress={()=>move(-1)}><Text style={s.text}>↑ Vorheriges</Text></Pressable>
   <Pressable accessibilityRole="button" disabled={current===shorts.length-1} style={[s.button,current===shorts.length-1&&s.disabled]} onPress={()=>move(1)}><Text style={s.text}>↓ Nächstes</Text></Pressable>
  </View>
 </View>;
}
const s=StyleSheet.create({
 white:{color:'#fff'},pill:{alignSelf:'flex-start',paddingHorizontal:12,paddingVertical:6,borderRadius:20,backgroundColor:'rgba(30,30,40,0.78)',borderWidth:1,borderColor:'#52525b'},creator:{flexDirection:'row',alignItems:'center',gap:10},avatar:{width:42,height:42,borderRadius:21,backgroundColor:'#881337',borderWidth:1,borderColor:'#ff315e',alignItems:'center',justifyContent:'center'},track:{position:'absolute',bottom:0,left:0,right:0,height:3,backgroundColor:'#45454e'},progress:{height:3,backgroundColor:'#ff315e'},pause:{flex:1,alignItems:'center',justifyContent:'center'},play:{color:'#fff',fontSize:34,backgroundColor:'rgba(0,0,0,0.6)',padding:18,borderRadius:40},
 root:{alignItems:'center',gap:12,paddingVertical:12},frame:{backgroundColor:'#09090b',borderRadius:26,overflow:'hidden',borderWidth:1,borderColor:'#33333d'},top:{position:'absolute',top:0,left:0,right:0,padding:16,backgroundColor:'rgba(12,12,18,0.65)',gap:5},brand:{color:'#ff315e',fontWeight:'800',fontSize:16,letterSpacing:1.5},text:{color:'#f4f4f5',fontSize:14},author:{color:'#fff',fontWeight:'700',fontSize:16},title:{color:'#fff',fontWeight:'700',fontSize:20},bottom:{position:'absolute',bottom:12,left:0,right:0,padding:16,gap:8,backgroundColor:'rgba(12,12,18,0.78)'},sound:{position:'absolute',top:85,right:8,padding:10,borderRadius:18,backgroundColor:'rgba(12,12,18,0.8)'},status:{color:'#fff',position:'absolute',top:'40%',left:12,right:12,textAlign:'center'},nav:{flexDirection:'row',gap:10},button:{backgroundColor:'#25252e',padding:12,borderRadius:18,minHeight:44},disabled:{opacity:0.35},empty:{backgroundColor:'#111116',padding:24,borderRadius:20,gap:12}
});
