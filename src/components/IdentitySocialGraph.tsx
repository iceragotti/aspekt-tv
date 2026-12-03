import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet} from 'react-native';
import {supabase} from '../lib/supabase';
import {privateVideoEnabled} from '../lib/privateVideo';

type Person={owner_id:string;username:string;display_name?:string;visibility?:string;relationship?:string};
type Action='follow'|'unfollow'|'accept'|'reject'|'block'|'unblock';
export default function IdentitySocialGraph({ownerId,onChanged}:{ownerId:string;onChanged?:()=>void}){
 const [query,setQuery]=useState('');
 const [results,setResults]=useState<Person[]>([]);
 const [requests,setRequests]=useState<Person[]>([]);
 const [blocks,setBlocks]=useState<Person[]>([]);
 const [counts,setCounts]=useState<{followers:number;following:number}|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [confirm,setConfirm]=useState<Person|null>(null);
 const active=useRef(false);
 const lock=useRef(false);
 async function authorize(){
  if(!privateVideoEnabled||!active.current)throw Error('disabled');
  const user=await supabase.auth.getUser();
  if(user.error||user.data.user?.id!==ownerId)throw Error('account');
  const gate=await supabase.rpc('beta_is_onboarded');
  if(gate.error||gate.data!==true||!active.current)throw Error('gate');
 }
 async function refresh(term:string){
  await authorize();
  const [c,r,b,p]=await Promise.all([
   supabase.rpc('identity_graph_counts'),supabase.rpc('identity_graph_requests'),
   supabase.rpc('identity_graph_blocks'),
   /^[a-z0-9_]{3,30}$/.test(term)?supabase.rpc('identity_graph_search',{p_query:term}):Promise.resolve({data:[],error:null})
  ]);
  if(c.error||r.error||b.error||p.error)throw Error('load');
  if(active.current){setCounts(c.data?.[0]??null);setRequests(r.data??[]);setBlocks(b.data??[]);setResults(p.data??[]);}
 }
 async function run(term:string,person?:Person,action?:Action){
  if(lock.current)return;
  lock.current=true;setBusy(true);setNotice('');
  try{
   await authorize();
   if(person&&action){
    const response=await supabase.rpc('identity_graph_action',{p_target:person.owner_id,p_action:action});
    if(response.error)throw response.error;
    if(active.current)onChanged?.();
   }
   await refresh(term);
   if(active.current&&person)setNotice('Netzwerk aktualisiert.');
  }catch{if(active.current){setCounts(null);setResults([]);setRequests([]);setBlocks([]);setNotice('Netzwerk derzeit nicht verfügbar. Beta-Freigabe und eigenes Profil erforderlich.');}}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 useEffect(()=>{active.current=true;void run('');return()=>{active.current=false;};},[ownerId]);
 const term=query.trim().toLowerCase();
 const button=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={busy||disabled} onPress={fn} style={[s.button,(busy||disabled)&&s.disabled]}><Text style={s.text}>{label}</Text></Pressable>;
 const personLabel=(p:Person)=><Text style={s.text}>{p.display_name? p.display_name+' · ':''}@{p.username}</Text>;
 return <View style={s.group}>
  <Text style={s.title}>Mein Netzwerk</Text>
  <Text style={s.text}>{counts?counts.followers+' Follower · '+counts.following+' Gefolgt':'Follower-Zähler nicht verfügbar'}</Text>
  {button('Netzwerk aktualisieren',()=>void run(term))}
  <TextInput accessibilityLabel="Benutzername suchen" placeholder="Benutzername suchen" placeholderTextColor="#a1a1aa" value={query} editable={!busy} maxLength={30} autoCapitalize="none" autoCorrect={false} onChangeText={value=>{setQuery(value);setResults([]);setConfirm(null);}} style={s.input}/>
  {button('Suchen',()=>void run(term),!(/^[a-z0-9_]{3,30}$/.test(term)))}
  {results.map(p=><View key={p.owner_id} style={s.item}>
   {personLabel(p)}
   <Text style={s.hint}>{p.visibility==='private'?'Privates Profil':'Beta-Profil'}</Text>
   {p.relationship==='accepted'?button('Entfolgen',()=>void run(term,p,'unfollow')):p.relationship==='pending'?button('Anfrage zurückziehen',()=>void run(term,p,'unfollow')):button(p.visibility==='private'?'Folgeanfrage senden':'Folgen',()=>void run(term,p,'follow'))}
   {button('Blockieren',()=>setConfirm(p))}
  </View>)}
  <Text style={s.title}>Folgeanfragen ({requests.length})</Text>
  {requests.map(p=><View key={p.owner_id} style={s.item}>{personLabel(p)}{button('Annehmen',()=>void run(term,p,'accept'))}{button('Ablehnen',()=>void run(term,p,'reject'))}{button('Blockieren',()=>setConfirm(p))}</View>)}
  <Text style={s.title}>Blockierte Konten</Text>
  {blocks.map(p=><View key={p.owner_id} style={s.item}>{personLabel(p)}{button('Entblockieren',()=>void run(term,p,'unblock'))}</View>)}
  {confirm&&<View style={s.item}><Text style={s.text}>@{confirm.username} blockieren? Bestehende Folgebeziehungen werden entfernt.</Text>{button('Blockierung bestätigen',()=>{const p=confirm;setConfirm(null);void run(term,p,'block');})}{button('Abbrechen',()=>setConfirm(null))}</View>}
  {busy&&<Text style={s.hint}>Netzwerk wird geladen …</Text>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.text}>{notice}</Text>}
 </View>;
}
const s=StyleSheet.create({group:{gap:12},item:{gap:8,padding:12,borderWidth:1,borderColor:'#52525b',borderRadius:14},title:{color:'#fff',fontSize:20,fontWeight:'700'},text:{color:'#fff',fontSize:15},hint:{color:'#a1a1aa',fontSize:13},input:{backgroundColor:'#1c1c25',color:'#fff',borderColor:'#52525b',borderWidth:1,borderRadius:14,padding:14,minHeight:48},button:{backgroundColor:'#881337',padding:12,borderRadius:14,minHeight:44},disabled:{opacity:0.4}});
