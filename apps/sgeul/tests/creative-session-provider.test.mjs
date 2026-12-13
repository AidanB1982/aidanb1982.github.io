import test from 'node:test';
import assert from 'node:assert/strict';
import {createCreativeSessionProvider} from '../src/creative-session-provider.js';
function setup(){
 let id='owner',online=true,session={user:{id},access_token:'fixture-access',refresh_token:'must-not-cross'};
 const calls=[];
 const plugin={capability:async x=>{calls.push(x);return {subject:x.subject,creative:true,nativeVault:true}},open:async x=>{calls.push(x);return {opened:true}},lock:async()=>{calls.push('locked')}};
 const client={auth:{getSession:async()=>({data:{session}})}};
 const provider=createCreativeSessionProvider({plugin,client,subject:()=>id,isOnline:()=>online});
 return {provider,client,calls,plugin,account:v=>id=v,online:v=>online=v};
}
test('only existing session subject and access token cross native boundary',async()=>{
 const f=setup();await f.provider.capability({subject:'owner'});await f.provider.open({subject:'owner'});
 assert.deepEqual(f.calls,[{subject:'owner',accessToken:'fixture-access'},{subject:'owner',accessToken:'fixture-access'}]);
 f.account('other');await assert.rejects(f.provider.open({subject:'other'}),/unavailable/);
 f.online(false);await assert.rejects(f.provider.capability({subject:'other'}),/required/);
 assert.equal(f.calls.length,2);
});
test('lock invalidates an in-flight session retrieval before any native call',async()=>{
 const f=setup();let release;f.client.auth.getSession=()=>new Promise(r=>release=r);
 const pending=f.provider.open({subject:'owner'});await f.provider.lock();
 release({data:{session:{user:{id:'owner'},access_token:'fixture-access'}}});
 await assert.rejects(pending,/unavailable/);assert.deepEqual(f.calls,['locked']);
});
test('no native plugin means no Creative capability',()=>{
 assert.equal(createCreativeSessionProvider({plugin:null}),null);
});
