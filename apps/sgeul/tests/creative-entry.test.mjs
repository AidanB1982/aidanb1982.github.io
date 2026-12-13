import test from 'node:test';
import assert from 'node:assert/strict';
import {createCreativeEntry} from '../src/creative-entry.js';
const grant=subject=>({subject,creative:true,nativeVault:true});
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function setup(provider,lookupRole=async()=>true){let id='a',visible=false,busy=false;const entry=createCreativeEntry({provider,lookupRole,subject:()=>id,render:(v,b)=>{visible=v;busy=b}});return {entry,account:x=>{id=x},state:()=>({visible,busy})}}
test('no native provider or independent permission means no Creative access',async()=>{
 for(const provider of [null,{capability:async()=>({subject:'a',creative:false,nativeVault:true})},{capability:async()=>grant('other')},{capability:async()=>({subject:'a',creative:true,nativeVault:false})}]){
  const s=setup(provider);assert.equal(await s.entry.refresh(),false);assert.equal(await s.entry.open(),false);assert.equal(s.state().visible,false);
 }
});
test('stale capability after account change or signout cannot expose Creative',async()=>{
 const d=deferred(),s=setup({capability:()=>d.promise});const pending=s.entry.refresh();await new Promise(r=>setImmediate(r));s.account('b');s.entry.clear();d.resolve(grant('a'));assert.equal(await pending,false);assert.equal(s.state().visible,false);
});
test('recheck permission immediately before launch; revoked grants never open',async()=>{
 let n=0,opened=0;const s=setup({capability:async()=>++n===1?grant('a'):{subject:'a',creative:false},open:async()=>{opened++}});
 assert.equal(await s.entry.refresh(),true);assert.equal(await s.entry.open(),false);assert.equal(opened,0);assert.equal(s.state().visible,false);
});
test('native launch is single flight and signout locks and invalidates pending work',async()=>{
 const d=deferred();let opened=0,locked=0;const s=setup({capability:async()=>grant('a'),open:async()=>{opened++;return d.promise},lock:async()=>{locked++}});
 assert.equal(await s.entry.refresh(),true);const p=s.entry.open();await new Promise(r=>setImmediate(r));assert.equal(await s.entry.open(),false);assert.equal(opened,1);await s.entry.lock();s.account(null);d.resolve({opened:true});assert.equal(await p,false);assert.equal(locked,1);assert.equal(s.state().visible,false);
});
test('native success restores navigation, provider failure stays closed',async()=>{
 const s=setup({capability:async()=>grant('a'),open:async()=>({opened:true}),lock:async()=>{}});
 assert.equal(await s.entry.refresh(),true);assert.equal(await s.entry.open(),true);assert.deepEqual(s.state(),{visible:true,busy:false});
});

test('refresh cannot release a pending native launch or open twice',async()=>{
 const d=deferred();let opened=0;const s=setup({capability:async()=>grant('a'),open:async()=>{opened++;return d.promise},lock:async()=>{}});
 await s.entry.refresh();const p=s.entry.open();await new Promise(r=>setImmediate(r));await s.entry.refresh();
 assert.deepEqual(s.state(),{visible:true,busy:true});assert.equal(await s.entry.open(),false);assert.equal(opened,1);
 d.resolve({opened:true});assert.equal(await p,false);assert.deepEqual(s.state(),{visible:true,busy:false});
});

test('native capability never substitutes for a missing or revoked database role',async()=>{
 let checks=0,opened=0,allowed=false;
 const s=setup({capability:async()=>{checks++;return grant('a')},open:async()=>{opened++;return {opened:true}}},async()=>allowed);
 assert.equal(await s.entry.refresh(),false);
 assert.equal(checks,0);
 allowed=true;
 assert.equal(await s.entry.refresh(),true);
 allowed=false;
 assert.equal(await s.entry.open(),false);
 assert.equal(checks,1);assert.equal(opened,0);assert.equal(s.state().visible,false);
});
test('stale role response cannot trigger a native capability for another account',async()=>{
 const d=deferred();let calls=0;
 const s=setup({capability:async()=>{calls++;return grant('a')}},()=>d.promise);
 const pending=s.entry.refresh();s.account('b');s.entry.clear();
 d.resolve(true);assert.equal(await pending,false);assert.equal(calls,0);assert.equal(s.state().visible,false);
});
test('no role adapter fails closed',async()=>{
 let visible=true;
 const e=createCreativeEntry({provider:{capability:async()=>grant('a')},subject:()=> 'a',render:v=>{visible=v}});
 assert.equal(await e.refresh(),false);assert.equal(visible,false);
});
