import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {verifySyncedAssets} from '../scripts/verify-synced-assets.mjs';
async function fixture(fn){const root=await mkdtemp(path.join(tmpdir(),'sgeul-asset-'));try{const dist=path.join(root,'dist'),native=path.join(root,'native');await mkdir(dist);await mkdir(native);for(const dir of [dist,native])await writeFile(path.join(dir,'index.html'),'fixture');await fn(dist,native);}finally{await rm(root,{recursive:true,force:true});}}
test('post-sync verifies exact content plus the two empty Capacitor bridge placeholders',()=>fixture(async(d,n)=>{await writeFile(path.join(n,'cordova.js'),'');await writeFile(path.join(n,'cordova_plugins.js'),'');assert.deepEqual(await verifySyncedAssets(d,n),{distAssets:1,nativeAssets:3});}));
test('post-sync rejects altered content, additional scripts and nonempty placeholders',()=>fixture(async(d,n)=>{await writeFile(path.join(n,'index.html'),'changed');await assert.rejects(verifySyncedAssets(d,n),/changed asset/);await writeFile(path.join(n,'index.html'),'fixture');await writeFile(path.join(n,'cordova.js'),'changed');await assert.rejects(verifySyncedAssets(d,n),/Unexpected native asset/);await rm(path.join(n,'cordova.js'));await writeFile(path.join(n,'unknown.js'),'');await assert.rejects(verifySyncedAssets(d,n),/Unexpected native asset/);}));
test('post-sync rejects synthetic release output',()=>fixture(async(d,n)=>{await writeFile(path.join(d,'WP002-SYNTHETIC-ONLY'),'');await assert.rejects(verifySyncedAssets(d,n),/synthetic release inventory/);}));
