// Two synthetic builds only. No production build, native sync, or network calls.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readdirSync, readFileSync, lstatSync, rmSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const app=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
assert.equal(process.env.SGEUL_WP002_SYNTHETIC,'1');
assert.equal(existsSync(path.join(app,'dist')),false);
const root=mkdtempSync(path.join(tmpdir(),'sgeul-wp007-repro-'));
function manifest(dir,relative=''){
 const result={};for(const name of readdirSync(path.join(dir,relative)).sort()){
  const key=path.join(relative,name),file=path.join(dir,key),st=lstatSync(file);
  assert.ok(!st.isSymbolicLink(),'Unexpected fixture symlink');
  if(st.isDirectory())Object.assign(result,manifest(dir,key));else{assert.ok(st.isFile());result[key]=createHash('sha256').update(readFileSync(file)).digest('hex');}
 }return result;
}
function build(){
 const p=spawnSync(process.execPath,['scripts/build.mjs','--wp002-fixture'],{cwd:app,env:{...process.env,TMPDIR:root},encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});
 if(p.status!==0){console.error('[WP007 diagnostic] synthetic build exit '+(Number.isInteger(p.status)?p.status:'unavailable'));assert.equal(p.status,0,'Synthetic build failed');}
 const lines=p.stdout.match(/^WP002_FIXTURE_DIR=.+$/gm)||[];assert.equal(lines.length,1);
 const dir=lines[0].split('=')[1].trim();assert.equal(path.dirname(dir),root);assert.ok(path.basename(dir).startsWith('sgeul-wp002-fixture-'));
 assert.ok(existsSync(path.join(dir,'WP002-SYNTHETIC-ONLY')));assert.equal(JSON.parse(readFileSync(path.join(dir,'build-info.json'))).syntheticOnly,true);
 return manifest(dir);
}
try{const a=build(),b=build();
 const mismatch=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(key=>a[key]!==b[key]).sort();
 for(const key of mismatch.slice(0,20)){
  // Only relative fixture filenames and digests, never file contents or absolute paths.
  if(/^[A-Za-z0-9_./ -]{1,160}$/.test(key)&&!key.split('/').includes('..'))console.error('[WP007 diagnostic] reproducibility mismatch '+key+' '+(a[key]||'missing')+' '+(b[key]||'missing'));
 }
 assert.equal(mismatch.length,0,'Synthetic build manifests differ');assert.equal(existsSync(path.join(app,'dist')),false);console.log('PASS WP007 synthetic reproducibility '+Object.keys(a).length+' files '+createHash('sha256').update(JSON.stringify(a)).digest('hex'));}finally{rmSync(root,{recursive:true,force:true});}
