import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,StyleSheet,useWindowDimensions,PanResponder} from 'react-native';
import {VideoView,useVideoPlayer} from 'expo-video';
import {approvedVideoPlayback,type PublicVideoEntry} from '../../lib/videoPlatform';

function Clip({entry}:{entry:PublicVideoEntry}){
 const player=useVideoPlayer(null,p=>{p.loop=true;p.muted=true;});
 const [muted,setMuted]=useState(true);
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
  <VideoView player={player} nativeControls contentFit="contain" style={StyleSheet.absoluteFill}/>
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
 const shorts=entries.filter(v=>v.kind==='short').sort((a,b)=>b.published_at.localeCompare(a.published_at)||a.id.localeCompare(b.id));
 const current=Math.min(index,Math.max(0,shorts.length-1));
 const entry=shorts[current];
 const move=(delta:number)=>{setIndex(Math.max(0,Math.min(shorts.length-1,current+delta)));setExplain(false);};
 const gesture=PanResponder.create({onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dy)>30&&Math.abs(g.dy)>Math.abs(g.dx)*1.5,onPanResponderRelease:(_,g)=>{if(Math.abs(g.dy)>60)move(g.dy<0?1:-1);}});
 const frameHeight=Math.max(300,Math.min(720,height-160));
 if(!entry)return <View style={s.empty}><Text style={s.brand}>ASPEKT · SHORTS</Text><Text style={s.text}>Noch keine freigegebenen Kurzvideos geladen.</Text></View>;
 return <View style={s.root}>
  <View style={[s.frame,{height:frameHeight,width:Math.min(width-32,frameHeight*9/16,420)}]}>
   <Clip key={entry.id} entry={entry}/>
   <View style={s.top} {...gesture.panHandlers}><Text style={s.brand}>ASPEKT · SHORTS</Text><Text style={s.text}>Neueste · {current+1}/{shorts.length}</Text></View>
   <View style={s.bottom}>
    <Pressable accessibilityRole="button" onPress={()=>onChannel(entry.channel_handle)}><Text style={s.author}>@{entry.channel_handle}</Text></Pressable>
    <Text style={s.title}>{entry.title}</Text>
    <Text style={s.text} numberOfLines={3}>{entry.description}</Text>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:explain}} onPress={()=>setExplain(!explain)}><Text style={s.text}>ⓘ Warum sehe ich das?</Text></Pressable>
    {explain&&<Text style={s.text}>Freigegebene Kurzvideos, nach Veröffentlichungsdatum sortiert. Keine personalisierte Gewichtung.</Text>}
   </View>
  </View>
  <View style={s.nav}>
   <Pressable accessibilityRole="button" disabled={current===0} style={[s.button,current===0&&s.disabled]} onPress={()=>move(-1)}><Text style={s.text}>↑ Vorheriges</Text></Pressable>
   <Pressable accessibilityRole="button" disabled={current===shorts.length-1} style={[s.button,current===shorts.length-1&&s.disabled]} onPress={()=>move(1)}><Text style={s.text}>↓ Nächstes</Text></Pressable>
  </View>
 </View>;
}
const s=StyleSheet.create({
 root:{alignItems:'center',gap:12,paddingVertical:12},frame:{backgroundColor:'#09090b',borderRadius:22,overflow:'hidden',borderWidth:1,borderColor:'#33333d'},top:{position:'absolute',top:0,left:0,right:0,padding:16,backgroundColor:'rgba(12,12,18,0.65)',gap:5},brand:{color:'#ff315e',fontWeight:'800',fontSize:16,letterSpacing:1.5},text:{color:'#f4f4f5',fontSize:14},author:{color:'#fff',fontWeight:'700',fontSize:16},title:{color:'#fff',fontWeight:'700',fontSize:20},bottom:{position:'absolute',bottom:48,left:0,right:0,padding:16,gap:8,backgroundColor:'rgba(12,12,18,0.78)'},sound:{position:'absolute',top:85,right:8,padding:10,borderRadius:18,backgroundColor:'rgba(12,12,18,0.8)'},status:{color:'#fff',position:'absolute',top:'40%',left:12,right:12,textAlign:'center'},nav:{flexDirection:'row',gap:10},button:{backgroundColor:'#25252e',padding:12,borderRadius:18,minHeight:44},disabled:{opacity:0.35},empty:{backgroundColor:'#111116',padding:24,borderRadius:20,gap:12}
});
