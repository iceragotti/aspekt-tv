import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {supabase} from '../lib/supabase';
import {privateVideoEnabled} from '../lib/privateVideo';
const plans=[
 {code:'free',name:'ASPEKT Free',month:'0,00',year:'0,00',color:'#a1a1aa'},
 {code:'verified',name:'ASPEKT Verified',month:'4,99',year:'49,99',color:'#3897ff'},
 {code:'verified_plus',name:'ASPEKT Verified Plus',month:'9,99',year:'99,99',color:'#ff6688'},
 {code:'business',name:'ASPEKT Business',month:'24,99',year:'249,99',color:'#eab308'}
];
export default function IdentityPremiumCenter({ownerId}:{ownerId:string}){
 const [annual,setAnnual]=useState(false);
 const [revision,setRevision]=useState(0);
 const [status,setStatus]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 useEffect(()=>{
  let active=true;
  setStatus(null);setLoading(true);
  void (async()=>{
   try{
    if(!privateVideoEnabled)return;
    const user=await supabase.auth.getUser();
    if(user.error||user.data.user?.id!==ownerId)return;
    const gate=await supabase.rpc('beta_is_onboarded');
    if(gate.error||gate.data!==true)return;
    const result=await supabase.rpc('identity_subscription_status');
    const check=await supabase.auth.getUser();
    if(active&&!result.error&&!check.error&&check.data.user?.id===ownerId&&plans.some(p=>p.code===result.data))setStatus(result.data);
   }catch{}finally{if(active)setLoading(false);}
  })();
  return ()=>{active=false;};
 },[ownerId,revision]);
 return <View style={s.group}>
  <Text accessibilityRole="header" style={s.title}>ASPEKT PREMIUM</Text>
  <Text style={s.text}>Dein ASPEKT. Deine Möglichkeiten.</Text>
  <Text accessibilityLiveRegion="polite" style={s.text}>{loading?'Mitgliedschaft wird geprüft …':status?'Aktueller Tarif: '+plans.find(p=>p.code===status)?.name:'Mitgliedschaft derzeit nicht abrufbar.'}</Text>
  <Pressable accessibilityRole="button" onPress={()=>setRevision(n=>n+1)} disabled={loading} style={s.button}><Text style={s.text}>Status aktualisieren</Text></Pressable>
  <Text style={s.hint}>Tarifvorschau · keine Buchung oder Zahlung möglich.</Text>
  <View style={s.row}>{[false,true].map(a=><Pressable key={String(a)} accessibilityRole="radio" accessibilityState={{checked:annual===a}} onPress={()=>setAnnual(a)} style={[s.button,annual===a&&s.selected]}><Text style={s.text}>{a?'Jährlich':'Monatlich'}</Text></Pressable>)}</View>
  {plans.map(p=><View key={p.code} style={s.card}>
   <Text style={[s.name,{color:p.color}]}>{p.name}</Text>
   <Text style={s.price}>{annual?p.year:p.month} € / {annual?'Jahr':'Monat'}</Text>
   {status===p.code&&<Text style={s.text}>Aktueller Tarif</Text>}
   {p.code!=='free'&&<Text style={s.hint}>Noch nicht buchbar</Text>}
  </View>)}
  <Text style={s.hint}>Ein Abonnement allein bestätigt keine Identität. Datenschutz, Jugendschutz und faire Moderation bleiben kostenlos.</Text>
 </View>;
}
const s=StyleSheet.create({group:{gap:12},row:{flexDirection:'row',gap:8,flexWrap:'wrap'},title:{color:'#ff6688',fontSize:22,fontWeight:'800'},name:{fontSize:18,fontWeight:'700'},price:{color:'#fff',fontSize:24,fontWeight:'700'},text:{color:'#fff',fontSize:15},hint:{color:'#a1a1aa',fontSize:13},card:{gap:8,padding:16,borderWidth:1,borderColor:'#52525b',borderRadius:14},button:{padding:12,minHeight:44,borderRadius:12,backgroundColor:'#27272a'},selected:{borderWidth:1,borderColor:'#ff6688'}});
