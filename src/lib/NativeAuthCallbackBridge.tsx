import React,{useEffect,useMemo,useState} from 'react';
import {Linking,Platform,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {supabase} from './supabase';
import {privateVideoEnabled} from './privateVideo';
import {parseEmailConfirmation,createEmailConfirmationHandler} from './identityEmailCallback';
import {createNativeAuthCallbackHandler} from './nativeAuthCallback';
import {
  createBetaInviteVerifier,isValidBetaPassword,parseBetaInviteLink,
  type BetaInviteLink
} from './nativeBetaInvite';

/**
 * The callback bridge never approves an origin or creates invitations.
 * Invite verification requires an explicit action from the recipient.
 * A real device + server review is necessary before enabling hosted staging.
 */
export default function NativeAuthCallbackBridge(){
  const [emailToken,setEmailToken]=useState<string|null>(null);
  const [emailBusy,setEmailBusy]=useState(false);
  const emailHandler=useMemo(()=>createEmailConfirmationHandler(async token=>supabase.auth.verifyOtp({token_hash:token,type:'signup'}),()=>privateVideoEnabled),[]);
  const [message,setMessage]=useState('');
  const [pendingInvite,setPendingInvite]=useState<BetaInviteLink|null>(null);
  const [inviteBusy,setInviteBusy]=useState(false);
  const [password,setPassword]=useState('');
  const [confirmPassword,setConfirmPassword]=useState('');
  const [needsPassword,setNeedsPassword]=useState(false);
  const allowed=()=>Platform.OS!=='web' && privateVideoEnabled;
  const pkceHandler=useMemo(()=>createNativeAuthCallbackHandler(
    async code=>supabase.auth.exchangeCodeForSession(code),
    allowed,
    outcome=>setMessage(
      outcome==='success'?'Beta-Anmeldung bestätigt.':
      outcome==='error'?'Beta-Anmeldung konnte nicht bestätigt werden. Bitte neuen Link anfordern.':
      'Beta-Anmeldung derzeit gesperrt.'
    )
  ),[]);
  const inviteVerifier=useMemo(()=>createBetaInviteVerifier(
    async tokenHash=>supabase.auth.verifyOtp({token_hash:tokenHash,type:'invite'}),
    allowed,
    outcome=>{
      setInviteBusy(false);
      if(outcome==='verified'){
        setPendingInvite(null);setNeedsPassword(true);
        setMessage('Einladung bestätigt. Bitte jetzt ein eigenes Passwort festlegen.');
      } else {
        setPendingInvite(null);
        setMessage(outcome==='failed'?'Einladung ungültig oder abgelaufen. Bitte neue Einladung anfordern.':'Beta-Einladung derzeit gesperrt.');
      }
    }
  ),[]);

  useEffect(()=>{
    if(Platform.OS==='web'){
      if(typeof window==='undefined'||!privateVideoEnabled)return;
      const token=parseEmailConfirmation(window.location.href,window.location.origin);
      if(token){window.history.replaceState(null,'','/');setEmailToken(token);}
      return;
    }
    let mounted=true;
    const dispatch=(url:string|null|undefined)=>{
      if(!mounted || !url)return;
      const confirmation=parseEmailConfirmation(url);
      if(confirmation){if(privateVideoEnabled)setEmailToken(confirmation);return;}
      const invite=parseBetaInviteLink(url);
      if(invite){
        if(!allowed()){setMessage('Beta-Einladung derzeit gesperrt.');return;}
        setPendingInvite(invite);
        setMessage('Beta-Einladung erkannt. Bestätige die Annahme nur, wenn du diese Einladung erwartet hast.');
        return;
      }
      void pkceHandler(url);
    };
    const subscription=Linking.addEventListener('url',event=>dispatch(event.url));
    void Linking.getInitialURL().then(dispatch).catch(()=>{});
    return ()=>{mounted=false;subscription.remove();};
  },[pkceHandler]);

  async function acceptInvite(){
    if(!pendingInvite||inviteBusy||!allowed())return;
    setInviteBusy(true);
    await inviteVerifier(pendingInvite);
  }
  async function finishPassword(){
    if(inviteBusy||!needsPassword||!allowed())return;
    if(!isValidBetaPassword(password)||password!==confirmPassword){
      setMessage('Passwort muss 12–128 Zeichen ohne Leerzeichen haben und übereinstimmen.');
      return;
    }
    setInviteBusy(true);
    try{
      const {error}=await supabase.auth.updateUser({password});
      if(error)throw error;
      setNeedsPassword(false);setMessage('Passwort gespeichert. Die Beta-Freigabe durch das Testteam steht noch aus.');
    }catch{
      setMessage('Passwort konnte nicht gespeichert werden. Bitte erneut versuchen.');
    }finally{
      setPassword('');setConfirmPassword('');setInviteBusy(false);
    }
  }
  async function confirmEmail(){
    if(!emailToken||emailBusy||!privateVideoEnabled||inviteBusy||needsPassword||pendingInvite)return;
    setEmailBusy(true);
    const result=await emailHandler(emailToken);
    setEmailToken(null);setEmailBusy(false);
    setMessage(result==='confirmed'?'E-Mail bestätigt. Bestehende Zugangsregeln gelten weiterhin.':'Bestätigung nicht möglich. Bitte neuen Link anfordern.');
  }
  if(!message&&!pendingInvite&&!needsPassword&&!emailToken)return null;
  return <View style={{padding:12,gap:8,backgroundColor:'#27272a'}}>
    <Text accessibilityLiveRegion="polite" style={{color:'#ffffff'}}>{message}</Text>
    {emailToken && <TouchableOpacity accessibilityRole="button" disabled={emailBusy||inviteBusy||needsPassword||!!pendingInvite} onPress={()=>void confirmEmail()} style={{minHeight:44,padding:12,backgroundColor:'#881337'}}><Text style={{color:'#ffffff'}}>E-Mail bestätigen (nur wenn du diesen Link erwartet hast)</Text></TouchableOpacity>}
    {emailToken && <TouchableOpacity accessibilityRole="button" disabled={emailBusy} onPress={()=>setEmailToken(null)} style={{minHeight:44,padding:12}}><Text style={{color:'#ffffff'}}>Bestätigung abbrechen</Text></TouchableOpacity>}
    {pendingInvite && <TouchableOpacity accessibilityRole="button" disabled={inviteBusy}
      onPress={()=>void acceptInvite()}
      style={{minHeight:44,justifyContent:'center',padding:10,backgroundColor:'#881337',borderRadius:8}}>
      <Text style={{color:'#ffffff',fontWeight:'700'}}>Beta-Einladung annehmen</Text>
    </TouchableOpacity>}
    {pendingInvite && <TouchableOpacity accessibilityRole="button" disabled={inviteBusy}
      onPress={()=>{setPendingInvite(null);setMessage('Einladung nicht angenommen.');}}
      style={{minHeight:44,justifyContent:'center',padding:10}}>
      <Text style={{color:'#ffffff'}}>Abbrechen</Text>
    </TouchableOpacity>}
    {needsPassword && <>
      <Text style={{color:'#ffffff'}}>Neues Beta-Passwort (mindestens 12 Zeichen)</Text>
      <TextInput accessibilityLabel="Neues Beta-Passwort" secureTextEntry
        value={password} onChangeText={setPassword} editable={!inviteBusy}
        autoCapitalize="none" maxLength={128} style={{minHeight:44,color:'#ffffff',borderColor:'#a1a1aa',borderWidth:1,padding:10,borderRadius:8}}/>
      <Text style={{color:'#ffffff'}}>Passwort wiederholen</Text>
      <TextInput accessibilityLabel="Beta-Passwort wiederholen" secureTextEntry
        value={confirmPassword} onChangeText={setConfirmPassword} editable={!inviteBusy}
        autoCapitalize="none" maxLength={128} style={{minHeight:44,color:'#ffffff',borderColor:'#a1a1aa',borderWidth:1,padding:10,borderRadius:8}}/>
      <TouchableOpacity accessibilityRole="button" disabled={inviteBusy}
        onPress={()=>void finishPassword()}
        style={{minHeight:44,justifyContent:'center',padding:10,backgroundColor:'#881337',borderRadius:8}}>
        <Text style={{color:'#ffffff',fontWeight:'700'}}>Passwort speichern</Text>
      </TouchableOpacity>
    </>}
  </View>;
}
