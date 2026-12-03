import React,{useEffect,useState} from 'react';
import {Modal,View,Text,TextInput,Pressable,ScrollView,StyleSheet,Platform,Linking} from 'react-native';
import {supabase,isSupabaseConfigured} from '../lib/supabase';

import IdentityProfileEditor from './IdentityProfileEditor';
import IdentitySocialGraph from './IdentitySocialGraph';
import IdentityPostComposer from './IdentityPostComposer';
import IdentityPremiumCenter from './IdentityPremiumCenter';
import IdentityVerificationControl from './IdentityVerificationControl';
import {privateVideoEnabled} from '../lib/privateVideo';
import {parseRecoveryConfirmation,createEmailConfirmationHandler} from '../lib/identityEmailCallback';

function recoveryRedirect():string|null{
 if(!privateVideoEnabled)return null;
 if(Platform.OS!=='web')return 'aspekt-next-beta://auth/recover-password';
 if(typeof window==='undefined')return null;
 const u=new URL(window.location.href);
 return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u.origin)?u.origin+'/auth/recover-password':null;
}

type LegalDocument={id:string;kind:string;version:string;body:string;published_at:string};
const legalLabels:Record<string,string>={terms:'AGB',privacy:'Datenschutz',community:'Community-Regeln',imprint:'Impressum'};
export default function IdentityCenter({onOwnerChange,showPosts=true,feedRevision=0,onSocialChanged}:{onOwnerChange?:(owner:string|null)=>void;showPosts?:boolean;feedRevision?:number;onSocialChanged?:()=>void}={}){
 const [open,setOpen]=useState(false);
 const [mode,setMode]=useState<'login'|'register'|'legal'|'forgot'|'recovery'>('login');
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [registrationPassword,setRegistrationPassword]=useState('');
 const [confirmation,setConfirmation]=useState('');
 const [accepted,setAccepted]=useState<string[]>([]);
 const [recoveryToken,setRecoveryToken]=useState<string|null>(null);
 const [recovering,setRecovering]=useState(false);
 const [account,setAccount]=useState(false);
 const [ownerId,setOwnerId]=useState<string|null>(null);
 useEffect(()=>{onOwnerChange?.(recovering?null:ownerId);},[ownerId,recovering,onOwnerChange]);
 const [verification,setVerification]=useState<'unknown'|'confirmed'|'pending'>('unknown');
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
  void supabase.auth.getSession().then(({data})=>{if(active){setAccount(Boolean(data.session));setOwnerId(data.session?.user.id??null);}}).catch(()=>{});
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{if(!active)return;setAccount(Boolean(session));setOwnerId(session?.user.id??null);if(event==='PASSWORD_RECOVERY'&&session&&recoveryRedirect()){setRecovering(true);setPassword('');setConfirmation('');setNotice('');setMode('recovery');setOpen(true);}if(event==='SIGNED_OUT'){setRecovering(false);setMode('login');}});
  return ()=>{active=false;subscription.unsubscribe();};
 },[]);
 useEffect(()=>{
  if(!open||!account||!isSupabaseConfigured){setVerification('unknown');return;}
  let active=true;
  setVerification('unknown');
  void supabase.auth.getUser().then(({data,error})=>{
   if(active&&!error&&data.user)setVerification(data.user.email_confirmed_at?'confirmed':'pending');
  }).catch(()=>{});
  return ()=>{active=false;};
 },[open,account]);
 useEffect(()=>{
  if(!privateVideoEnabled)return;
  const receive=(url:string|null|undefined)=>{
   const token=parseRecoveryConfirmation(url,Platform.OS==='web'?window.location.origin:undefined);
   if(!token)return;
   if(Platform.OS==='web')window.history.replaceState(null,'','/');
   setRecoveryToken(token);setPassword('');setConfirmation('');setNotice('');setMode('recovery');setOpen(true);
  };
  if(Platform.OS==='web'){if(typeof window!=='undefined')receive(window.location.href);return;}
  const sub=Linking.addEventListener('url',e=>receive(e.url));
  void Linking.getInitialURL().then(receive).catch(()=>{});
  return ()=>sub.remove();
 },[]);
 const [verifyRecovery]=useState(()=>createEmailConfirmationHandler(async token=>supabase.auth.verifyOtp({token_hash:token,type:'recovery'}),()=>privateVideoEnabled));
 async function acceptRecovery(){
  if(busy||!recoveryToken||!privateVideoEnabled)return;
  setBusy(true);
  try{
   const {data,error}=await supabase.auth.getSession();
   if(error||data.session){setNotice('Bitte zuerst abmelden und den Wiederherstellungslink erneut öffnen.');return;}
   const result=await verifyRecovery(recoveryToken);
   setRecoveryToken(null);
   if(result==='confirmed'){setRecovering(true);setMode('recovery');setNotice('Bitte neues Passwort festlegen.');}
   else{setMode('forgot');setNotice('Link ungültig oder abgelaufen.');}
  }catch{setNotice('Wiederherstellung nicht möglich.');}
  finally{setBusy(false);}
 }
 const close=()=>{if(recovering)return;setRecoveryToken(null);setOpen(false);setPassword('');setRegistrationPassword('');setConfirmation('');setAccepted([]);setNotice('');};
 async function login(){
  if(busy||!isSupabaseConfigured)return;
  setBusy(true);setNotice('');
  try{
   const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
   if(error){if(error.code==='email_not_confirmed'){setNotice('Bitte zuerst deine E-Mail-Adresse bestätigen.');return;}throw error;}
   setPassword('');setNotice('Anmeldung erfolgreich. Bestehende Zugangsregeln gelten weiterhin.');
  }catch{setNotice('Anmeldung nicht möglich. Bitte Zugangsdaten prüfen.');}
  finally{setBusy(false);}
 }
 async function requestRecovery(){
  const redirectTo=recoveryRedirect();
  if(busy||!redirectTo||!email.trim())return;
  setBusy(true);setNotice('');
  try{await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo});}
  catch{}
  finally{setNotice('Falls ein Konto existiert, erhältst du einen Link zur Passwort-Wiederherstellung.');setBusy(false);}
 }
 async function finishRecovery(){
  if(busy||!recovering||!recoveryRedirect()||password.length<12||password.length>128||password!==confirmation)return;
  setBusy(true);setNotice('');
  try{
   const {error}=await supabase.auth.updateUser({password});
   if(error)throw error;
   const result=await supabase.auth.signOut({scope:'global'});
   if(result.error)throw result.error;
   setRecovering(false);setMode('login');setNotice('Passwort gespeichert. Bitte erneut anmelden.');
  }catch{setNotice('Vorgang nicht vollständig abgeschlossen. Bitte erneut versuchen oder einen neuen Link anfordern.');}
  finally{setPassword('');setConfirmation('');setBusy(false);}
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
  <Pressable accessibilityRole="button" onPress={()=>{setMode(recovering?'recovery':'login');setOpen(true);}} style={s.header}><Text style={s.accent}>{account?'Mein Konto':'ASPEKT ID'}</Text></Pressable>
  <Modal visible={open} animationType="slide" onRequestClose={close}>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.screen}>
    <View style={s.panel}>
     <Text style={s.brand}>ASPEKT ID</Text>
     <Text style={s.title}>Deine Stimme. Deine Freiheit.</Text>
     {!recovering&&action('Schließen / als Gast weiter',close)}
     {mode==='login'&&<>
      <Text style={s.title}>{account?'Mein Konto':'Anmelden'}</Text>
      {account?<>
       <Text accessibilityLiveRegion="polite" style={s.text}>{verification==='confirmed'?'E-Mail-Adresse bestätigt.':verification==='pending'?'E-Mail-Adresse noch nicht bestätigt.':'E-Mail-Status derzeit nicht geprüft.'}</Text>
       <Text style={s.text}>Die E-Mail-Bestätigung ersetzt keine Beta-Zugangsfreigabe.</Text>
       {privateVideoEnabled&&ownerId&&<IdentityPremiumCenter key={'premium-'+ownerId} ownerId={ownerId}/>}
       {privateVideoEnabled&&ownerId&&<IdentityVerificationControl key={'verification-control-'+ownerId} ownerId={ownerId}/>}
       {privateVideoEnabled&&ownerId&&<IdentityProfileEditor key={ownerId} ownerId={ownerId} onChanged={onSocialChanged}/>}
       {privateVideoEnabled&&ownerId&&<IdentitySocialGraph key={'graph-'+ownerId} ownerId={ownerId} onChanged={onSocialChanged}/>}
       {showPosts&&privateVideoEnabled&&ownerId&&<IdentityPostComposer key={'posts-'+ownerId} ownerId={ownerId} feedRevision={feedRevision}/>}
       {action('Abmelden',()=>void logout(),busy)}
      </>:<>
       <TextInput accessibilityLabel="E-Mail" placeholder="E-Mail" placeholderTextColor="#a1a1aa" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} style={s.input}/>
       <TextInput accessibilityLabel="Passwort" placeholder="Passwort" placeholderTextColor="#a1a1aa" secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} style={s.input}/>
       {action('Anmelden',()=>void login(),busy||!isSupabaseConfigured||!email.trim()||!password)}
       {action('Passwort vergessen?',()=>{setPassword('');setNotice('');setMode('forgot');},!recoveryRedirect())}
       {action('Neues Konto erstellen',()=>{setPassword('');setMode('register');})}
      </>}
     </>}
     {mode==='forgot'&&<>
      <Text style={s.title}>Passwort wiederherstellen</Text>
      <TextInput accessibilityLabel="E-Mail" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} style={s.input}/>
      {action('Wiederherstellungslink anfordern',()=>void requestRecovery(),busy||!recoveryRedirect()||!email.trim())}
      {action('Zur Anmeldung',()=>{setNotice('');setMode('login');},busy)}
     </>}
     {mode==='recovery'&&recoveryToken&&<>
      <Text style={s.text}>Wiederherstellung nur bestätigen, wenn du diesen Link erwartet hast.</Text>
      {action('Wiederherstellung bestätigen',()=>void acceptRecovery(),busy)}
      {action('Abbrechen',()=>{setRecoveryToken(null);setMode('login');},busy)}
     </>}
     {mode==='recovery'&&recovering&&!recoveryToken&&<>
      <Text style={s.title}>Neues Passwort festlegen</Text>
      <TextInput accessibilityLabel="Neues Passwort" secureTextEntry autoComplete="new-password" maxLength={128} value={password} onChangeText={setPassword} style={s.input}/>
      <TextInput accessibilityLabel="Passwort wiederholen" secureTextEntry autoComplete="new-password" maxLength={128} value={confirmation} onChangeText={setConfirmation} style={s.input}/>
      {action('Passwort speichern',()=>void finishRecovery(),busy||!recovering||password.length<12||password!==confirmation)}
      {action('Abbrechen und abmelden',()=>void logout(),busy)}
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
     {!recovering&&mode!=='legal'&&action('AGB · Datenschutz · Impressum',()=>{setPassword('');setRegistrationPassword('');setConfirmation('');setAccepted([]);setMode('legal');})}
     {!!notice&&<Text accessibilityLiveRegion="polite" style={s.text}>{notice}</Text>}
    </View>
   </ScrollView>
  </Modal>
 </>;
}
const s=StyleSheet.create({screen:{flexGrow:1,backgroundColor:'#09090e',padding:24,justifyContent:'center',alignItems:'center'},panel:{width:'100%',maxWidth:460,gap:16},header:{padding:10,borderRadius:18,borderWidth:1,borderColor:'#be123c'},accent:{color:'#ff6688',fontWeight:'700'},brand:{color:'#ff315e',fontSize:28,fontWeight:'800',letterSpacing:2},title:{color:'#fff',fontSize:22,fontWeight:'700'},text:{color:'#f4f4f5',fontSize:15},input:{backgroundColor:'#1c1c25',borderColor:'#52525b',borderWidth:1,borderRadius:14,padding:14,color:'#fff',minHeight:48},button:{backgroundColor:'#881337',padding:14,borderRadius:14,minHeight:44},legalDocument:{gap:10,padding:16,borderWidth:1,borderColor:'#52525b',borderRadius:14},disabled:{opacity:0.4}});
