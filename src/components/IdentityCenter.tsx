import React,{useEffect,useState} from 'react';
import {Modal,View,Text,TextInput,Pressable,ScrollView,StyleSheet} from 'react-native';
import {supabase,isSupabaseConfigured} from '../lib/supabase';

export default function IdentityCenter(){
 const [open,setOpen]=useState(false);
 const [mode,setMode]=useState<'login'|'register'|'legal'>('login');
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [account,setAccount]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 useEffect(()=>{
  if(!isSupabaseConfigured)return;
  let active=true;
  void supabase.auth.getSession().then(({data})=>{if(active)setAccount(Boolean(data.session));}).catch(()=>{});
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(active)setAccount(Boolean(session));});
  return ()=>{active=false;subscription.unsubscribe();};
 },[]);
 const close=()=>{setOpen(false);setPassword('');setNotice('');};
 async function login(){
  if(busy||!isSupabaseConfigured)return;
  setBusy(true);setNotice('');
  try{
   const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
   if(error)throw error;
   setPassword('');setNotice('Anmeldung erfolgreich. Bestehende Zugangsregeln gelten weiterhin.');
  }catch{setNotice('Anmeldung nicht möglich. Bitte Zugangsdaten prüfen.');}
  finally{setBusy(false);}
 }
 async function logout(){
  if(busy)return;
  setBusy(true);
  try{const {error}=await supabase.auth.signOut();if(error)throw error;setPassword('');setNotice('Abgemeldet.');}
  catch{setNotice('Abmeldung fehlgeschlagen. Bitte erneut versuchen.');}
  finally{setBusy(false);}
 }
 const action=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={fn} style={[s.button,disabled&&s.disabled]}><Text style={s.text}>{label}</Text></Pressable>;
 return <>
  <Pressable accessibilityRole="button" onPress={()=>{setMode('login');setOpen(true);}} style={s.header}><Text style={s.accent}>{account?'Mein Konto':'ASPEKT ID'}</Text></Pressable>
  <Modal visible={open} animationType="slide" onRequestClose={close}>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.screen}>
    <View style={s.panel}>
     <Text style={s.brand}>ASPEKT ID</Text>
     <Text style={s.title}>Deine Stimme. Deine Freiheit.</Text>
     {action('Schließen / als Gast weiter',close)}
     {mode==='login'&&<>
      <Text style={s.title}>{account?'Mein Konto':'Anmelden'}</Text>
      {account?action('Abmelden',()=>void logout(),busy):<>
       <TextInput accessibilityLabel="E-Mail" placeholder="E-Mail" placeholderTextColor="#a1a1aa" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} style={s.input}/>
       <TextInput accessibilityLabel="Passwort" placeholder="Passwort" placeholderTextColor="#a1a1aa" secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} style={s.input}/>
       {action('Anmelden',()=>void login(),busy||!isSupabaseConfigured||!email.trim()||!password)}
       {action('Neues Konto erstellen',()=>{setPassword('');setMode('register');})}
      </>}
     </>}
     {mode==='register'&&<>
      <Text style={s.title}>Konto erstellen</Text>
      <Text style={s.text}>Die öffentliche Registrierung ist noch nicht freigegeben. Bestehende Einladungs- und Zugangsregeln bleiben aktiv.</Text>
      <Text style={s.text}>Vor der Freigabe werden E-Mail-Bestätigung, Nutzungsbedingungen und Datenschutzinformationen integriert.</Text>
      {action('Zur Anmeldung',()=>setMode('login'))}
     </>}
     {mode==='legal'&&<>
      <Text style={s.title}>Legal & Privacy</Text>
      <Text style={s.text}>Entwicklungsstand: Die endgültigen Rechtstexte sind noch nicht veröffentlicht. Hier werden AGB, Datenschutzinformationen, Impressum und Community-Regeln zugänglich gemacht.</Text>
      <Text style={s.text}>Es werden hier noch keine Zustimmungen erhoben.</Text>
      {action('Zurück',()=>setMode('login'))}
     </>}
     {mode!=='legal'&&action('AGB · Datenschutz · Impressum',()=>{setPassword('');setMode('legal');})}
     {!!notice&&<Text accessibilityLiveRegion="polite" style={s.text}>{notice}</Text>}
    </View>
   </ScrollView>
  </Modal>
 </>;
}
const s=StyleSheet.create({screen:{flexGrow:1,backgroundColor:'#09090e',padding:24,justifyContent:'center',alignItems:'center'},panel:{width:'100%',maxWidth:460,gap:16},header:{padding:10,borderRadius:18,borderWidth:1,borderColor:'#be123c'},accent:{color:'#ff6688',fontWeight:'700'},brand:{color:'#ff315e',fontSize:28,fontWeight:'800',letterSpacing:2},title:{color:'#fff',fontSize:22,fontWeight:'700'},text:{color:'#f4f4f5',fontSize:15},input:{backgroundColor:'#1c1c25',borderColor:'#52525b',borderWidth:1,borderRadius:14,padding:14,color:'#fff',minHeight:48},button:{backgroundColor:'#881337',padding:14,borderRadius:14,minHeight:44},disabled:{opacity:0.4}});
