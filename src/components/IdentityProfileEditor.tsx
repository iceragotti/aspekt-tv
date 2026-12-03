import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet,Platform,Image} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {File} from 'expo-file-system';
import {supabase} from '../lib/supabase';
import {privateVideoEnabled} from '../lib/privateVideo';

type Draft={username:string;display_name:string;biography:string;visibility:'private'|'beta'};
const empty:Draft={username:'',display_name:'',biography:'',visibility:'private'};
export default function IdentityProfileEditor({ownerId,onChanged}:{ownerId:string;onChanged?:()=>void}){
 const [draft,setDraft]=useState<Draft>(empty);
 const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
 const [avatar,setAvatar]=useState<string|null>(null);
 const [exists,setExists]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const active=useRef(false);
 const saving=useRef(false);
 useEffect(()=>{
  active.current=true;
  let current=true;
  setDraft(empty);setStatus('loading');
  void (async()=>{
   try{
    if(!privateVideoEnabled)throw Error('disabled');
    const {data:user,error:authError}=await supabase.auth.getUser();
    if(authError||user.user?.id!==ownerId)throw Error('account');
    const {data:approved,error:gateError}=await supabase.rpc('beta_is_onboarded');
    if(gateError||approved!==true)throw Error('gate');
    const {data,error}=await supabase.from('identity_profiles').select('username,display_name,biography,visibility,avatar_path').eq('owner_id',ownerId).maybeSingle();
    if(error)throw error;
    if(current){setExists(Boolean(data));setDraft(data?{username:data.username,display_name:data.display_name,biography:data.biography,visibility:data.visibility==='beta'?'beta':'private'}:empty);setStatus('ready');}
    if(data?.avatar_path===ownerId+'/avatar.jpg'){const result=await supabase.storage.from('aspekt-identity-avatars').createSignedUrl(data.avatar_path,60);if(current&&!result.error)setAvatar(result.data.signedUrl);}
   }catch{if(current)setStatus('error');}
  })();
  return ()=>{current=false;active.current=false;};
 },[ownerId]);
 const valid=/^[a-z0-9_]{3,30}$/.test(draft.username)&&draft.display_name.trim().length>=1&&draft.display_name.trim().length<=80&&draft.biography.length<=500;
 async function save(){
  if(!valid||status!=='ready'||saving.current||!privateVideoEnabled)return;
  saving.current=true;setBusy(true);setNotice('');
  try{
   const {data,error:authError}=await supabase.auth.getUser();
   if(authError||data.user?.id!==ownerId||!active.current)throw Error('account');
   const {data:approved,error:gateError}=await supabase.rpc('beta_is_onboarded');
   if(gateError||approved!==true||!active.current)throw Error('gate');
   const {error}=await supabase.from('identity_profiles').upsert({...draft,display_name:draft.display_name.trim()},{onConflict:'owner_id'});
   if(error){if(error.code==='23505'){if(active.current)setNotice('Benutzername nicht verfügbar.');return;}throw error;}
   if(active.current){setExists(true);setNotice('Profil gespeichert.');onChanged?.();}
  }catch{if(active.current)setNotice('Profil konnte nicht gespeichert werden.');}
  finally{saving.current=false;if(active.current)setBusy(false);}
 }
 async function uploadAvatar(){
  if(!exists||busy||saving.current||!privateVideoEnabled)return;
  saving.current=true;setBusy(true);setNotice('');
  try{
   const picked=await DocumentPicker.getDocumentAsync({type:'image/jpeg',multiple:false,copyToCacheDirectory:true});
   if(picked.canceled||!active.current)return;
   const asset=picked.assets[0];
   if(!asset||!asset.size||asset.size>2097152)throw Error('size');
   const bytes=Platform.OS==='web'?await asset.file?.arrayBuffer():await new File(asset.uri).arrayBuffer();
   if(!bytes||bytes.byteLength<4||bytes.byteLength>2097152)throw Error('size');
   const b=new Uint8Array(bytes);
   if(b[0]!==255||b[1]!==216||b[2]!==255||b[b.length-2]!==255||b[b.length-1]!==217)throw Error('format');
   const {data:user,error:authError}=await supabase.auth.getUser();
   if(authError||user.user?.id!==ownerId||!active.current)throw Error('account');
   const {data:approved,error:gateError}=await supabase.rpc('beta_is_onboarded');
   if(gateError||approved!==true||!active.current)throw Error('gate');
   const path=ownerId+'/avatar.jpg';
   const bucket=supabase.storage.from('aspekt-identity-avatars');
   const uploaded=await bucket.upload(path,bytes,{contentType:'image/jpeg',upsert:true,cacheControl:'0'});
   if(uploaded.error)throw uploaded.error;
   const updated=await supabase.from('identity_profiles').update({avatar_path:path}).eq('owner_id',ownerId).select('avatar_path').single();
   if(updated.error||updated.data.avatar_path!==path)throw Error('profile');
   const signed=await bucket.createSignedUrl(path,60);
   if(signed.error)throw signed.error;
   if(active.current){setAvatar(signed.data.signedUrl);setNotice('Profilbild gespeichert.');}
  }catch{if(active.current)setNotice('Profilbild nicht vollständig gespeichert. Bitte JPEG bis 2 MB auswählen und erneut versuchen.');}
  finally{saving.current=false;if(active.current)setBusy(false);}
 }
 const field=(key:'username'|'display_name'|'biography',label:string,maxLength:number)=><View style={s.group}>
  <Text style={s.text}>{label}</Text>
  <TextInput accessibilityLabel={label} value={draft[key]} editable={!busy} maxLength={maxLength} autoCapitalize={key==='username'?'none':'sentences'} autoCorrect={key!=='username'} multiline={key==='biography'} onChangeText={value=>setDraft(old=>({...old,[key]:value}))} style={[s.input,key==='biography'&&{minHeight:100}]}/>
 </View>;
 return <View style={s.group}>
  <Text style={s.title}>Mein ASPEKT-Profil</Text>
  {status!=='ready'?<Text style={s.text}>{status==='loading'?'Profil wird geladen …':'Profil derzeit nicht verfügbar. Eine Beta-Freigabe ist erforderlich.'}</Text>:<>
   {avatar&&<Image accessibilityLabel="Dein Profilbild" source={{uri:avatar}} style={{width:88,height:88,borderRadius:44}}/>}
   <Pressable accessibilityRole="button" disabled={!exists||busy} onPress={()=>void uploadAvatar()} style={[s.button,(!exists||busy)&&{opacity:0.4}]}><Text style={s.text}>Profilbild auswählen und hochladen</Text></Pressable>
   <Text style={s.hint}>{exists?'JPEG bis 2 MB · nur für dich sichtbar':'Bitte zuerst dein Profil speichern.'}</Text>
   {field('username','Benutzername',30)}
   <Text style={s.hint}>3–30 Kleinbuchstaben, Zahlen oder Unterstriche.</Text>
   {field('display_name','Anzeigename',80)}
   {field('biography','Biografie',500)}
   <Text style={s.hint}>{draft.biography.length}/500</Text>
   <Text style={s.title}>Privatsphäre</Text>
   {(['private','beta'] as const).map(value=><Pressable key={value} accessibilityRole="radio" accessibilityState={{checked:draft.visibility===value,disabled:busy}} disabled={busy} onPress={()=>setDraft(old=>({...old,visibility:value}))} style={[s.button,draft.visibility===value&&s.selected]}><Text style={s.text}>{draft.visibility===value?'●':'○'} {value==='private'?'Privat – nur ich':'Für freigegebene Beta-Mitglieder sichtbar'}</Text></Pressable>)}
   <Pressable accessibilityRole="button" disabled={!valid||busy} onPress={()=>void save()} style={[s.button,s.selected,(!valid||busy)&&{opacity:0.4}]}><Text style={s.text}>{busy?'Speichern …':'Profil speichern'}</Text></Pressable>
   {!!notice&&<Text accessibilityLiveRegion="polite" style={s.text}>{notice}</Text>}
  </>}
 </View>;
}
const s=StyleSheet.create({group:{gap:10},title:{color:'#fff',fontSize:20,fontWeight:'700'},text:{color:'#fff',fontSize:15},hint:{color:'#a1a1aa',fontSize:13},input:{backgroundColor:'#1c1c25',color:'#fff',borderColor:'#52525b',borderWidth:1,borderRadius:14,padding:14,minHeight:48},button:{padding:14,minHeight:48,borderRadius:14,borderWidth:1,borderColor:'#52525b'},selected:{backgroundColor:'#881337',borderColor:'#fb7185'}});
