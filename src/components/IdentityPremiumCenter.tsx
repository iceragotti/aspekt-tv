import React,{useEffect,useState,useRef} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {supabase} from '../lib/supabase';
import {privateVideoEnabled} from '../lib/privateVideo';
type RequestRow={id:string;kind:'person'|'organization';state:string;created_at:string};
const states:Record<string,string>={pending:'Eingereicht',reviewing:'In Prüfung',approved:'Genehmigt',declined:'Abgelehnt',withdrawn:'Zurückgezogen'};
const plans=[
 {code:'free',name:'ASPEKT Free',month:'0,00',year:'0,00',color:'#a1a1aa'},
 {code:'verified',name:'ASPEKT Verified',month:'4,99',year:'49,99',color:'#3897ff'},
 {code:'verified_plus',name:'ASPEKT Verified Plus',month:'9,99',year:'99,99',color:'#ff6688'},
 {code:'business',name:'ASPEKT Business',month:'24,99',year:'249,99',color:'#eab308'}
];
export default function IdentityPremiumCenter({ownerId}:{ownerId:string}){
 const [requests,setRequests]=useState<RequestRow[]|null>(null);
 const [requestBusy,setRequestBusy]=useState(false);
 const [requestNotice,setRequestNotice]=useState('');
 const [kind,setKind]=useState<'person'|'organization'>('person');
 const [confirm,setConfirm]=useState<string|null>(null);
 const active=useRef(false),lock=useRef(false);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 async function authorize(){
  if(!privateVideoEnabled)throw Error('disabled');
  const user=await supabase.auth.getUser();
  const gate=await supabase.rpc('beta_is_onboarded');
  if(user.error||user.data.user?.id!==ownerId||gate.error||gate.data!==true||!active.current)throw Error('access');
 }
 async function requestAction(action:'apply'|'withdraw',id?:string){
  if(lock.current||!requests)return;
  lock.current=true;setRequestBusy(true);setRequestNotice('');
  try{
   await authorize();
   const result=action==='apply'?await supabase.rpc('identity_verification_apply',{p_kind:kind}):await supabase.rpc('identity_verification_withdraw',{p_id:id});
   if(result.error)throw result.error;
   if(active.current){setConfirm(null);setRequestNotice('Antragsstatus wird aktualisiert.');}
  }catch{if(active.current)setRequestNotice('Vorgang nicht bestätigt. Bitte Status prüfen.');}
  finally{lock.current=false;if(active.current){setRequestBusy(false);setRevision(n=>n+1);}}
 }
 const [annual,setAnnual]=useState(false);
 const [revision,setRevision]=useState(0);
 const [status,setStatus]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 useEffect(()=>{
  let active=true;
  setStatus(null);setRequests(null);setLoading(true);
  void (async()=>{
   try{
    if(!privateVideoEnabled)return;
    const user=await supabase.auth.getUser();
    if(user.error||user.data.user?.id!==ownerId)return;
    const gate=await supabase.rpc('beta_is_onboarded');
    if(gate.error||gate.data!==true)return;
    const [result,applications]=await Promise.all([supabase.rpc('identity_subscription_status'),supabase.rpc('identity_verification_requests')]);
    const check=await supabase.auth.getUser();
    if(active&&!applications.error&&!check.error&&check.data.user?.id===ownerId&&Array.isArray(applications.data))setRequests(applications.data as RequestRow[]);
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
  <Text accessibilityRole="header" style={s.title}>Meine Verifizierung</Text>
  <Text style={s.hint}>Beta-Antragsverfahren. Noch keine Nachweisprüfung oder automatische Freigabe.</Text>
  {requests===null?<Text style={s.text}>Antragsstatus derzeit nicht verfügbar.</Text>:<>
   {requests.map(r=><View key={r.id} style={s.card}>
    <Text style={s.text}>{r.kind==='person'?'Persönliche Identität':'Organisation'} · {states[r.state]??'Unbekannt'}</Text>
    <Text style={s.hint}>{new Date(r.created_at).toLocaleDateString('de-AT')}</Text>
    {['pending','reviewing'].includes(r.state)&&<Pressable accessibilityRole="button" disabled={requestBusy||loading} onPress={()=>confirm===r.id?void requestAction('withdraw',r.id):setConfirm(r.id)} style={s.button}><Text style={s.text}>{confirm===r.id?'Zurückziehen bestätigen':'Antrag zurückziehen'}</Text></Pressable>}
   </View>)}
   {!requests.some(r=>['pending','reviewing'].includes(r.state))&&<>
    <View style={s.row}>{(['person','organization'] as const).map(k=><Pressable key={k} accessibilityRole="radio" accessibilityState={{checked:kind===k}} disabled={requestBusy||loading} onPress={()=>setKind(k)} style={[s.button,kind===k&&s.selected]}><Text style={s.text}>{k==='person'?'Persönlich':'Organisation'}</Text></Pressable>)}</View>
    <Pressable accessibilityRole="button" disabled={requestBusy||loading} onPress={()=>void requestAction('apply')} style={s.button}><Text style={s.text}>Verifizierung beantragen</Text></Pressable>
   </>}
  </>}
  {!!requestNotice&&<Text accessibilityLiveRegion="polite" style={s.hint}>{requestNotice}</Text>}
  <Text style={s.hint}>Ein Abonnement allein bestätigt keine Identität. Datenschutz, Jugendschutz und faire Moderation bleiben kostenlos.</Text>
 </View>;
}
const s=StyleSheet.create({group:{gap:12},row:{flexDirection:'row',gap:8,flexWrap:'wrap'},title:{color:'#ff6688',fontSize:22,fontWeight:'800'},name:{fontSize:18,fontWeight:'700'},price:{color:'#fff',fontSize:24,fontWeight:'700'},text:{color:'#fff',fontSize:15},hint:{color:'#a1a1aa',fontSize:13},card:{gap:8,padding:16,borderWidth:1,borderColor:'#52525b',borderRadius:14},button:{padding:12,minHeight:44,borderRadius:12,backgroundColor:'#27272a'},selected:{borderWidth:1,borderColor:'#ff6688'}});
