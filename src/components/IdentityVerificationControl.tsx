import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {supabase} from '../lib/supabase';
import {privateVideoEnabled} from '../lib/privateVideo';
type Entry={id:string;username:string;kind:string;state:string;created_at:string};
const reasons=[['insufficient_evidence','Unzureichende Nachweise'],['ineligible','Voraussetzungen nicht erfüllt'],['identity_mismatch','Identität stimmt nicht überein']];
export default function IdentityVerificationControl({ownerId}:{ownerId:string}){
 const [rows,setRows]=useState<Entry[]|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [selection,setSelection]=useState<{id:string;reason:string}|null>(null);
 const alive=useRef(false),lock=useRef(false);
 async function authorize(){
  if(!privateVideoEnabled||!alive.current)throw Error('disabled');
  const u=await supabase.auth.getUser();
  if(u.error||u.data.user?.id!==ownerId||!alive.current)throw Error('access');
 }
 async function run(id?:string,reason?:string){
  if(lock.current)return;
  lock.current=true;setBusy(true);setNotice('');
  try{
   await authorize();
   if(id){
    const result=await supabase.rpc('identity_verification_review',{p_id:id,p_decision:reason?'declined':'reviewing',p_reason:reason??'review_started'});
    if(result.error)throw result.error;
   }
   const result=await supabase.rpc('identity_verification_queue');
   await authorize();
   if(result.error||!Array.isArray(result.data))throw Error('queue');
   if(alive.current){setRows(result.data as Entry[]);setSelection(null);}
  }catch{if(alive.current){setRows(null);setSelection(null);setNotice('Zugriff oder Aktualisierung nicht bestätigt.');}}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 useEffect(()=>{alive.current=true;void run();return()=>{alive.current=false;};},[ownerId]);
 if(rows===null)return null;
 return <View style={s.group}>
  <Text accessibilityRole="header" style={s.title}>ASPEKT · Verifizierungsverwaltung</Text>
  <Text style={s.text}>Offene Anträge · maximal 100 Einträge</Text>
  <Pressable disabled={busy} onPress={()=>void run()} style={s.button}><Text style={s.text}>Aktualisieren</Text></Pressable>
  {!rows.length&&<Text style={s.text}>Keine offenen Anträge.</Text>}
  {rows.map(r=><View key={r.id} style={s.card}>
   <Text style={s.text}>@{r.username} · {r.kind==='person'?'Persönlich':'Organisation'}</Text>
   <Text style={s.text}>{r.state==='pending'?'Eingereicht':'In Prüfung'}</Text>
   {r.state==='pending'?<Pressable disabled={busy} onPress={()=>void run(r.id)} style={s.button}><Text style={s.text}>Prüfung beginnen</Text></Pressable>:reasons.map(([code,label])=><Pressable key={code} disabled={busy} onPress={()=>setSelection({id:r.id,reason:code})} style={s.button}><Text style={s.text}>{label}</Text></Pressable>)}
   {selection?.id===r.id&&<View style={s.group}><Text style={s.text}>Ablehnung bestätigen: {reasons.find(x=>x[0]===selection.reason)?.[1]}</Text><Pressable disabled={busy} onPress={()=>void run(r.id,selection.reason)} style={s.button}><Text style={s.text}>Antrag ablehnen</Text></Pressable><Pressable onPress={()=>setSelection(null)} style={s.button}><Text style={s.text}>Abbrechen</Text></Pressable></View>}
  </View>)}
  {!!notice&&<Text style={s.text}>{notice}</Text>}
  <Text style={s.text}>Genehmigungen sind bis zur sicheren Nachweisprüfung deaktiviert.</Text>
 </View>;
}
const s=StyleSheet.create({group:{gap:12},title:{color:'#ff6688',fontSize:22,fontWeight:'800'},text:{color:'#fff',fontSize:15},card:{gap:8,padding:12,borderWidth:1,borderColor:'#52525b',borderRadius:12},button:{padding:12,minHeight:44,backgroundColor:'#27272a',borderRadius:10}});
