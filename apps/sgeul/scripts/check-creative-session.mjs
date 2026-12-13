// Explicit owner-operated real-session acceptance. No CI or packaged script.
// Reads two private stdin lines; never prints credentials, UUIDs or tokens.
import {readFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
const mode=process.argv[2];
if(!['allow','deny'].includes(mode)||process.argv.length!==3||process.stdin.isTTY)throw Error('Use two private stdin lines and allow/deny mode');
const source=readFileSync(new URL('../src/client.js',import.meta.url),'utf8');
const match=/createClient\(\s*"(https:\/\/[a-z0-9]+\.supabase\.co)",\s*"(sb_publishable_[A-Za-z0-9_-]+)",?\s*\)/.exec(source);
if(!match||match[1]!=='https://bmnlynjldlnxfvunqbqq.supabase.co')throw Error('Unexpected account provider');
const input=readFileSync(0,'utf8').replace(/\r\n/g,'\n').split('\n');
if(input.length!==3||!input[0]||!input[1]||input[2]!=='')throw Error('Expected two private input lines');
const client=createClient(match[1],match[2],{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
let signedIn=false,access=null;
const need=(v,m)=>{if(!v)throw Error(m)};
async function decision(token){
 const res=await fetch(match[1]+'/rest/v1/rpc/sgeul_creative_session_decision',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{apikey:match[2],Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json','Cache-Control':'no-store'},body:'{}'});
 if(res.status===401||res.status===403)return {denied:true};
 need(res.ok,'Session endpoint unavailable');
 const text=await res.text();need(text.length<=8192,'Unexpected decision response');
 const value=JSON.parse(text);return {denied:value===null,value};
}
const messages=new Set(['Account sign-in failed','Verified account unavailable','Session endpoint unavailable','Unexpected decision response','Expected session denial','Invalid active session decision','Probe session sign-out failed','Revoked session still allowed']);
try{
 const {data,error}=await client.auth.signInWithPassword({email:input[0],password:input[1]});input.fill('');
 need(!error&&data?.session?.access_token,'Account sign-in failed');signedIn=true;access=data.session.access_token;
 const {data:identity,error:identityError}=await client.auth.getUser();const user=identity?.user;
 need(!identityError&&user?.id&&user.is_anonymous===false&&user.email_confirmed_at,'Verified account unavailable');
 const result=await decision(access);
 if(mode==='deny')need(result.denied&&result.value===null,'Expected session denial');
 else{
  const hint=JSON.parse(Buffer.from(access.split('.')[1],'base64url').toString('utf8')),d=result.value;
  need(!result.denied&&d&&Object.keys(d).length===5&&d.subject===user.id&&d.sessionId===hint.session_id&&d.read===true&&d.write===true&&Number.isSafeInteger(d.remainingMillis)&&d.remainingMillis>0&&d.remainingMillis<=1800000&&d.remainingMillis<=Math.max(0,(hint.exp-Date.now()/1000)*1000+2000),'Invalid active session decision');
 }
 console.log('PASS: live session decision / expected '+mode);
 const {error:logout}=await client.auth.signOut({scope:'local'});need(!logout,'Probe session sign-out failed');signedIn=false;
 console.log('PASS: probe session signed out');
 const stale=await decision(access);need(stale.denied,'Revoked session still allowed');
 console.log('PASS: signed-out access token denied by session endpoint');
}catch(e){console.error('FAIL: '+(messages.has(e?.message)?e.message:'session probe transport or setup error'));process.exitCode=1;}
finally{
 input.fill('');access=null;
 if(signedIn){try{const {error}=await client.auth.signOut({scope:'local'});if(error)throw Error();console.log('PASS: probe session signed out');}catch{console.error('FAIL: probe sign-out did not complete; review account sessions');process.exitCode=1;}}
}
