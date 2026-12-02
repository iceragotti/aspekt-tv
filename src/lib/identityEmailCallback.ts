// Only signup confirmation, never recovery or invite. No session tokens in URLs.
export const NATIVE_EMAIL_CONFIRM_URL = 'aspekt-next-beta://auth/confirm-email';
export function parseEmailConfirmation(value:unknown, webOrigin?:string):string|null {
 if(typeof value!=='string'||value.length>4096||value.includes('#'))return null;
 const base=webOrigin ? webOrigin+'/auth/confirm-email' : NATIVE_EMAIL_CONFIRM_URL;
 if(webOrigin&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(webOrigin))return null;
 if(!value.startsWith(base+'?'))return null;
 try{
  const u=new URL(value);
  const q=u.searchParams;
  if(u.username||u.password||[...q.keys()].length!==2||q.getAll('type').length!==1||q.get('type')!=='signup'||q.getAll('token_hash').length!==1)return null;
  const token=q.get('token_hash')??'';
  return /^(?:[a-f0-9]{56}|[a-f0-9]{64})$/i.test(token)?token:null;
 }catch{return null;}
}
export function createEmailConfirmationHandler(
 verify:(token:string)=>Promise<{error:unknown|null}>,
 allowed:()=>boolean
){
 let busy=false;
 const attempted=new Set<string>();
 return async(token:string):Promise<'confirmed'|'failed'|'blocked'>=>{
  if(!allowed()||busy||attempted.has(token)||! /^(?:[a-f0-9]{56}|[a-f0-9]{64})$/i.test(token))return 'blocked';
  busy=true;attempted.add(token);
  try{return (await verify(token)).error?'failed':'confirmed';}
  catch{return 'failed';}
  finally{busy=false;}
 };
}
