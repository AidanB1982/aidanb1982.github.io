// Explicit owner-operated acceptance probe, never packaged or run in CI.
import {readFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
import {lookupCreativeRole} from '../src/creative-role.js';
const mode=process.argv[2];
if(!['allow','deny'].includes(mode)||process.argv.length!==3||process.stdin.isTTY){
 console.error('Usage: provide two private stdin lines (email/password), argument allow or deny');process.exit(2);
}
const source=readFileSync(new URL('../src/client.js',import.meta.url),'utf8');
const match=/createClient\(\s*"(https:\/\/[a-z0-9]+\.supabase\.co)",\s*"(sb_publishable_[A-Za-z0-9_-]+)",?\s*\)/.exec(source);
if(!match||match[1]!=='https://bmnlynjldlnxfvunqbqq.supabase.co')throw Error('Unexpected existing account provider');
let input=readFileSync(0,'utf8').replace(/\r\n/g,'\n').split('\n');
if(input.length!==3||!input[0]||!input[1]||input[2]!==''){console.error('Expected exactly two input lines');process.exit(2);}
const client=createClient(match[1],match[2],{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
let signedIn=false;
try{
 const {error}=await client.auth.signInWithPassword({email:input[0],password:input[1]});
 input.fill('');input=[];
 if(error)throw Error('Account sign-in failed');
 signedIn=true;
 const {data,error:identityError}=await client.auth.getUser();
 const user=data?.user;
 if(identityError||!user?.id||user.is_anonymous!==false||!user.email_confirmed_at)throw Error('Verified account unavailable');
 const {data:rows,error:roleError}=await client.from('sgeul_studio_role_grants').select('subject,role,scope,starts_at,expires_at,revoked_at').limit(2);
 if(roleError||!Array.isArray(rows))throw Error('Authenticated role API unavailable');
 if(rows.some(row=>row.subject!==user.id))throw Error('Foreign grant visible: stop release');
 if(rows.length!==(mode==='allow'?1:0))throw Error('Unexpected visible grant count');
 const eligible=await lookupCreativeRole({client,subject:user.id,isOnline:()=>true});
 if(eligible!==(mode==='allow'))throw Error('Unexpected application eligibility');
 console.log('PASS: real authenticated role API / expected '+mode+' / no foreign grants visible');
}catch(e){console.error('FAIL: '+(e instanceof Error&&['Account sign-in failed','Verified account unavailable','Authenticated role API unavailable','Foreign grant visible: stop release','Unexpected visible grant count','Unexpected application eligibility'].includes(e.message)?e.message:'probe transport or setup error'));process.exitCode=1;}
finally{
 input.fill('');
 if(signedIn){try{const {error}=await client.auth.signOut({scope:'local'});if(error)throw Error();console.log('PASS: probe session signed out');}catch{console.error('FAIL: probe sign-out did not complete; review account sessions');process.exitCode=1;}}
}
