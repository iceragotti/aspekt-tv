import React,{useEffect,useMemo,useState} from 'react';
import {Linking,Platform,Text,View} from 'react-native';
import {supabase} from './supabase';
import {privateVideoEnabled} from './privateVideo';
import {createNativeAuthCallbackHandler} from './nativeAuthCallback';

/**
 * Handles only an explicitly approved native staging PKCE code callback.
 * Never registers redirect URLs or initiates beta invitations on its own.
 */
export default function NativeAuthCallbackBridge(){
  const [message,setMessage]=useState('');
  const handler=useMemo(()=>createNativeAuthCallbackHandler(
    async code=>supabase.auth.exchangeCodeForSession(code),
    ()=>Platform.OS!=='web' && privateVideoEnabled,
    outcome=>setMessage(
      outcome==='success'?'Beta-Anmeldung bestätigt.':
      outcome==='error'?'Beta-Anmeldung konnte nicht bestätigt werden. Bitte neuen Link anfordern.':
      'Beta-Anmeldung derzeit gesperrt.'
    )
  ),[]);

  useEffect(()=>{
    if(Platform.OS==='web')return;
    let mounted=true;
    const dispatch=(url:string|null|undefined)=>{if(mounted&&url)void handler(url);};
    const subscription=Linking.addEventListener('url',event=>dispatch(event.url));
    void Linking.getInitialURL().then(dispatch).catch(()=>{});
    return ()=>{mounted=false;subscription.remove();};
  },[handler]);
  if(!message)return null;
  return <View accessibilityLiveRegion="polite" style={{padding:8,backgroundColor:'#27272a'}}>
    <Text style={{color:'#ffffff'}}>{message}</Text>
  </View>;
}
