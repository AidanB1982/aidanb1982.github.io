import test from 'node:test';
import assert from 'node:assert/strict';
import {lookupCreativeRole} from '../src/creative-role.js';
const subject='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const time=Date.parse('2026-12-13T14:00:00Z');
const grant={subject,role:'AUTHOR',scope:'creative-early-access',starts_at:'2026-12-13T13:00:00Z',expires_at:'2027-02-01T00:00:00Z',revoked_at:null};
const user={id:subject,is_anonymous:false,email_confirmed_at:'2026-01-01T00:00:00Z'};
function fixture({identity={data:{user}},rows=[grant],error=null,online=()=>true,requested=subject,clock=()=>time}={}){
 const calls=[];
 const query={select(v){calls.push(['select',v]);return this},eq(k,v){calls.push([k,v]);return this},async limit(n){calls.push(['limit',n]);return {data:rows,error}}};
 const client={auth:{async getUser(){calls.push(['getUser']);return identity}},from(t){calls.push(['from',t]);return query}};
 return {calls,run:()=>lookupCreativeRole({client,subject:requested,isOnline:online,now:clock})};
}
test('verified existing subject reads only the intended role columns and scope',async()=>{
 const f=fixture();assert.equal(await f.run(),true);
 assert.deepEqual(f.calls,[['getUser'],['from','sgeul_studio_role_grants'],['select','subject,role,scope,starts_at,expires_at,revoked_at'],['subject',subject],['role','AUTHOR'],['scope','creative-early-access'],['limit',2]]);
});
test('no online session or confirmed identity means no lookup',async()=>{
 for(const opts of [{online:()=>false},{requested:'not-a-uuid'},{identity:{data:{user:null}}},{identity:{error:{}}},{identity:{data:{user:{...user,id:other}}}},{identity:{data:{user:{...user,is_anonymous:true}}}},{identity:{data:{user:{...user,email_confirmed_at:null}}}}]){
  const f=fixture(opts);assert.equal(await f.run(),false);assert.equal(f.calls.some(c=>c[0]==='from'),false);
 }
});
test('missing, duplicate, malformed, foreign, revoked, expired and future grants fail closed',async()=>{
 for(const rows of [[],null,[grant,grant],[null],[{...grant,subject:other}],[{...grant,role:'EDITOR'}],[{...grant,scope:'private-author-studio-beta'}],[{...grant,revoked_at:grant.starts_at}],[{...grant,expires_at:'2026-12-13T14:00:00Z'}],[{...grant,starts_at:'2026-12-14T00:00:00Z'}],[{...grant,expires_at:'bad'}],[{...grant,starts_at:null}]]){
  assert.equal(await fixture({rows}).run(),false);
 }
});
test('API error, thrown transport error and connectivity loss fail closed',async()=>{
 assert.equal(await fixture({error:{message:'denied'}}).run(),false);
 assert.equal(await lookupCreativeRole({client:{auth:{getUser(){throw Error('offline')}}},subject,isOnline:()=>true}),false);
 let calls=0;assert.equal(await fixture({online:()=>++calls<3}).run(),false);
});
test('invalid local clock cannot authorise and expiry is exclusive',async()=>{
 assert.equal(await fixture({clock:()=>NaN}).run(),false);
 assert.equal(await fixture({clock:()=>Date.parse(grant.expires_at)}).run(),false);
});
