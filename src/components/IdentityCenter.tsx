import React,{useEffect,useState} from 'react';
import {Modal,View,Text,TextInput,Pressable,ScrollView,StyleSheet} from 'react-native';
import {supabase,isSupabaseConfigured} from '../lib/supabase';

type LegalDocument={id:string;kind:string;version:string;body:string;published_at:string};
const legalLabels:Record<string,string>={terms:'AGB',privacy:'Datenschutz',community:'Community-Regeln',imprint:'Impressum'};
export default function IdentityCenter(){
 const [open,setOpen]=useState(false);
 const [mode,setMode]=useState<'login'|'register'|'legal'>('login');
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [registrationPassword,setRegistrationPassword]=useState('');
 const [confirmation,setConfirmation]=useState('');
 const [accepted,setAccepted]=useState<string[]>([]);
 const [account,setAccount]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [documents,setDocuments]=useState<LegalDocument[]>([]);
 const [legalStatus,setLegalStatus]=useState<'loading'|'ready'|'error'>('loading');
 useEffect(()=>{
  if(!open||(mode!=='legal'&&mode!=='register'))return;
  let active=true;
  setDocuments([]);setAccepted([]);setLegalStatus('loading');
  if(!isSupabaseConfigured){setLegalStatus('error');return;}
  void (async()=>{
   try{
    const {data,error}=await supabase.from('identity_legal_documents').select('id,kind,version,body,published_at').order('published_at',{ascending:false}).order('id',{ascending:false});
    if(error)throw error;
    const latest=new Map<string,LegalDocument>();
    for(const doc of (data??[]) as LegalDocument[]){if(!latest.has(doc.kind))latest.set(doc.kind,doc);}
    if(active){setDocuments([...latest.values()]);setLegalStatus('ready');}
   }catch{if(active)setLegalStatus('error');}
  })();
  return ()=>{active=false;};
 },[open,mode]);
 useEffect(()=>{
  if(!isSupabaseConfigured)return;
  let active=true;
  void supabase.auth.getSession().then(({data})=>{if(active)setAccount(Boolean(data.session));}).catch(()=>{});
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(active)setAccount(Boolean(session));});
  return ()=>{active=false;subscription.unsubscribe();};
 },[]);
 const close=()=>{setOpen(false);setPassword('');setRegistrationPassword('');setConfirmation('');setAccepted([]);setNotice('');};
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
 const requiredKinds=['terms','privacy','community'];
 const requiredDocs=requiredKinds.map(kind=>documents.find(doc=>doc.kind===kind));
 const legalComplete=legalStatus==='ready'&&requiredDocs.every(doc=>doc&&accepted.includes(doc.id));
 const validDraft=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())&&registrationPassword.length>=12&&registrationPassword===confirmation&&legalComplete;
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
      <Text style={s.text}>Formularvorschau: Es wird kein Konto angelegt und keine Zustimmung gespeichert.</Text>
      <TextInput accessibilityLabel="E-Mail" placeholder="E-Mail" placeholderTextColor="#a1a1aa" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} style={s.input}/>
      <TextInput accessibilityLabel="Neues Passwort" placeholder="Passwort (mindestens 12 Zeichen)" placeholderTextColor="#a1a1aa" secureTextEntry autoComplete="new-password" value={registrationPassword} onChangeText={setRegistrationPassword} style={s.input}/>
      <TextInput accessibilityLabel="Passwort wiederholen" placeholder="Passwort wiederholen" placeholderTextColor="#a1a1aa" secureTextEntry autoComplete="new-password" value={confirmation} onChangeText={setConfirmation} style={s.input}/>
      {!!confirmation&&registrationPassword!==confirmation&&<Text style={s.text}>Die Passwörter stimmen nicht überein.</Text>}
      {legalStatus!=='ready'&&<Text style={s.text}>Rechtstexte noch nicht verfügbar.</Text>}
      {requiredDocs.map((doc,index)=>doc?<View key={doc.id} style={s.legalDocument}>
       <Text style={s.title}>{legalLabels[doc.kind]} · {doc.version}</Text>
       <Text selectable style={s.text}>{doc.body}</Text>
       <Pressable accessibilityRole="checkbox" accessibilityState={{checked:accepted.includes(doc.id)}} onPress={()=>setAccepted(old=>old.includes(doc.id)?old.filter(id=>id!==doc.id):[...old,doc.id])} style={s.button}>
        <Text style={s.text}>{accepted.includes(doc.id)?'☑':'☐'} {doc.kind==='privacy'?'Datenschutzhinweise zur Kenntnis genommen':'Ich akzeptiere diese Version'}</Text>
       </Pressable>
      </View>:<Text key={requiredKinds[index]} style={s.text}>{legalLabels[requiredKinds[index]]}: noch nicht verfügbar.</Text>)}
      <Text accessibilityLiveRegion="polite" style={s.text}>{validDraft?'Formular vollständig. Registrierung bleibt bis zur Freigabe gesperrt.':'Bitte alle Felder und erforderlichen Rechtstexte prüfen.'}</Text>
      {action('Registrierung noch gesperrt',()=>{},true)}
      {action('Zur Anmeldung',()=>{setRegistrationPassword('');setConfirmation('');setAccepted([]);setMode('login');})}
     </>}
     {mode==='legal'&&<>
      <Text style={s.title}>Legal & Privacy</Text>
      {legalStatus==='loading'&&<Text accessibilityLiveRegion="polite" style={s.text}>Rechtstexte werden geladen …</Text>}
      {legalStatus==='error'&&<Text accessibilityLiveRegion="polite" style={s.text}>Rechtstexte derzeit nicht abrufbar. Die Registrierung bleibt gesperrt.</Text>}
      {legalStatus==='ready'&&documents.length===0&&<Text style={s.text}>Noch keine freigegebenen Rechtstexte verfügbar.</Text>}
      {documents.map(doc=><View key={doc.id} style={s.legalDocument}>
       <Text accessibilityRole="header" style={s.title}>{legalLabels[doc.kind]??doc.kind}</Text>
       <Text style={s.text}>Version {doc.version}</Text>
       <Text selectable style={s.text}>{doc.body}</Text>
      </View>)}
      <Text style={s.text}>Es werden hier noch keine Zustimmungen erhoben.</Text>
      {action('Zurück',()=>setMode('login'))}
     </>}
     {mode!=='legal'&&action('AGB · Datenschutz · Impressum',()=>{setPassword('');setRegistrationPassword('');setConfirmation('');setAccepted([]);setMode('legal');})}
     {!!notice&&<Text accessibilityLiveRegion="polite" style={s.text}>{notice}</Text>}
    </View>
   </ScrollView>
  </Modal>
 </>;
}
const s=StyleSheet.create({screen:{flexGrow:1,backgroundColor:'#09090e',padding:24,justifyContent:'center',alignItems:'center'},panel:{width:'100%',maxWidth:460,gap:16},header:{padding:10,borderRadius:18,borderWidth:1,borderColor:'#be123c'},accent:{color:'#ff6688',fontWeight:'700'},brand:{color:'#ff315e',fontSize:28,fontWeight:'800',letterSpacing:2},title:{color:'#fff',fontSize:22,fontWeight:'700'},text:{color:'#f4f4f5',fontSize:15},input:{backgroundColor:'#1c1c25',borderColor:'#52525b',borderWidth:1,borderRadius:14,padding:14,color:'#fff',minHeight:48},button:{backgroundColor:'#881337',padding:14,borderRadius:14,minHeight:44},legalDocument:{gap:10,padding:16,borderWidth:1,borderColor:'#52525b',borderRadius:14},disabled:{opacity:0.4}});
