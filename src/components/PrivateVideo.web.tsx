import React,{useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {listMyPrivateVideos,signedPrivatePlayback,privateVideoEnabled,type PrivateVideoFile} from '../lib/privateVideo';
import {loadVideoCreatorName,saveVideoCreatorName} from '../lib/videoCreatorProfile';
import {updateVideoMetadata} from '../lib/videoPlatform';
export default function PrivateVideo({onUploaded}:{onUploaded?:()=>void}={}){
 const [file,setFile]=useState<File|null>(null);
 const [url,setUrl]=useState('');
 const [status,setStatus]=useState('');
 const [busy,setBusy]=useState(false);
 const [name,setName]=useState('');
 const [uploadTitle,setUploadTitle]=useState('');
 const [uploadDescription,setUploadDescription]=useState('');
 const [uploadKind,setUploadKind]=useState<'video'|'short'>('video');
 const [files,setFiles]=useState<PrivateVideoFile[]>([]);
 const [privateUrl,setPrivateUrl]=useState('');
 const enabled=privateVideoEnabled;
 useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{setFiles([]);setPrivateUrl('');setName('');});return()=>subscription.unsubscribe();},[]);
 async function refresh(){try{const [files,profile]=await Promise.all([listMyPrivateVideos(),loadVideoCreatorName()]);setFiles(files);setName(profile);setStatus('Private Videos und Creator-Profil geladen.');}catch{setFiles([]);setStatus('Private Videos konnten nicht geladen werden.');}}
 async function play(path:string){try{setPrivateUrl(await signedPrivatePlayback(path));setStatus('Privater Link ist maximal fünf Minuten gültig.');}catch{setPrivateUrl('');setStatus('Wiedergabe nicht möglich.');}}
 useEffect(()=>{if(!file){setUrl('');return;}const u=URL.createObjectURL(file);setUrl(u);return()=>URL.revokeObjectURL(u);},[file]);
 async function save(upload:boolean){
 if(!enabled||busy)return;
 setBusy(true);
 try{
 const {data,error}=await supabase.auth.getUser();
 if(error||!data.user)throw Error('Anmeldung erforderlich');
 if(upload){
 if(!file||file.size>20971520||!['video/mp4','video/webm'].includes(file.type))throw Error('Ungültige Datei');
 if(!uploadTitle.trim()||uploadTitle.trim().length>120)throw Error('Titel erforderlich');
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const mp4=bytes.length>=8&&String.fromCharCode(...bytes.slice(4,8))==='ftyp';
 const webm=bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163;
 if(!(file.type==='video/mp4'?mp4:webm))throw Error('Dateisignatur ungültig');
 const result=await supabase.storage.from('aspekt-video-private').upload(data.user.id+'/'+crypto.randomUUID()+ (mp4?'.mp4':'.webm'),file,{contentType:file.type,upsert:false});
 if(result.error)throw result.error;
 const registered=await supabase.rpc('video_register_upload',{p_path:result.data.path});
 if(registered.error)throw registered.error;
 await updateVideoMetadata(registered.data as string,uploadTitle.trim(),uploadDescription,uploadKind);
 setUploadTitle('');setUploadDescription('');
 }else{
 await saveVideoCreatorName(name);
 }
 if(upload){await refresh();onUploaded?.();}
 setStatus(upload?'Quarantäne angelegt – Medienprüfung steht aus. Keine Veröffentlichung.':'Creator-Name gespeichert.');
 }catch{setStatus('Aktion fehlgeschlagen. Testserver, Anmeldung und Datei prüfen.');}finally{setBusy(false);}
 }
 const card:React.CSSProperties={background:'#202024',border:'1px solid #44444d',borderRadius:14,padding:16,display:'flex',flexDirection:'column',gap:12,minWidth:0};
 const inputStyle:React.CSSProperties={boxSizing:'border-box',display:'block',width:'100%',maxWidth:'100%',minWidth:0,minHeight:46,color:'#fff',background:'#111114',border:'1px solid #71717a',borderRadius:9,padding:12,fontSize:16,marginTop:6};
 const labelStyle:React.CSSProperties={display:'block',fontSize:14,color:'#f4f4f5',fontWeight:600};
 const buttonStyle:React.CSSProperties={minHeight:46,width:'100%',border:0,borderRadius:9,padding:'12px 14px',fontSize:14,fontWeight:700,color:'#fff',background:'#9f1239',cursor:'pointer'};
 const unavailable:React.CSSProperties={...buttonStyle,background:'#4a2632',color:'#ded2d7',cursor:'not-allowed',opacity:0.72};
 const validFile=Boolean(file&&file.size<=20971520&&['video/mp4','video/webm'].includes(file.type));
 return <div style={{color:'#fff',padding:'12px 0',display:'flex',flexDirection:'column',gap:14,minWidth:0,maxWidth:'100%',boxSizing:'border-box'}}>
  <section style={card} aria-label="Video auswählen und Vorschau">
   <h3 style={{margin:0,color:'#fda4af',fontSize:17}}>1. Video auswählen</h3>
   <p style={{margin:0,fontSize:14,lineHeight:1.5}}>MP4 oder WebM, maximal 20 MiB. Die Vorschau bleibt auf deinem Gerät.</p>
   <label style={labelStyle} htmlFor="aspekt-video-file">Lokale Videodatei
    <input id="aspekt-video-file" type="file" accept="video/mp4,video/webm"
     disabled={busy} style={{...inputStyle,padding:'11px 8px'}}
     onChange={e=>{const f=e.target.files?.[0];setFile(f&&f.size<=20971520&&['video/mp4','video/webm'].includes(f.type)?f:null);
      setStatus(f&&f.size>20971520?'Datei zu groß (maximal 20 MiB).':f&&!['video/mp4','video/webm'].includes(f.type)?'Nur MP4 und WebM sind erlaubt.':'');}}/>
   </label>
   {file&&<p style={{margin:0,color:'#d4d4d8',fontSize:13,overflowWrap:'anywhere'}}>{file.name} · {(file.size/1048576).toFixed(1)} MiB</p>}
   {url&&<video key={url} src={url} controls playsInline preload="metadata" aria-label="Lokale Videovorschau" style={{width:'100%',maxHeight:360,borderRadius:10,background:'#000'}}/>}
   {privateUrl&&<video key={privateUrl} src={privateUrl} controls playsInline preload="metadata" aria-label="Private Videowiedergabe" style={{width:'100%',maxHeight:360,borderRadius:10,background:'#000'}}/>}
  </section>
  <section style={card} aria-label="Videoentwurf vorbereiten">
   <h3 style={{margin:0,color:'#fda4af',fontSize:17}}>2. Videoentwurf vorbereiten</h3>
   <label style={labelStyle} htmlFor="aspekt-video-title">Videotitel (Pflichtfeld)
    <input id="aspekt-video-title" style={inputStyle} value={uploadTitle} maxLength={120} disabled={busy} onChange={e=>setUploadTitle(e.target.value)} placeholder="Titel des Videos"/>
   </label>
   <label style={labelStyle} htmlFor="aspekt-video-description">Beschreibung
    <textarea id="aspekt-video-description" style={{...inputStyle,minHeight:96,resize:'vertical'}} value={uploadDescription} maxLength={2000} disabled={busy} onChange={e=>setUploadDescription(e.target.value)} placeholder="Worum geht es in diesem Video?"/>
   </label>
   <label style={labelStyle} htmlFor="aspekt-video-kind">Videoformat
    <select id="aspekt-video-kind" style={inputStyle} value={uploadKind} disabled={busy} onChange={e=>setUploadKind(e.target.value as 'video'|'short')}><option value="video">Video</option><option value="short">Short</option></select>
   </label>
   <p style={{margin:0,fontSize:13,lineHeight:1.5,color:'#d4d4d8'}}>Ein Upload bleibt privat und benötigt eine unabhängige Freigabe. Ohne lokale Testumgebung ist der Upload deaktiviert.</p>
   <button type="button" style={!enabled||!validFile||!uploadTitle.trim()||busy?unavailable:buttonStyle} disabled={!enabled||!validFile||!uploadTitle.trim()||busy} onClick={()=>void save(true)}>Video privat hochladen und Entwurf speichern</button>
  </section>
  <section style={card} aria-label="Creator Profil und private Videos">
   <h3 style={{margin:0,color:'#fda4af',fontSize:17}}>3. Creator-Profil & Bibliothek</h3>
   <label style={labelStyle} htmlFor="aspekt-creator-name">Creator-Name
    <input id="aspekt-creator-name" style={inputStyle} value={name} maxLength={80} onChange={e=>setName(e.target.value)} disabled={!enabled||busy} placeholder="Mein Kanal"/>
   </label>
   <button type="button" style={!enabled||busy||!name.trim()?unavailable:buttonStyle} disabled={!enabled||busy||!name.trim()} onClick={()=>void save(false)}>Creator-Name speichern</button>
   <button type="button" style={!enabled||busy?unavailable:buttonStyle} disabled={!enabled||busy} onClick={()=>void refresh()}>Meine privaten Videos laden</button>
   {files.map(item=><button type="button" key={item.path} style={buttonStyle} disabled={busy} onClick={()=>void play(item.path)}>▶ {item.name}</button>)}
  </section>
  <p role="status" aria-live="polite" style={{margin:0,padding:'12px 14px',border:'1px solid #52525b',borderRadius:10,color:'#e4e4e7',fontSize:14,lineHeight:1.5,overflowWrap:'anywhere'}}>{status||(!enabled?'Sicherer Vorschaumodus: Keine lokale Video-Testumgebung verbunden. Nur die lokale Dateivorschau ist verfügbar.':'Bereit für einen privaten Test-Upload.')}</p>
 </div>;
}
