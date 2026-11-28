import React,{useEffect,useMemo,useState} from 'react';
import {Linking,Platform,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {supabase} from './supabase';
import {privateVideoEnabled} from './privateVideo';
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
    if(Platform.OS==='web')return;
    let mounted=true;
    const dispatch=(url:string|null|undefined)=>{
      if(!mounted || !url)return;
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
  if(!message&&!pendingInvite&&!needsPassword)return null;
  return <View style={{padding:12,gap:8,backgroundColor:'#27272a'}}>
    <Text accessibilityLiveRegion="polite" style={{color:'#ffffff'}}>{message}</Text>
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
