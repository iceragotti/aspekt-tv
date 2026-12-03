import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet,Platform,Image} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {File} from 'expo-file-system';
import {supabase} from '../lib/supabase';
import {privateVideoEnabled} from '../lib/privateVideo';
import PublicVideo from './PublicVideo';
import { DebateCard, type Debate } from './LiveDebate';

type Visibility='private'|'followers'|'beta';
type FeedMode='for_you'|'following';
const feedModes:{value:FeedMode;label:string}[]=[
 {value:'for_you',label:'Für dich'},
 {value:'following',label:'Gefolgt'},
];
const pageSize=30;
type VideoOption={id:string;title:string};
type PostDetails={
 id:string;badge:string|null;has_image:boolean;video_id:string|null;debate?:Debate;
 like_count:number;liked_by_me:boolean;comment_count:number;
 repost_count:number;reposted_by_me:boolean;saved:boolean;
};
type Post={video_id:string|null;has_image:boolean;id:string;body:string;visibility:Visibility;state:'draft'|'published';published_at:string|null};
type FeedPost={id:string;owner_id:string;username:string;display_name:string;body:string;published_at:string};
type NotificationRow={event_key:string;event_at:string;kind:string;post_id:string|null;actor_username:string;actor_display_name:string;is_read:boolean};
const notificationLabels:Record<string,string>={like:'Gefällt dein Beitrag',comment:'Hat deinen Beitrag kommentiert',reply:'Hat dir geantwortet',repost:'Hat deinen Beitrag weiterverbreitet',follow:'Folgt dir',follow_request:'Möchte dir folgen'};
type SavedRow={post_id:string;owner_id:string;username:string;display_name:string;body:string;published_at:string;saved_at:string};
type RepostRow={post_id:string;reposter_id:string;reposter_username:string;reposter_display_name:string;quote_body:string;reposted_at:string;original_username:string;original_display_name:string;original_body:string;original_published_at:string};
type CommentRow={id:string;parent_id:string|null;username:string|null;display_name:string|null;body:string;created_at:string;owned_by_me:boolean;edited_at:string|null;is_deleted:boolean};
const options:{value:Visibility;label:string}[]=[{value:'private',label:'Nur ich'},{value:'followers',label:'Bestätigte Follower'},{value:'beta',label:'Beta-Community'}];
export default function IdentityPostComposer({ownerId,notificationRequest=0,onUnreadChange,feedRevision=0,onOpenLive}:{ownerId:string;onOpenLive?:()=>void;notificationRequest?:number;onUnreadChange?:(count:number|null)=>void;feedRevision?:number}){
 const [notificationPost,setNotificationPost]=useState<FeedPost|null>(null);
 const [notificationPrefs,setNotificationPrefs]=useState<{reactions:boolean;discussions:boolean;community:boolean}|null>(null);
 const [prefsOpen,setPrefsOpen]=useState(false);
 const [notifications,setNotifications]=useState<NotificationRow[]>([]);
 const [notificationOpen,setNotificationOpen]=useState(false);
 const [notificationMore,setNotificationMore]=useState(false);
 const [unread,setUnread]=useState<number|null>(null);
 const [onlyUnread,setOnlyUnread]=useState(false);
 const [notificationCategory,setNotificationCategory]=useState('all');
 const visibleNotifications=notifications.filter(n=>(!onlyUnread||!n.is_read)&&(notificationCategory==='all'||(notificationCategory==='reaction'&&['like','repost'].includes(n.kind))||(notificationCategory==='discussion'&&['comment','reply'].includes(n.kind))||(notificationCategory==='community'&&['follow','follow_request'].includes(n.kind))));
 const [savedRows,setSavedRows]=useState<SavedRow[]>([]);
 const [savedOpen,setSavedOpen]=useState(false);
 const [savedMore,setSavedMore]=useState(false);
 const [showMine,setShowMine]=useState(false);
 const [composerOpen,setComposerOpen]=useState(false);
 const [discussion,setDiscussion]=useState<string|null>(null);
 const [comments,setComments]=useState<CommentRow[]>([]);
 const [commentText,setCommentText]=useState('');
 const [replyTo,setReplyTo]=useState<string|null>(null);
 const [editComment,setEditComment]=useState<string|null>(null);
 const [deleteComment,setDeleteComment]=useState<string|null>(null);
 const [commentMore,setCommentMore]=useState(false);
 const [repostFeed,setRepostFeed]=useState<RepostRow[]>([]);
 const [repostFeedOpen,setRepostFeedOpen]=useState(false);
 const [repostFeedMore,setRepostFeedMore]=useState(false);
 const [quotePost,setQuotePost]=useState<string|null>(null);
 const [quote,setQuote]=useState('');
 const [feedImage,setFeedImage]=useState<{id:string;uri:string}|null>(null);
 const [preview,setPreview]=useState<string|null>(null);
 const [imageSaved,setImageSaved]=useState(false);
 const [body,setBody]=useState('');
 const [visibility,setVisibility]=useState<Visibility>('private');
 const [editing,setEditing]=useState<string|null>(null);
 const [mine,setMine]=useState<Post[]>([]);
 const [feed,setFeed]=useState<FeedPost[]>([]);
 const [loadedRevision,setLoadedRevision]=useState(-1);
 const [mode,setMode]=useState<FeedMode>('for_you');
 const [details,setDetails]=useState<Record<string,PostDetails>>({});
 const [videoId,setVideoId]=useState<string|null>(null);
 const [videoOptions,setVideoOptions]=useState<VideoOption[]|null>(null);
 const [openVideo,setOpenVideo]=useState<{postId:string;videoId:string}|null>(null);
 const [mediaContext,setMediaContext]=useState('');
 const [more,setMore]=useState(false);
 const [busy,setBusy]=useState(false);
 const [ready,setReady]=useState(false);
 const [notice,setNotice]=useState('');
 const [deleting,setDeleting]=useState<string|null>(null);
 const active=useRef(false),lock=useRef(false);
 const attemptedRevision=useRef<number|null>(null);
 const feedIsCurrent=loadedRevision===feedRevision;
 async function authorize(){
  if(!active.current||!privateVideoEnabled)throw Error('disabled');
  const user=await supabase.auth.getUser();
  if(user.error||user.data.user?.id!==ownerId)throw Error('account');
  const gate=await supabase.rpc('beta_is_onboarded');
  if(gate.error||gate.data!==true||!active.current)throw Error('gate');
 }
 async function openNotificationPost(n:NotificationRow){
  if(lock.current||!ready)return;lock.current=true;setBusy(true);setNotificationPost(null);setNotice('');
  try{await authorize();const r=await supabase.rpc('identity_notification_post',{p_key:n.event_key,p_at:n.event_at});await authorize();if(r.error||!Array.isArray(r.data)||!r.data[0])throw Error('unavailable');await readDetails([r.data[0].id]);if(active.current)setNotificationPost(r.data[0]);}
  catch{if(active.current)setNotice('Dieser Beitrag ist derzeit nicht verfügbar.');}finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function notificationPreferences(key?:'reactions'|'discussions'|'community'){
  if(lock.current||!ready)return;lock.current=true;setBusy(true);
  try{await authorize();if(key&&notificationPrefs){const next={...notificationPrefs,[key]:!notificationPrefs[key]};const w=await supabase.rpc('identity_notification_preferences_set',{p_reactions:next.reactions,p_discussions:next.discussions,p_community:next.community});if(w.error)throw w.error;}
   const r=await supabase.rpc('identity_notification_preferences');await authorize();if(r.error||!Array.isArray(r.data)||!r.data[0])throw Error('preferences');setNotificationPrefs(r.data[0]);setPrefsOpen(true);setNotificationPost(null);setNotifications([]);setNotificationMore(false);setNotificationOpen(false);await readUnread();
  }catch{if(active.current){setNotificationPrefs(null);setPrefsOpen(false);setNotifications([]);setNotificationOpen(false);setUnread(null);setNotice('Benachrichtigungseinstellungen derzeit nicht verfügbar.');}}finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function readUnread(){
  try{const r=await supabase.rpc('identity_notification_unread');await authorize();if(active.current)setUnread(!r.error&&Number.isSafeInteger(r.data)&&r.data>=0?r.data:null);}catch{if(active.current)setUnread(null);}
 }
 async function notificationAction(action:'open'|'more'|'read'|'readAll',target?:NotificationRow){
  if(lock.current||!ready)return;
  lock.current=true;setBusy(true);setNotice('');setNotificationPost(null);
  try{await authorize();if(action==='readAll'){const result=await supabase.rpc('identity_notification_read_all');if(result.error)throw result.error;}if(action==='read'&&target){const result=await supabase.rpc('identity_notification_read',{p_key:target.event_key,p_at:target.event_at});if(result.error)throw result.error;}
   const last=action==='more'?notifications[notifications.length-1]:null;
   const r=await supabase.rpc('identity_notification_feed',{p_before:last?.event_at??null,p_before_key:last?.event_key??null,p_limit:30});if(r.error||!Array.isArray(r.data))throw Error('notifications');await authorize();
   if(active.current){const rows:NotificationRow[]=r.data;setNotifications(old=>last?[...old,...rows.filter(x=>!old.some(y=>y.event_key===x.event_key&&y.event_at===x.event_at))]:rows);setNotificationMore(rows.length===30);setNotificationOpen(true);}
   await readUnread();
  }catch{if(active.current){setNotifications([]);setNotificationOpen(false);setNotificationMore(false);setUnread(null);setNotice('Benachrichtigungen derzeit nicht verfügbar.');}}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function loadFeedImage(id:string){
  if(lock.current||!ready)return;
  lock.current=true;setBusy(true);setFeedImage(null);setNotice('');
  try{
   await authorize();
   const path=await supabase.rpc('identity_post_image_path',{p_post:id});
   if(path.error||typeof path.data!=='string')throw Error('unavailable');
   const parts=path.data.split('/');
   if(parts.length!==2||parts[0]!==id||!/^[-a-f0-9]{36}\.jpg$/.test(parts[1]))throw Error('path');
   const image=await supabase.storage.from('aspekt-post-images-clean').download(path.data);
   if(image.error||!image.data||image.data.size<4||image.data.size>5242880)throw Error('image');
   const uri=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();reader.onerror=()=>reject(Error('read'));reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(Error('read'));reader.readAsDataURL(image.data);
   });
   if(!uri.startsWith('data:image/jpeg;base64,'))throw Error('format');
   await authorize();
   const check=await supabase.rpc('identity_post_image_path',{p_post:id});
   if(check.error||check.data!==path.data)throw Error('access');
   if(active.current)setFeedImage({id,uri});
  }catch{if(active.current)setNotice('Kein freigegebenes Bild verfügbar.');}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function readDetails(ids:string[]){
  if(!ids.length)return;
  const [r,sessionDebates]=await Promise.all([
   supabase.rpc('identity_social_post_details',{p_posts:ids}),
   supabase.rpc('aspekt_live_debates',{p_posts:ids}),
  ]);
  if(r.error||!Array.isArray(r.data))throw Error('details');
  await authorize();
  const rows:PostDetails[]=r.data;
  const debates:Debate[]=!sessionDebates.error&&Array.isArray(sessionDebates.data)?sessionDebates.data:[];
  const byPost=new Map(debates.map(debate=>[debate.post_id,debate]));
  if(active.current)setDetails(old=>{
   const next={...old};
   for(const id of ids)delete next[id];
   for(const row of rows)next[row.id]={...row,debate:byPost.get(row.id)};
   return next;
  });
 }
 function invalidateDetails(id:string){
  setDetails(old=>{const next={...old};delete next[id];return next;});
  clearMedia();
 }
 async function loadVideoOptions(){
  if(lock.current||!ready)return;
  lock.current=true;setBusy(true);setNotice('');
  try{
   await authorize();
   const result=await supabase.rpc('identity_social_video_options');
   if(result.error||!Array.isArray(result.data))throw Error('videos');
   await authorize();
   setVideoOptions(result.data);
  }catch{if(active.current)setNotice('Videobibliothek derzeit nicht verfügbar.');}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function showVideo(postId:string){
  if(lock.current||!ready)return;
  lock.current=true;setBusy(true);setNotice('');setOpenVideo(null);
  try{
   await authorize();
   const r=await supabase.rpc('identity_social_post_details',{p_posts:[postId]});
   await authorize();
   const id=r.data?.[0]?.video_id;
   if(r.error||typeof id!=='string')throw Error('video');
   setOpenVideo({postId,videoId:id});
  }catch{if(active.current)setNotice('Dieses Video ist derzeit nicht verfügbar.');}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 function clearMedia(){setFeedImage(null);setOpenVideo(null);setMediaContext('');}
 async function loadSaved(append=false){
  if(lock.current||!ready)return;
  lock.current=true;setBusy(true);setNotice('');
  try{await authorize();const last=append?savedRows[savedRows.length-1]:null;const r=await supabase.rpc('identity_bookmark_feed',{p_before:last?.saved_at??null,p_before_post:last?.post_id??null,p_limit:30});if(r.error||!Array.isArray(r.data))throw Error('saved');await authorize();if(active.current){const rows:SavedRow[]=r.data;await readDetails(rows.map(p=>p.post_id));setSavedRows(old=>last?[...old,...rows.filter(x=>!old.some(y=>y.post_id===x.post_id))]:rows);setSavedMore(rows.length===30);setSavedOpen(true);}}
  catch{if(active.current){setSavedRows([]);setSavedOpen(false);setSavedMore(false);setNotice('Sammlung derzeit nicht verfügbar.');}}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function changeSaved(id:string,value:boolean){
  if(lock.current||!ready)return;
  lock.current=true;setBusy(true);setNotice('');let committed=false;
  try{
   await authorize();
   const r=await supabase.rpc('identity_bookmark_set',{p_post:id,p_saved:value});
   if(r.error)throw r.error;
   committed=true;
   await authorize();
   if(!value){
    if(mediaContext==='saved')clearMedia();
    setSavedRows(old=>old.filter(p=>p.post_id!==id));
   }
   await readDetails([id]);
   setNotice(value?'Privat gespeichert.':'Lesezeichen entfernt.');
  }catch{if(active.current){invalidateDetails(id);setNotice(committed?'Änderung gespeichert. Bitte aktualisieren.':'Lesezeichen derzeit nicht verfügbar.');}}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function loadRepostFeed(append=false){
  if(lock.current||!ready)return;
  lock.current=true;setBusy(true);setNotice('');
  try{
   await authorize();
   const last=append?repostFeed[repostFeed.length-1]:null;
   const r=await supabase.rpc('identity_repost_feed',{p_before:last?.reposted_at??null,p_before_post:last?.post_id??null,p_before_user:last?.reposter_id??null,p_limit:30});
   if(r.error||!Array.isArray(r.data))throw Error('feed');
   await authorize();
   if(active.current){const rows:RepostRow[]=r.data;await readDetails(rows.map(p=>p.post_id));setRepostFeed(old=>last?[...old,...rows.filter(x=>!old.some(y=>y.post_id===x.post_id&&y.reposter_id===x.reposter_id))]:rows);setRepostFeedMore(rows.length===30);setRepostFeedOpen(true);}
  }catch{if(active.current){setRepostFeed([]);setRepostFeedMore(false);setRepostFeedOpen(false);setNotice('Repost-Feed derzeit nicht verfügbar.');}}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function changeRepost(id:string,remove:boolean,body:string){
  if(lock.current||!ready||!details[id])return;
  lock.current=true;setBusy(true);setNotice('');
  let saved=false;
  try{
   await authorize();
   const r=remove?await supabase.rpc('identity_repost_remove',{p_post:id}):await supabase.rpc('identity_repost_save',{p_post:id,p_quote:body});
   if(r.error)throw r.error;
   saved=true;await authorize();
   if(active.current){setRepostFeed([]);setRepostFeedOpen(false);setRepostFeedMore(false);}
   await readDetails([id]);
   if(active.current){setQuotePost(null);setQuote('');setNotice(remove?'Repost entfernt.':'Repost gespeichert.');}
  }catch{if(active.current){invalidateDetails(id);setNotice(saved?'Änderung gespeichert. Bitte aktualisieren.':'Repost derzeit nicht verfügbar.');}}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function toggleLike(id:string){
  if(lock.current||!ready||!details[id])return;
  lock.current=true;setBusy(true);setNotice('');
  try{
   await authorize();
   const r=await supabase.rpc('identity_post_like',{p_post:id,p_liked:!details[id].liked_by_me});
   if(r.error)throw r.error;
   await authorize();
   await readDetails([id]);
  }catch{if(active.current){invalidateDetails(id);setNotice('Like-Status nicht verfügbar. Bitte Beiträge aktualisieren.');}}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function discussionAction(id:string,action:'open'|'send'|'delete'|'more',target?:string){
  if(lock.current||!ready)return;
  lock.current=true;setBusy(true);setNotice('');
  let saved=false;
  try{
   await authorize();
   if(action==='open'){setDiscussion(id);setComments([]);setCommentText('');setReplyTo(null);setEditComment(null);setDeleteComment(null);setCommentMore(false);}
   if(action==='send'){
    if(!commentText.trim())return;
    const r=editComment?await supabase.rpc('identity_comment_edit',{p_comment:editComment,p_body:commentText}):await supabase.rpc('identity_comment_create',{p_post:id,p_parent:replyTo,p_body:commentText});
    if(r.error)throw r.error;
    saved=true;setCommentText('');setReplyTo(null);setEditComment(null);
   }
   if(action==='delete'){
    const r=await supabase.rpc('identity_comment_delete',{p_comment:target});
    if(r.error)throw r.error;
    saved=true;setDeleteComment(null);setEditComment(null);setReplyTo(null);setCommentText('');
   }
   const last=action==='more'?comments[comments.length-1]:null;
   const r=await supabase.rpc('identity_comment_list',{p_post:id,p_after:last?.created_at??null,p_after_id:last?.id??null,p_limit:30});
   if(r.error)throw r.error;
   await authorize();
   if(active.current){const rows:CommentRow[]=r.data??[];setComments(old=>last?[...old,...rows.filter(c=>!old.some(x=>x.id===c.id))]:rows);setCommentMore(rows.length===30);}
   await readDetails([id]);
  }catch{if(active.current){setDiscussion(null);setComments([]);setNotice(saved?'Kommentar gespeichert. Bitte Diskussion erneut öffnen.':'Diskussion derzeit nicht verfügbar.');}}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function refresh(target:FeedMode){
  setRepostFeed([]);setRepostFeedOpen(false);setRepostFeedMore(false);
  setSavedRows([]);setSavedOpen(false);setSavedMore(false);
  setNotifications([]);setNotificationOpen(false);setNotificationMore(false);setUnread(null);
  setNotificationPost(null);
  setDiscussion(null);setComments([]);setCommentText('');setReplyTo(null);setEditComment(null);setDeleteComment(null);setCommentMore(false);
  setQuotePost(null);setQuote('');
  clearMedia();
  setDetails({});setFeed([]);setMore(false);
  await authorize();
  const [m,f]=await Promise.all([
   supabase.rpc('identity_social_post_mine'),
   supabase.rpc('identity_social_feed',{p_mode:target,p_limit:pageSize}),
  ]);
  if(m.error||f.error)throw Error('load');
  const rows:FeedPost[]=f.data??[];
  await readDetails(rows.map(p=>p.id));
  await authorize();
  setLoadedRevision(feedRevision);
  setMine(m.data??[]);setFeed(rows);setMore(rows.length===pageSize);setReady(true);
  await readUnread();
 }
 function reset(){
  setPreview(null);setImageSaved(false);setBody('');setVisibility('private');setEditing(null);setDeleting(null);
  setVideoId(null);setVideoOptions(null);
 }
 async function uploadImage(){
  if(lock.current||!ready||imageSaved)return;
  lock.current=true;setBusy(true);setNotice('');
  let draftId=editing;
  try{
   const picked=await DocumentPicker.getDocumentAsync({type:'image/jpeg',multiple:false,copyToCacheDirectory:true});
   if(picked.canceled||!active.current)return;
   const asset=picked.assets[0];
   if(!asset||!asset.size||asset.size>5242880)throw Error('size');
   const bytes=Platform.OS==='web'?await asset.file?.arrayBuffer():await new File(asset.uri).arrayBuffer();
   if(!bytes||bytes.byteLength<4||bytes.byteLength>5242880)throw Error('size');
   const b=new Uint8Array(bytes);
   if(b[0]!==255||b[1]!==216||b[2]!==255||b[b.length-2]!==255||b[b.length-1]!==217)throw Error('format');
   await authorize();
   if(draftId&&mine.find(p=>p.id===draftId)?.state==='published')throw Error('draft required');
   const saved=await supabase.rpc('identity_social_post_save',{p_id:draftId,p_body:body,p_visibility:visibility,p_publish:false,p_video:videoId});
   if(saved.error||typeof saved.data!=='string')throw Error('draft');
   draftId=saved.data;
   if(active.current)setEditing(draftId);
   await authorize();
   const uploaded=await supabase.storage.from('aspekt-post-images').upload(ownerId+'/'+draftId+'/image.jpg',bytes,{contentType:'image/jpeg',upsert:false,cacheControl:'0'});
   if(uploaded.error)throw uploaded.error;
   if(active.current){setPreview(asset.uri);setImageSaved(true);setNotice('Bild privat gespeichert. Serverseitige Prüfung steht aus.');}
   await refresh(mode);
  }catch{if(active.current)setNotice('Bild nicht vollständig gespeichert. JPEG bis 5 MB und einen neuen oder bestehenden Entwurf verwenden. Bereits gespeicherte Entwürfe bleiben erhalten.');}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 async function run(action:'refresh'|'draft'|'publish'|'delete'|'more',id?:string,target=mode){
  if(lock.current)return;
  lock.current=true;setBusy(true);setNotice('');
  if(action==='refresh')attemptedRevision.current=feedRevision;
  let committed=false;
  try{
   await authorize();
   if(action==='draft'||action==='publish'){
    const r=await supabase.rpc('identity_social_post_save',{p_id:editing,p_body:body,p_visibility:visibility,p_publish:action==='publish',p_video:videoId});
    if(r.error)throw r.error;
    committed=true;
    if(active.current){reset();setComposerOpen(false);setNotice(action==='publish'?'Beitrag veröffentlicht.':'Entwurf gespeichert.');}
   }else if(action==='delete'){
    const r=await supabase.rpc('identity_post_delete',{p_id:id});
    if(r.error)throw r.error;
    committed=true;
    if(active.current){if(editing===id)reset();setDeleting(null);setNotice('Beitrag gelöscht.');}
   }else if(action==='more'){
    const last=feed[feed.length-1];
    if(!last)return;
    const r=await supabase.rpc('identity_social_feed',{p_mode:mode,p_before:last.published_at,p_before_id:last.id,p_limit:pageSize});
    if(r.error)throw r.error;
    const next:FeedPost[]=r.data??[];
    await readDetails(next.map(p=>p.id));
    await authorize();
    setFeed(old=>[...old,...next.filter(p=>!old.some(x=>x.id===p.id))]);setMore(next.length===pageSize);
    return;
   }
   setMode(target);
   await refresh(target);
  }catch{if(active.current){setReady(false);setMine([]);setFeed([]);setMore(false);setNotice(committed?'Änderung gespeichert. Ansicht konnte nicht aktualisiert werden.':'Aktion derzeit nicht verfügbar. Bitte Beta-Freigabe und Verbindung prüfen.');}}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 useEffect(()=>{onUnreadChange?.(unread);},[unread,onUnreadChange]);
 useEffect(()=>{if(notificationRequest>0&&ready&&!lock.current)void notificationAction('open');},[notificationRequest,ready]);
 useEffect(()=>{if(!ready)return;const timer=setInterval(()=>{if(!lock.current)void readUnread();},30000);return()=>clearInterval(timer);},[ready,ownerId]);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[ownerId]);
 useEffect(()=>{
  if(busy||attemptedRevision.current===feedRevision)return;
  const timer=setTimeout(()=>void run('refresh'),0);
  return()=>clearTimeout(timer);
 },[busy,feedRevision,ownerId]);
 const button=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={busy||disabled} onPress={fn} style={[s.button,(busy||disabled)&&s.disabled]}><Text style={s.text}>{label}</Text></Pressable>;
 const secondary=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={busy||disabled} onPress={fn} style={[s.secondary,(busy||disabled)&&s.disabled]}><Text style={s.secondaryText}>{label}</Text></Pressable>;
 function renderMedia(id:string,context:string,hasText:boolean){
  const media=details[id];
  const imageOpen=mediaContext===context&&feedImage?.id===id?feedImage:null;
  const videoOpen=mediaContext===context&&openVideo?.postId===id?openVideo:null;
  return <>
   {imageOpen&&<Image accessibilityLabel="Validiertes Beitragsbild" source={{uri:imageOpen.uri}} resizeMode="contain" style={{width:'100%',height:260}}/>}
   {media?.has_image&&<Pressable accessibilityRole="button" disabled={busy||!ready}
    onPress={()=>{clearMedia();if(!imageOpen){setMediaContext(context);void loadFeedImage(id);}}}
    style={[s.secondary,(busy||!ready)&&s.disabled]}><Text style={s.secondaryText}>{imageOpen?'Bild ausblenden':'Bild anzeigen'}</Text></Pressable>}
   {videoOpen&&<PublicVideo key={videoOpen.videoId} id={videoOpen.videoId}/>}
   {media?.video_id&&<Pressable accessibilityRole="button" disabled={busy||!ready}
    onPress={()=>{clearMedia();if(!videoOpen){setMediaContext(context);void showVideo(id);}}}
    style={[s.secondary,(busy||!ready)&&s.disabled]}><Text style={s.secondaryText}>{videoOpen?'Video schließen':'Video anzeigen'}</Text></Pressable>}
   {!hasText&&media&&!media.has_image&&!media.video_id&&<Text style={s.hint}>Medium derzeit nicht verfügbar.</Text>}
  </>;
 }
 return <View style={s.group}>
  <View style={s.composerCard}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:notificationOpen}} disabled={busy||!ready} onPress={()=>{if(notificationOpen){clearMedia();setNotificationPost(null);setNotificationOpen(false);setNotifications([]);setNotificationMore(false);}else void notificationAction('open');}} style={s.composerTrigger}><Text style={s.author}>🔔 Benachrichtigungen</Text>{unread!==null&&unread>0&&<Text style={s.plus}>{unread}</Text>}</Pressable>
   {secondary(prefsOpen?'Einstellungen schließen':'Benachrichtigungseinstellungen',()=>{if(prefsOpen){setPrefsOpen(false);setNotificationPrefs(null);}else void notificationPreferences();})}
   {prefsOpen&&notificationPrefs&&<View style={s.group}><Text style={s.hint}>Welche Aktivitäten möchtest du sehen?</Text>{(['reactions','discussions','community'] as const).map(k=><Pressable key={k} accessibilityRole="switch" accessibilityState={{checked:notificationPrefs[k],disabled:busy}} disabled={busy} onPress={()=>void notificationPreferences(k)} style={[s.choice,notificationPrefs[k]&&s.selected]}><Text style={s.text}>{({reactions:'Reaktionen',discussions:'Diskussionen',community:'Community'})[k]} · {notificationPrefs[k]?'Ein':'Aus'}</Text></Pressable>)}</View>}
   {feedIsCurrent&&notificationOpen&&<View style={s.group}><Text style={s.hint}>Deine persönlichen Community-Aktivitäten</Text><View style={s.actions}>{secondary('Aktualisieren',()=>void notificationAction('open'))}{unread!==null&&unread>0&&secondary('Alle als gelesen markieren',()=>void notificationAction('readAll'))}{secondary(onlyUnread?'Alle anzeigen':'Nur ungelesene',()=>setOnlyUnread(v=>!v))}</View><View style={s.actions}>{[{id:'all',label:'Alle'},{id:'reaction',label:'Reaktionen'},{id:'discussion',label:'Diskussionen'},{id:'community',label:'Community'}].map(c=><Pressable key={c.id} accessibilityRole="button" accessibilityState={{selected:notificationCategory===c.id}} onPress={()=>setNotificationCategory(c.id)} style={[s.choice,notificationCategory===c.id&&s.selected]}><Text style={s.text}>{c.label}</Text></Pressable>)}</View>{visibleNotifications.map(n=><View key={n.event_key+':'+n.event_at} style={[s.item,!n.is_read&&s.selected]}><Text style={s.author}>{n.actor_display_name} · @{n.actor_username}</Text><Text style={s.text}>{notificationLabels[n.kind]??'Community-Aktivität'}</Text><Text style={s.hint}>{new Date(n.event_at).toLocaleString('de-AT')} · {n.is_read?'Gelesen':'Ungelesen'}</Text>{n.post_id&&secondary('Beitrag ansehen',()=>void openNotificationPost(n))}{!n.is_read&&secondary('Als gelesen markieren',()=>void notificationAction('read',n))}</View>)}{!visibleNotifications.length&&<Text style={s.hint}>Keine passenden Aktivitäten auf den geladenen Seiten.</Text>}{notificationPost&&<View style={s.feedCard}><Text style={s.hint}>Originalbeitrag</Text><Text style={s.author}>{notificationPost.display_name} · @{notificationPost.username}</Text><Text style={s.hint}>{new Date(notificationPost.published_at).toLocaleString('de-AT')}</Text><Text style={s.postBody}>{notificationPost.body}</Text>{renderMedia(notificationPost.id,'notification',Boolean(notificationPost.body.trim()))}{secondary('Beitrag schließen',()=>{clearMedia();setNotificationPost(null);})}</View>}{notificationMore&&button('Weitere Aktivitäten laden',()=>void notificationAction('more'))}</View>}
  </View>
  <View style={s.composerCard}>
  <Pressable accessibilityRole="button" accessibilityState={{expanded:composerOpen}} disabled={busy} onPress={()=>setComposerOpen(v=>!v)} style={s.composerTrigger}><Text style={s.author}>{composerOpen?'Beitragseditor einklappen':'Was bewegt dich gerade?'}</Text><Text style={s.plus}>{composerOpen?'−':'+'}</Text></Pressable>
  {composerOpen&&<View style={s.group}>
  <Text style={s.title}>{editing?'Beitrag bearbeiten':'Neuer Beitrag'}</Text>
  <TextInput accessibilityLabel="Beitragstext" placeholder="Was möchtest du teilen?" placeholderTextColor="#a1a1aa" multiline maxLength={5000} editable={!busy&&ready} value={body} onChangeText={setBody} style={s.input}/>
  <Text style={s.hint}>{body.length} / 5000 Zeichen</Text>
  <Text style={s.text}>Sichtbarkeit</Text>
  {options.map(o=><Pressable key={o.value} accessibilityRole="radio" aria-checked={visibility===o.value} disabled={busy||!ready} onPress={()=>setVisibility(o.value)} style={[s.choice,visibility===o.value&&s.selected]}><Text style={s.text}>{visibility===o.value?'● ':'○ '}{o.label}</Text></Pressable>)}
  {preview&&<Image accessibilityLabel="Lokale Bildvorschau" source={{uri:preview}} resizeMode="contain" style={{width:'100%',height:220}}/>}
  {button('JPEG auswählen und privat hochladen',()=>void uploadImage(),!ready||imageSaved||Boolean(editing&&mine.find(p=>p.id===editing&&(p.has_image||p.state==='published'))))}
  <Text style={s.hint}>JPEG bis 5 MB · ein Bild pro Entwurf · keine öffentliche Bildfreigabe vor Serverprüfung.</Text>
  {secondary(videoOptions?'Videoauswahl schließen':'Eigenes freigegebenes Video auswählen',()=>videoOptions?setVideoOptions(null):void loadVideoOptions(),!ready)}
  {videoOptions&&<View style={s.group}>
   {!videoOptions.length&&<Text style={s.hint}>Im Creator Studio freigegebene und veröffentlichte Videos erscheinen hier.</Text>}
   {videoOptions.map(v=><Pressable key={v.id} accessibilityRole="radio" aria-checked={videoId===v.id} disabled={busy} onPress={()=>{setVideoId(v.id);setVideoOptions(null);}} style={[s.choice,videoId===v.id&&s.selected]}><Text style={s.text}>{v.title}</Text></Pressable>)}
  </View>}
  {videoId&&<View style={s.item}><Text style={s.hint}>Video angehängt. Es bleibt auch im Videokatalog verfügbar.</Text>{secondary('Video entfernen',()=>setVideoId(null))}</View>}
  {imageSaved&&!mine.find(p=>p.id===editing)?.has_image&&<Text style={s.hint}>Für einen Beitrag ohne Text zuerst die Bildprüfung abwarten und dann aktualisieren.</Text>}
  {button('Veröffentlichen',()=>void run('publish'),!ready||(!body.trim()&&!videoId&&!mine.find(p=>p.id===editing)?.has_image))}
  {button('Als Entwurf speichern',()=>void run('draft'),!ready)}
  {editing&&secondary('Bearbeitung abbrechen',()=>{reset();setComposerOpen(false);})}
  </View>}
  </View>
  {secondary(showMine?'Meine Beiträge und Entwürfe ausblenden':'Meine Beiträge und Entwürfe',()=>setShowMine(!showMine))}
  {showMine&&mine.map(p=><View key={p.id} style={s.item}>
   <Text style={s.hint}>{p.state==='draft'?'Entwurf':'Veröffentlicht'} · {options.find(o=>o.value===p.visibility)?.label}</Text>
   <Text style={s.text}>{p.body||(p.video_id?'Videobeitrag':p.has_image?'Fotobeitrag':p.state==='draft'?'Leerer Entwurf':'Medium derzeit nicht verfügbar')}</Text>
   {secondary('Bearbeiten',()=>{setPreview(null);setImageSaved(false);setEditing(p.id);setComposerOpen(true);setBody(p.body);setVisibility(p.visibility);setVideoId(p.video_id);setVideoOptions(null);setDeleting(null);})}
   {deleting===p.id?<View style={s.group}><Text style={s.text}>Diesen Beitrag endgültig löschen?</Text>{button('Löschen bestätigen',()=>void run('delete',p.id))}{button('Abbrechen',()=>setDeleting(null))}</View>:secondary('Löschen',()=>setDeleting(p.id))}
  </View>)}
  <View style={s.feedHeading}><Text style={s.title}>Beiträge</Text>{secondary('Aktualisieren',()=>void run('refresh'))}</View>
  <View style={s.actions} accessibilityRole="tablist">
   {feedModes.map(tab=><Pressable key={tab.value} accessibilityRole="tab" aria-selected={mode===tab.value} disabled={busy} onPress={()=>{if(mode!==tab.value)void run('refresh',undefined,tab.value);}} style={[s.choice,mode===tab.value&&s.selected]}><Text style={s.text}>{tab.label}</Text></Pressable>)}
  </View>
  {secondary(repostFeedOpen?'Reposts ausblenden':'Reposts und Zitate entdecken',()=>{if(repostFeedOpen){clearMedia();setRepostFeedOpen(false);setRepostFeed([]);setRepostFeedMore(false);}else void loadRepostFeed();},!ready)}
  {feedIsCurrent&&repostFeedOpen&&<View style={s.group}>
   <Text style={s.title}>Reposts und Zitate</Text>
   {secondary('Reposts aktualisieren',()=>void loadRepostFeed())}
   {repostFeed.map(r=><View key={r.post_id+':'+r.reposter_id} style={s.feedCard}><Text style={s.hint}>{r.quote_body?'Zitat von':'Weiterverbreitet von'} @{r.reposter_username} · {new Date(r.reposted_at).toLocaleString('de-AT')}</Text><Text style={s.author}>{r.reposter_display_name}</Text>{!!r.quote_body&&<Text style={s.postBody}>{r.quote_body}</Text>}<View style={s.item}><Text style={s.author}>{r.original_display_name}</Text><Text style={s.hint}>@{r.original_username} · {new Date(r.original_published_at).toLocaleString('de-AT')}</Text><Text style={s.postBody}>{r.original_body}</Text>{renderMedia(r.post_id,'repost:'+r.reposter_id,Boolean(r.original_body.trim()))}</View></View>)}
   {!repostFeed.length&&<Text style={s.hint}>Noch keine sichtbaren Reposts.</Text>}
   {repostFeedMore&&button('Weitere Reposts laden',()=>void loadRepostFeed(true))}
  </View>}
  {secondary(savedOpen?'Sammlung ausblenden':'ASPEKT Saved · Meine Sammlung',()=>{if(savedOpen){clearMedia();setSavedOpen(false);setSavedRows([]);setSavedMore(false);}else void loadSaved();},!ready)}
  {feedIsCurrent&&savedOpen&&<View style={s.group}><Text style={s.title}>Deine Sammlung</Text><Text style={s.hint}>Nur für dich sichtbar.</Text>{secondary('Sammlung aktualisieren',()=>void loadSaved())}{savedRows.map(p=><View key={p.post_id} style={s.feedCard}><Text style={s.author}>{p.display_name}</Text><Text style={s.hint}>@{p.username} · {new Date(p.published_at).toLocaleString('de-AT')}</Text><Text style={s.postBody}>{p.body}</Text>{renderMedia(p.post_id,'saved',Boolean(p.body.trim()))}{secondary('Lesezeichen entfernen',()=>void changeSaved(p.post_id,false))}</View>)}{!savedRows.length&&<Text style={s.hint}>Noch keine sichtbaren gespeicherten Beiträge.</Text>}{savedMore&&button('Weitere gespeicherte Beiträge',()=>void loadSaved(true))}</View>}
  {feedIsCurrent&&feed.map(p=><View key={p.id} style={s.feedCard}><View style={s.authorRow}><View style={s.monogram}><Text style={s.monogramText}>{p.display_name.trim().slice(0,2).toUpperCase()}</Text></View><View style={{flex:1,gap:3}}><Text style={s.author}>{p.display_name}{details[p.id]?.badge&&<Text accessibilityLabel={details[p.id]?.badge==='person'?'Bestätigte Identität':'Bestätigte Organisation'} style={{color:details[p.id]?.badge==='person'?'#3897ff':'#eab308',fontWeight:'700'}}> ✓</Text>}</Text><Text style={s.hint}>@{p.username} · {new Date(p.published_at).toLocaleString('de-AT')}</Text></View></View><Text style={s.postBody}>{p.body}</Text><DebateCard debate={details[p.id]?.debate} onOpenLive={onOpenLive}/>{renderMedia(p.id,'feed',Boolean(p.body.trim()))}<View style={s.actions}>{typeof details[p.id]?.saved==='boolean'&&<Pressable accessibilityRole="button" accessibilityState={{selected:details[p.id].saved,disabled:busy||!ready}} accessibilityLabel={details[p.id].saved?'Lesezeichen entfernen':'Privat speichern'} disabled={busy||!ready} onPress={()=>void changeSaved(p.id,!details[p.id].saved)} style={s.actionButton}><Text style={{color:details[p.id].saved?'#ff6688':'#e4b5c3',fontSize:20}}>{details[p.id].saved?'▣':'▯'}</Text><Text style={s.secondaryText}>{details[p.id].saved?'Gespeichert':'Speichern'}</Text></Pressable>}{details[p.id]&&<Pressable accessibilityRole="button" accessibilityLabel={details[p.id].liked_by_me?'Like zurücknehmen':'Gefällt mir'} accessibilityState={{selected:details[p.id].liked_by_me,disabled:busy}} disabled={busy||!ready} onPress={()=>void toggleLike(p.id)} style={{minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingHorizontal:12}}><Text style={{color:details[p.id].liked_by_me?'#ff6688':'#fff',fontSize:22}}>{details[p.id].liked_by_me?'♥':'♡'}{details[p.id].like_count>0?' '+details[p.id].like_count:''}</Text></Pressable>}<Pressable accessibilityRole="button" accessibilityLabel={discussion===p.id?'Diskussion schließen':'Kommentare öffnen'+((details[p.id]?.comment_count??0)>0?', '+(details[p.id]?.comment_count??0):'')} accessibilityState={{expanded:discussion===p.id,disabled:busy||!ready}} disabled={busy||!ready} onPress={()=>{if(discussion===p.id){setDiscussion(null);setComments([]);setCommentText('');}else void discussionAction(p.id,'open');}} style={[s.actionButton,(busy||!ready)&&s.disabled]}><Text style={s.actionGlyph}>▢</Text><Text style={s.secondaryText}>{discussion===p.id?'Schließen':'Kommentare'}{(details[p.id]?.comment_count??0)>0?' '+(details[p.id]?.comment_count??0):''}</Text></Pressable>{details[p.id]&&<Pressable accessibilityRole="button" accessibilityLabel="Repost-Optionen" accessibilityState={{expanded:quotePost===p.id,selected:details[p.id].reposted_by_me}} disabled={busy||!ready} onPress={()=>{setQuotePost(quotePost===p.id?null:p.id);setQuote('');}} style={s.actionButton}><Text style={{color:details[p.id].reposted_by_me?'#ff6688':'#e4b5c3',fontSize:22}}>↻</Text><Text style={s.secondaryText}>Repost{details[p.id].repost_count>0?' '+details[p.id].repost_count:''}</Text></Pressable>}</View>
  {quotePost===p.id&&details[p.id]&&<View style={s.group}>
   {details[p.id].reposted_by_me?button('Repost entfernen',()=>void changeRepost(p.id,true,'')):button('Beitrag weiterverbreiten',()=>void changeRepost(p.id,false,''))}
   <TextInput accessibilityLabel="Eigene Meinung zum Beitrag" placeholder="Mit eigener Meinung zitieren" placeholderTextColor="#a1a1aa" multiline maxLength={2000} editable={!busy} value={quote} onChangeText={setQuote} style={s.input}/>
   {button('Zitatbeitrag speichern',()=>void changeRepost(p.id,false,quote.trim()),!quote.trim())}
   {secondary('Abbrechen',()=>{setQuotePost(null);setQuote('');})}
  </View>}
  {discussion===p.id&&<View style={s.group}>
   {comments.map(c=><View key={c.id} style={[s.commentCard,c.parent_id?s.replyCard:null]}>
    <View style={s.authorRow}>
     {!c.is_deleted&&<View style={s.commentAvatar}><Text style={s.monogramText}>{(c.display_name||c.username||'?').trim().slice(0,2).toUpperCase()}</Text></View>}
     <View style={{flex:1,gap:3}}><Text style={s.author}>{c.is_deleted?'Kommentar gelöscht':c.display_name}</Text>{!c.is_deleted&&<Text style={s.hint}>@{c.username} · {new Date(c.created_at).toLocaleString('de-AT')}{c.edited_at?' · Bearbeitet':''}</Text>}</View>
    </View>
    {!c.is_deleted&&<Text style={s.commentBody}>{c.body}</Text>}
    <View style={s.commentActions}>
    {!c.is_deleted&&!c.parent_id&&secondary('Antworten',()=>{setReplyTo(c.id);setEditComment(null);setDeleteComment(null);setCommentText('');})}
    {c.owned_by_me&&secondary('Bearbeiten',()=>{setEditComment(c.id);setReplyTo(null);setDeleteComment(null);setCommentText(c.body);})}
    {c.owned_by_me&&(deleteComment===c.id?button('Löschung bestätigen',()=>void discussionAction(p.id,'delete',c.id)):secondary('Löschen',()=>setDeleteComment(c.id)))}
    </View>
   </View>)}
   {!comments.length&&!busy&&<Text style={s.hint}>Noch keine sichtbaren Kommentare.</Text>}
   {commentMore&&button('Weitere Kommentare laden',()=>void discussionAction(p.id,'more'))}
   <Text style={s.hint}>{editComment?'Kommentar bearbeiten':replyTo?'Antwort an @'+(comments.find(c=>c.id===replyTo)?.username??'Kommentar'):'Kommentar schreiben'}</Text>
   <TextInput accessibilityLabel="Kommentartext" style={s.input} multiline maxLength={2000} editable={!busy} value={commentText} onChangeText={setCommentText}/>
   {button(editComment?'Änderung speichern':'Absenden',()=>void discussionAction(p.id,'send'),!commentText.trim())}
   {(replyTo||editComment||deleteComment)&&button('Abbrechen',()=>{setReplyTo(null);setEditComment(null);setDeleteComment(null);setCommentText('');})}
  </View>}</View>)}
  {feedIsCurrent&&ready&&!feed.length&&<Text style={s.hint}>{mode==='following'?'Noch keine sichtbaren Beiträge von Profilen, denen du folgst.':'Noch keine sichtbaren Beiträge.'}</Text>}
  {feedIsCurrent&&more&&button('Weitere Beiträge laden',()=>void run('more'))}
  {busy&&<Text style={s.hint}>Beiträge werden verarbeitet …</Text>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.text}>{notice}</Text>}
 </View>;
}
const s=StyleSheet.create({commentCard:{gap:8,paddingVertical:12,borderTopWidth:1,borderTopColor:'#303039'},replyCard:{marginLeft:16,paddingLeft:12,borderLeftWidth:2,borderLeftColor:'#694052'},commentAvatar:{width:34,height:34,borderRadius:17,backgroundColor:'#38202c',alignItems:'center',justifyContent:'center'},commentBody:{color:'#f4f4f5',fontSize:15,lineHeight:22},commentActions:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:4},actionButton:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,borderRadius:10},actionGlyph:{color:'#e4b5c3',fontSize:22},composerCard:{backgroundColor:'#141419',borderWidth:1,borderColor:'#303039',borderRadius:20,padding:16,gap:12},composerTrigger:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},plus:{color:'#ff779b',fontSize:26,fontWeight:'600'},feedHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap'},feedCard:{gap:14,padding:18,backgroundColor:'#141419',borderWidth:1,borderColor:'#303039',borderRadius:20},authorRow:{flexDirection:'row',alignItems:'center',gap:12},monogram:{width:44,height:44,borderRadius:22,backgroundColor:'#38202c',alignItems:'center',justifyContent:'center'},monogramText:{color:'#ff9ab0',fontWeight:'700',fontSize:16},author:{color:'#fff',fontWeight:'700',fontSize:16},postBody:{color:'#f4f4f5',fontSize:16,lineHeight:25},actions:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8,borderTopWidth:1,borderTopColor:'#303039',paddingTop:6},secondary:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:12,paddingVertical:8,borderRadius:10},secondaryText:{color:'#e4b5c3',fontSize:14,fontWeight:'600'},group:{gap:12},item:{gap:8,padding:12,borderWidth:1,borderColor:'#52525b',borderRadius:14},title:{color:'#fff',fontSize:20,fontWeight:'700'},text:{color:'#fff',fontSize:15},hint:{color:'#a1a1aa',fontSize:13},input:{backgroundColor:'#1c1c25',color:'#fff',borderColor:'#52525b',borderWidth:1,borderRadius:14,padding:14,minHeight:140,textAlignVertical:'top'},choice:{padding:12,minHeight:44,borderRadius:12,borderWidth:1,borderColor:'#52525b'},selected:{borderColor:'#ff6688',backgroundColor:'#27272a'},button:{backgroundColor:'#881337',padding:12,borderRadius:14,minHeight:44},disabled:{opacity:0.4}});
