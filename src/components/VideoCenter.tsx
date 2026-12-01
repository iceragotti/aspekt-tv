import React,{useEffect,useState} from 'react';
import {View,Text,TextInput,TouchableOpacity,StyleSheet,ScrollView,useWindowDimensions} from 'react-native';
import PrivateVideo from './PrivateVideo';
import ShortsExperience from './shorts/ShortsExperience';
import PublicVideo from './PublicVideo';
import VideoThumbnail from './VideoThumbnail';
import {supabase} from '../lib/supabase';
import {privateVideoEnabled} from '../lib/privateVideo';
import {
 myVideoLibrary,publicVideoCatalog,myVideoChannel,saveVideoChannel,
 updateVideoMetadata,unpublishOwnVideo,searchReleasedVideos,type VideoEntry,type PublicVideoEntry
} from '../lib/videoPlatform';

type Section='FLOW'|'Discover'|'Shorts'|'Channels'|'Library'|'Studio';
const sections:Section[]=['FLOW','Discover','Shorts','Channels','Library','Studio'];
// New self-registration is allowed only with disposable local Supabase; hosted beta is invite-only.
const localBetaSignupAllowed = /^http:\/\/(localhost|127\.0\.0\.1):54321\/?$/.test(process.env.EXPO_PUBLIC_SUPABASE_URL??'');
export default function VideoCenter({onFreedom}:{onFreedom:()=>void}){
 const {width:screenWidth}=useWindowDimensions();
 const compact=screenWidth<600;
 const [section,setSection]=useState<Section>('FLOW');
 const [flowMode,setFlowMode]=useState<'Für dich'|'Gefolgt'|'Entdecken'|'360°'>('360°');
 const [flowTopic,setFlowTopic]=useState<'Alle'|'Energie'|'Mobilität'>('Alle');
 const [flowExplain,setFlowExplain]=useState(false);
 const [flowFollow,setFlowFollow]=useState(false);
 const [flowHidden,setFlowHidden]=useState<('Energie'|'Mobilität')[]>([]);
 const [flowOrder,setFlowOrder]=useState<'Themenfolge'|'Neueste zuerst'>('Themenfolge');
 const [flowControl,setFlowControl]=useState(false);
 const [flowPerspective,setFlowPerspective]=useState<Partial<Record<'Energie'|'Mobilität','Wirtschaft'|'Umwelt'|'Gesellschaft'|'Wissenschaft'>>>({});
 const [flowContext,setFlowContext]=useState<Partial<Record<'Energie'|'Mobilität',boolean>>>({});
 const [flowPaused,setFlowPaused]=useState(false);
 const flowEntries=[{topic:'Energie' as const,date:'2026-01-01'},{topic:'Mobilität' as const,date:'2026-01-02'}];
 const flowVisible=flowEntries.filter(e=>(flowTopic==='Alle'||flowTopic===e.topic)&&!flowHidden.includes(e.topic)).sort((a,b)=>flowOrder==='Neueste zuerst'?b.date.localeCompare(a.date):0);
 const resetFlow=()=>{setFlowMode('360°');setFlowTopic('Alle');setFlowHidden([]);setFlowOrder('Themenfolge');setFlowFollow(false);setFlowExplain(false);setFlowPerspective({});setFlowContext({});setFlowPaused(false);};
 const [published,setPublished]=useState<PublicVideoEntry[]>([]);
 const [library,setLibrary]=useState<VideoEntry[]>([]);
 const [handle,setHandle]=useState('');
 const [displayName,setDisplayName]=useState('');
 const [bio,setBio]=useState('');
 const [selected,setSelected]=useState<string|null>(null);
 const [editing,setEditing]=useState<string|null>(null);
 const [title,setTitle]=useState('');
 const [description,setDescription]=useState('');
 const [kind,setKind]=useState<'video'|'short'>('video');
 const [notice,setNotice]=useState('Zum Laden der Video-Plattform ist eine lokale Testumgebung erforderlich.');
 const [busy,setBusy]=useState(false);
 const [authEmail,setAuthEmail]=useState('');
 const [authPassword,setAuthPassword]=useState('');
 const [signedIn,setSignedIn]=useState(false);
 const [search,setSearch]=useState('');
 const [channelView,setChannelView]=useState<string|null>(null);

 useEffect(()=>{
   void supabase.auth.getUser().then(({data})=>setSignedIn(Boolean(data.user))).catch(()=>setSignedIn(false));
   const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
     setSignedIn(Boolean(session?.user));
     setAuthPassword('');
     setPublished([]);setLibrary([]);setSelected(null);setEditing(null);setChannelView(null);
   });
   return ()=>subscription.unsubscribe();
 },[]);

 async function betaAuth(action:'login'|'register'|'logout'){
   if(!privateVideoEnabled||busy)return;
   if(action==='register'&&!localBetaSignupAllowed){setNotice('Neue Konten nur über geprüfte Beta-Einladungen.');return;}
   setBusy(true);
   try{
     if(action==='logout'){
       const {error}=await supabase.auth.signOut();
       if(error)throw error;
       setSignedIn(false);setLibrary([]);setPublished([]);setNotice('Beta-Testkonto abgemeldet.');
       return;
     }
     if(!/^\S+@\S+\.\S+$/.test(authEmail)||authPassword.length<12)
       throw Error('Invalid beta credentials');
     const {error}=action==='register'
       ?await supabase.auth.signUp({email:authEmail.trim(),password:authPassword})
       :await supabase.auth.signInWithPassword({email:authEmail.trim(),password:authPassword});
     if(error)throw error;
     setAuthPassword('');
     setNotice(action==='register'
       ?'Registrierung über die lokale Testumgebung gesendet. Falls erforderlich, E-Mail bestätigen.'
       :'Anmeldung erfolgreich. Creator-Kanal anlegen und Videos hochladen.');
   }catch{setNotice('Anmeldung/Registrierung fehlgeschlagen. Testkonto und Passwort prüfen.');}
   finally{setBusy(false);}
 }
 async function load(){
   if(!privateVideoEnabled||busy)return;
   setBusy(true);
   try{
     const catalog=await publicVideoCatalog();
     setPublished(catalog);
     const {data:{user}}=await supabase.auth.getUser();
     if(user){
       const [items,channel]=await Promise.all([myVideoLibrary(),myVideoChannel()]);
       setLibrary(items);
       setHandle(channel?.handle??'');setDisplayName(channel?.display_name??'');
       setBio(channel?.description??'');
     }else{
       setLibrary([]);setHandle('');setDisplayName('');setBio('');
     }
     setNotice('Echte Videodaten geladen – auch ohne Creator-Anmeldung verfügbar.');
   }catch{
     setPublished([]);setLibrary([]);setNotice('Daten konnten nicht geladen werden. Anmeldung und lokale Supabase-Migrationen prüfen.');
   }finally{setBusy(false);}
 }
 async function searchVideos(){
   if(!privateVideoEnabled||busy)return;
   setBusy(true);
   try{
     setPublished(await searchReleasedVideos(search,channelView??undefined,
       section==='Shorts'?'short':undefined));
     setNotice('Suche abgeschlossen: nur freigegebene Videos werden angezeigt.');
   }catch{setPublished([]);setNotice('Die Videosuche ist momentan nicht erreichbar.');}
   finally{setBusy(false);}
 }
 async function openChannel(handle:string){
   if(busy)return;
   setBusy(true);
   try{
     setSection('Channels');setChannelView(handle);setSelected(null);
     setPublished(await searchReleasedVideos('',handle));
     setNotice('Kanalansicht: @'+handle);
   }catch{setNotice('Kanal konnte nicht geladen werden.');}
   finally{setBusy(false);}
 }
 async function saveChannel(){
   if(busy)return;
   setBusy(true);
   try{await saveVideoChannel(handle,displayName,bio);setNotice('Creator-Kanal gespeichert.');}
   catch{setNotice('Kanal konnte nicht gespeichert werden. Handle muss einzigartig und gültig sein.');}
   finally{setBusy(false);}
 }
 async function unpublish(id:string){
   if(busy)return;
   setBusy(true);
   try{
     await unpublishOwnVideo(id);
     const [mine,feed]=await Promise.all([myVideoLibrary(),publicVideoCatalog()]);
     setLibrary(mine);setPublished(feed);setSelected(null);
     setNotice('Veröffentlichung zurückgezogen. Neue Wiedergabelinks werden nicht mehr ausgegeben.');
   }catch{setNotice('Video konnte nicht zurückgezogen werden. Berechtigungen prüfen.');}
   finally{setBusy(false);}
 }
 async function saveDetails(){
   if(!editing||busy)return;
   setBusy(true);
   try{
     await updateVideoMetadata(editing,title,description,kind);
     setEditing(null);setLibrary(await myVideoLibrary());
     setNotice('Videodetails dauerhaft gespeichert.');
   }catch{setNotice('Videodetails nicht speicherbar – ggf. bereits veröffentlicht.');}
   finally{setBusy(false);}
 }
 const button=(label:string,action:()=>void,key=label,disabled=false)=>
   <TouchableOpacity key={key} accessibilityRole="button" disabled={disabled}
     style={[s.button,disabled&&s.disabled]} onPress={action}>
     <Text style={s.text}>{label}</Text>
   </TouchableOpacity>;
 const fields=(label:string,value:string,change:(x:string)=>void,max:number,multiline=false)=>
   <View style={s.field} key={label}><Text style={s.text}>{label}</Text>
     <TextInput accessibilityLabel={label} style={[s.input,multiline&&s.multiline]}
       value={value} onChangeText={change} maxLength={max}
       editable={!busy&&privateVideoEnabled} multiline={multiline}
       placeholderTextColor="#a1a1aa"/>
   </View>;
 const cards=section==='Shorts'?published.filter(v=>v.kind==='short'):published;
 return <ScrollView contentContainerStyle={s.panel}>
   <Text style={s.heading}>ASPEKT VIDEO PLATFORM PRO</Text>
   <Text style={s.text}>Echte Creator-Kanäle, Videoverwaltung und Veröffentlichungsstatus. FLOW enthält eine getrennte, gekennzeichnete Konzeptvorschau.</Text>
   <ScrollView horizontal showsHorizontalScrollIndicator={false}
     accessibilityLabel="Video-Bereiche" style={s.sectionScroll}
     contentContainerStyle={s.sectionRow}>
     {sections.map(x=><TouchableOpacity key={x} accessibilityRole="tab"
       accessibilityState={{selected:section===x}}
       style={[s.sectionButton,section===x&&s.sectionButtonActive,compact&&s.sectionButtonCompact]}
       onPress={()=>{setSection(x);setSelected(null);setEditing(null);setChannelView(null);}}>
       <Text style={[s.sectionText,section===x&&s.sectionTextActive]}>{x}</Text>
     </TouchableOpacity>)}
   </ScrollView>
   {button('FREEDOM / TRUST & JUSTICE',onFreedom)}
   {!privateVideoEnabled&&<View style={s.offlineNotice}>
     <Text style={s.offlineTitle}>Sicherer Vorschaumodus</Text>
     <Text style={s.text}>Keine lokale Video-Testumgebung verbunden. Anmeldung, echte Videos, Suche und Uploads bleiben deaktiviert.</Text>
   </View>}
   {section==='FLOW'&&<View style={s.flowPanel}>
     <Text style={s.flowTitle}>ASPEKT FLOW · 360°</Text>
     <Text style={s.text}>DEMO – fiktive Themenkarten, keine echten Nachrichten oder Videos. Einstellungen gelten nur für diese Sitzung.</Text>
     <Text style={s.offlineTitle}>Dein Feed. Deine Entscheidung.</Text>
     <View style={s.row}>{(['Für dich','Gefolgt','Entdecken','360°'] as const).map(mode=><TouchableOpacity key={mode} accessibilityRole="tab" accessibilityState={{selected:flowMode===mode}} style={[s.sectionButton,flowMode===mode&&s.sectionButtonActive]} onPress={()=>{setFlowMode(mode);setFlowExplain(false);}}><Text style={s.text}>{mode}</Text></TouchableOpacity>)}</View>
     <Text style={s.text}>Themen selbst auswählen</Text>
     <View style={s.row}>{(['Alle','Energie','Mobilität'] as const).map(topic=><TouchableOpacity key={topic} accessibilityRole="button" accessibilityState={{selected:flowTopic===topic}} style={[s.sectionButton,flowTopic===topic&&s.sectionButtonActive]} onPress={()=>setFlowTopic(topic)}><Text style={s.text}>{topic}</Text></TouchableOpacity>)}</View>
     {button(flowControl?'CONTROL schließen':'ASPEKT CONTROL öffnen',()=>setFlowControl(v=>!v))}
     {flowControl&&<View style={s.emptyState}>
       <Text style={s.heading}>ASPEKT CONTROL</Text>
       <Text style={s.text}>Deine lokalen Demo-Einstellungen. Keine Speicherung nach Sitzungsende.</Text>
       <Text style={s.offlineTitle}>Reihenfolge</Text>
       <View style={s.row}>{(['Themenfolge','Neueste zuerst'] as const).map(order=><TouchableOpacity key={order} accessibilityRole="button" accessibilityState={{selected:flowOrder===order}} style={[s.sectionButton,flowOrder===order&&s.sectionButtonActive,{minHeight:44}]} onPress={()=>setFlowOrder(order)}><Text style={s.text}>{order}</Text></TouchableOpacity>)}</View>
       <Text style={s.offlineTitle}>Themen ausblenden</Text>
       {(['Energie','Mobilität'] as const).map(topic=><TouchableOpacity key={topic} accessibilityRole="switch" accessibilityState={{checked:flowHidden.includes(topic)}} style={[s.sectionButton,flowHidden.includes(topic)&&s.sectionButtonActive,{minHeight:44}]} onPress={()=>setFlowHidden(prev=>prev.includes(topic)?prev.filter(t=>t!==topic):[...prev,topic])}><Text style={s.text}>{topic}: {flowHidden.includes(topic)?'Ausgeblendet':'Sichtbar'}</Text></TouchableOpacity>)}
       {button('Feed-Einstellungen zurücksetzen',resetFlow)}
     </View>}
     {button(flowFollow?'Demo-Creator entfolgen':'Demo-Creator folgen',()=>setFlowFollow(v=>!v))}
     <View style={s.emptyState}><Text style={s.offlineTitle}>ASPEKT BALANCE</Text><Text style={s.text}>Du entscheidest, wann du weiterlesen möchtest. Keine Zeitmessung.</Text>{button(flowPaused?'Feed fortsetzen':'Freiwillige Feed-Pause',()=>setFlowPaused(v=>!v))}</View>
     {flowPaused?<Text accessibilityLiveRegion="polite" style={s.text}>Dein Feed pausiert. Deine Auswahl bleibt erhalten.</Text>:flowMode==='Gefolgt'&&!flowFollow?<Text style={s.text}>Du folgst noch keinem Demo-Creator.</Text>:flowVisible.length===0?<Text style={s.text}>Keine Demo-Beiträge für diese Auswahl. Ändere deine Filter in CONTROL.</Text>:flowVisible.map(({topic,date})=><View key={topic} style={s.flowCard}>
       <Text style={s.flowEyebrow}>360° DEMO · {topic.toUpperCase()}</Text>
       <Text style={s.heading}>{topic==='Energie'?'Energieversorgung der Zukunft':'Mobilität der Zukunft'}</Text>
       <Text style={s.text}>Fiktiver Beispielbeitrag · Demo-Creator · Demo-Datum: {date}</Text>
       {flowMode==='360°'?<>
         <View style={s.row}>{(['Wirtschaft','Umwelt','Gesellschaft','Wissenschaft'] as const).map(p=><TouchableOpacity key={p} accessibilityRole="button" accessibilityState={{selected:(flowPerspective[topic]||'Wirtschaft')===p}} style={[s.sectionButton,s.sectionButtonCompact,{minHeight:44},(flowPerspective[topic]||'Wirtschaft')===p&&s.sectionButtonActive]} onPress={()=>setFlowPerspective(old=>({...old,[topic]:p}))}><Text style={s.text}>{p}</Text></TouchableOpacity>)}</View>
         <View style={s.flowPerspective}><Text style={s.offlineTitle}>{flowPerspective[topic]||'Wirtschaft'}</Text><Text style={s.text}>{flowPerspective[topic]==='Umwelt'?'Welche Auswirkungen auf Umwelt und Klima wären zu prüfen?':flowPerspective[topic]==='Gesellschaft'?'Wie könnten Zugang und Verteilung untersucht werden?' :flowPerspective[topic]==='Wissenschaft'?(topic==='Energie'?'Welche Messdaten und Studien wären nötig, um Energieoptionen zu vergleichen?':'Welche Studien und Messdaten wären nötig, um Mobilitätsoptionen zu vergleichen?'):'Welche Kosten und Investitionen wären zu untersuchen?'}</Text></View>
         <Text style={s.text}>Quellenstatus: keine geprüften Quellen hinterlegt. Offene Fragen, keine Tatsachenbehauptungen.</Text>
       </>:<Text style={s.text}>{flowMode==='Gefolgt'?'Beispiel aus deinem abonnierten Demo-Kanal.':flowMode==='Entdecken'?'Beispiel aus dem gewählten Themenbereich.':'Auswahl anhand deiner Themenfilter, ohne Profiling.'}</Text>}
       <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:!!flowContext[topic]}} style={[s.sectionButton,{minHeight:44}]} onPress={()=>setFlowContext(old=>({...old,[topic]:!old[topic]}))}><Text style={s.text}>{flowContext[topic]?'CONTEXT schließen':'ASPEKT CONTEXT öffnen'}</Text></TouchableOpacity>
       {flowContext[topic]&&<View style={s.flowPerspective}>
         <Text style={s.offlineTitle}>ASPEKT CONTEXT</Text>
         <Text style={s.text}>Quellenstatus: Keine geprüften Quellen hinterlegt. Dieser fiktive Beitrag enthält keine belegten Tatsachenbehauptungen.</Text>
         <Text style={s.offlineTitle}>Offene Fragen</Text>
         <Text style={s.text}>{topic==='Energie'?'Welche Daten zu Kosten, Versorgung und Umweltwirkungen wären vergleichbar?':'Welche Daten zu Zugang, Sicherheit und Umweltwirkungen wären vergleichbar?'}</Text>
         <Text style={s.text}>Korrekturstatus: Kein realer Nachrichtenbeitrag; keine redaktionelle Prüfung erfolgt.</Text>
       </View>}
     </View>)}
     {!flowPaused&&flowVisible.length>0&&(flowMode!=='Gefolgt'||flowFollow)&&<View style={s.emptyState}><Text style={s.offlineTitle}>Ende deiner Demo-Auswahl</Text><Text style={s.text}>Du hast das Ende dieser Auswahl erreicht. Du kannst eine Pause machen oder deine Themen ändern.</Text></View>}
     {button(flowExplain?'Auswahlgrund schließen':'Warum sehe ich diese Beiträge?',()=>setFlowExplain(v=>!v))}
     {flowExplain&&<Text style={s.text}>Ansicht: {flowMode}. Themenfilter: {flowTopic}. Reihenfolge: {flowOrder}. Ausgeblendet: {flowHidden.join(', ')||'Keine'}. {flowMode==='Gefolgt'?'Demo-Abo entscheidet über Sichtbarkeit.':'Feste lokale Beispieldaten, keine personalisierte Rangfolge.'} Keine Nutzungsverfolgung.</Text>}
   </View>}
   {section!=='FLOW'&&<>
   <View style={s.card}>
     <Text style={s.heading}>Beta-Testkonto</Text>
     <Text style={s.text}>{signedIn?'Creator angemeldet':'Für Uploads und die eigene Bibliothek ist eine Anmeldung erforderlich.'}</Text>
     {!signedIn&&<>
       {fields('Beta-E-Mail',authEmail,setAuthEmail,200)}
       <Text style={s.text}>Passwort (mindestens 12 Zeichen)</Text>
       <TextInput accessibilityLabel="Beta-Passwort" value={authPassword}
         onChangeText={setAuthPassword} secureTextEntry autoCapitalize="none"
         maxLength={128} editable={!busy&&privateVideoEnabled} style={s.input}/>
       {localBetaSignupAllowed ? button('Testkonto erstellen',()=>void betaAuth('register'),'signup',busy||!privateVideoEnabled) : <Text style={s.text}>Geschlossene Beta: Neue Konten nur über freigegebene Einladungen.</Text>}
       {button('Anmelden',()=>void betaAuth('login'),'login',busy||!privateVideoEnabled)}
     </>}
     {signedIn&&button('Testkonto abmelden',()=>void betaAuth('logout'),'logout',busy)}
   </View>
   {button('Video-Plattform aktualisieren',()=>void load(),'refresh',!privateVideoEnabled||busy)}
   <Text style={s.text} accessibilityLiveRegion="polite">{notice}</Text>
   <Text style={s.heading}>{section}</Text>
   </>}
   {(section==='Discover'||section==='Shorts')&&<>
     <Text style={s.text}>{section==='Shorts'?'Kurzvideos im 9:16-Format – nur freigegebene Inhalte.':'Freigegebene Videos und Creator-Kanäle entdecken.'}</Text>
     {fields('Videos und Kanäle suchen',search,setSearch,80)}
     {button('Suche starten',()=>void searchVideos(),'search',busy||!privateVideoEnabled)}
     {cards.length===0&&<View style={s.emptyState}>
       <Text style={s.heading}>Noch keine {section==='Shorts'?'Shorts':'Videos'} sichtbar</Text>
       <Text style={s.text}>{privateVideoEnabled?'Derzeit sind keine freigegebenen Inhalte geladen.':'Für echte Videoinhalte ist eine getrennte, lokale Testumgebung notwendig.'}</Text>
     </View>}
     {section==='Shorts'?<ShortsExperience entries={cards} onChannel={handle=>void openChannel(handle)}/>:cards.map(v=><View key={v.id} style={s.card}>
       <VideoThumbnail id={v.id} available={v.has_thumbnail}/>
       <Text style={s.heading}>{v.title}</Text>
       <Text style={s.text}>@{v.channel_handle} · {v.channel_name} · {v.kind==='short'?'Short':'Video'}</Text>
       {Boolean(v.description)&&<Text style={s.text}>{v.description}</Text>}
       {button('Kanal @'+v.channel_handle+' ansehen',()=>void openChannel(v.channel_handle),'channel-'+v.id,busy)}
       {button(selected===v.id?'Player schließen':'▶ Freigegebenes Video abspielen',
        ()=>setSelected(old=>old===v.id?null:v.id),'play-'+v.id)}
       {selected===v.id&&<PublicVideo id={v.id}/>}
     </View>)}
   </>}
   {section==='Channels'&&<>
     {channelView&&<>
       <Text style={s.heading}>Kanal @{channelView}</Text>
       {button('Alle Kanäle anzeigen',()=>{setChannelView(null);void load();},'all-channels')}
       {published.filter(v=>v.channel_handle===channelView).map(v=>
         <View key={v.id} style={s.card}>
           <VideoThumbnail id={v.id} available={v.has_thumbnail}/>
           <Text style={s.heading}>{v.title}</Text>
           <Text style={s.text}>{v.channel_name} · {v.description}</Text>
           {button(selected===v.id?'Player schließen':'▶ Video ansehen',
             ()=>setSelected(old=>old===v.id?null:v.id),'channel-play-'+v.id)}
           {selected===v.id&&<PublicVideo id={v.id}/>}
         </View>)}
     </>}
     <Text style={s.text}>Eigener Creator-Kanal – nur das angemeldete Testkonto darf Änderungen speichern.</Text>
     {fields('Kanal-Handle (3–30 Zeichen)',handle,x=>setHandle(x.toLowerCase()),30)}
     {fields('Kanalname',displayName,setDisplayName,80)}
     {fields('Kanalbeschreibung',bio,setBio,500,true)}
     {button('Kanal speichern',()=>void saveChannel(),'save-channel',busy||!privateVideoEnabled)}
     {published.length>0&&<>
       <Text style={s.heading}>Veröffentlichte Kanäle</Text>
       {Array.from(new Map(published.map(v=>[v.channel_handle,v])).values()).map(v=>
         <View key={v.channel_handle} style={s.card}>
           <Text style={s.text}>@{v.channel_handle} · {v.channel_name}</Text>
           <Text style={s.text}>{v.channel_description}</Text>
         </View>)}
     </>}
   </>}
   {section==='Library'&&<>
     <Text style={s.text}>Meine Videobibliothek – Status wird vom Server bestimmt, nicht durch lokale Klicks.</Text>
     {library.length===0&&<Text style={s.text}>Noch keine eigenen Uploads vorhanden.</Text>}
     {library.map(v=><View key={v.id} style={s.card}>
       <Text style={s.heading}>{v.title}</Text>
       <Text style={s.text}>{v.kind} · Prüfung: {v.status} · Veröffentlichung: {v.published?'Aktiv':'Nicht öffentlich'}</Text>
       {v.published&&button('Veröffentlichung zurückziehen',()=>void unpublish(v.id),'unpublish-'+v.id,busy)}
       {button('Videodetails bearbeiten',()=>{
         setEditing(v.id);setTitle(v.title==='Unbenannt'?'':v.title);
         setDescription(v.description);setKind(v.kind);
       },'edit-'+v.id,!privateVideoEnabled||v.published)}
       {editing===v.id&&<>
         {fields('Videotitel',title,setTitle,120)}
         {fields('Videobeschreibung',description,setDescription,2000,true)}
         {button('Format: '+kind,()=>setKind(x=>x==='video'?'short':'video'))}
         {button('Details speichern',()=>void saveDetails(),'save-'+v.id,busy||!title.trim())}
       </>}
     </View>)}
   </>}
   {section==='Studio'&&<>
     <Text style={s.heading}>Creator-Start: 1. Konto anmelden → 2. Kanal unter Channels erstellen → 3. Video hochladen → 4. In Library Titel und Status prüfen → 5. Unabhängige Freigabe abwarten</Text>
     <Text style={s.text}>Private Uploads und Creator-Profile. Zur Veröffentlichung sind Medienprüfung und unabhängige Moderation erforderlich.</Text>
     <PrivateVideo onUploaded={()=>void load()}/>
     <Text style={s.text}>Die Videodetails können nach dem Upload im Bereich Library bearbeitet werden.</Text>
   </>}
 </ScrollView>;
}
const s=StyleSheet.create({
 flowPanel:{padding:12,gap:12,backgroundColor:'#101014',borderWidth:1,borderColor:'#3f3f46',borderRadius:16},
 flowTitle:{color:'#fda4af',fontSize:24,fontWeight:'800'},
 flowCard:{padding:16,gap:12,backgroundColor:'#202024',borderWidth:1,borderColor:'#52525b',borderRadius:18},
 flowEyebrow:{color:'#fda4af',fontSize:12,fontWeight:'700',letterSpacing:1},
 flowPerspective:{padding:12,gap:8,backgroundColor:'#141418',borderRadius:12,borderLeftWidth:3,borderLeftColor:'#fda4af'},
 panel:{padding:12,gap:12,backgroundColor:'#18181b'},
 card:{padding:12,gap:8,borderWidth:1,borderColor:'#52525b',borderRadius:12},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8},
 sectionScroll:{flexGrow:0},
 sectionRow:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:4,paddingRight:12},
 sectionButton:{minHeight:44,justifyContent:'center',paddingVertical:10,paddingHorizontal:14,backgroundColor:'#27272a',borderWidth:1,borderColor:'#52525b',borderRadius:12},
 sectionButtonCompact:{paddingHorizontal:12},
 sectionButtonActive:{backgroundColor:'#881337',borderColor:'#fda4af'},
 sectionText:{color:'#e4e4e7',fontSize:13,fontWeight:'700'},
 sectionTextActive:{color:'#fff'},
 offlineNotice:{backgroundColor:'#27272a',borderWidth:1,borderColor:'#71717a',borderRadius:12,padding:12,gap:6},
 offlineTitle:{color:'#fda4af',fontSize:15,fontWeight:'800'},
 emptyState:{backgroundColor:'#27272a',padding:16,borderRadius:12,gap:8,borderWidth:1,borderColor:'#3f3f46'},
 heading:{color:'#fda4af',fontSize:18,fontWeight:'700'},
 text:{color:'#f4f4f5',fontSize:14},
 button:{minHeight:44,justifyContent:'center',padding:10,backgroundColor:'#881337',borderRadius:8},
 disabled:{opacity:0.45},
 field:{gap:5},
 input:{color:'#fff',borderColor:'#71717a',borderWidth:1,minHeight:44,padding:10,borderRadius:8},
 multiline:{minHeight:92,textAlignVertical:'top'},
});
