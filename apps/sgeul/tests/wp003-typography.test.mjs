import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readFileSync} from 'node:fs';
import {marginKey,normalMargin,readMargin,writeMargin,normalFontSize,typographyDefaults,validCfi,containsCfi,createReflow,waitForRelocation} from '../src/typography.js';
import {integrateReader} from '../scripts/display-integration.mjs';
import {integrateTypography,integrateTypographyHtml} from '../scripts/typography-integration.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const cfi=n=>`epubcfi(/6/2!/4/2:${n})`;
const cmp=(a,b)=>Number(a.match(/:(\d+)\)$/)[1])-Number(b.match(/:(\d+)\)$/)[1]);
const range=(a,b)=>({start:{cfi:cfi(a)},end:{cfi:cfi(b)}});
const includes=(loc,anchor)=>containsCfi(loc,anchor,cmp);
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const flush=()=>new Promise(r=>setImmediate(r));
function manualClock(){let i=0;const jobs=new Map();return {schedule(fn){jobs.set(++i,fn);return i;},unschedule(id){jobs.delete(id);},get size(){return jobs.size;},fire(){const [id,fn]=jobs.entries().next().value;jobs.delete(id);return fn();}};}

test('margin defaults, invalid values, persistence and storage failure',()=>{
  const values=new Map();const storage=()=>({getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)});
  assert.equal(readMargin(storage),'comfortable');
  for(const x of [null,'wide ',{},'__proto__',undefined])assert.equal(normalMargin(x),'comfortable');
  assert.equal(writeMargin(storage,'wide'),true);assert.equal(readMargin(storage),'wide');assert.deepEqual([...values.keys()],[marginKey]);
  assert.equal(writeMargin(storage,'bogus'),true);assert.equal(readMargin(storage),'comfortable');
  const fail=()=>{throw Error('storage unavailable');};assert.equal(readMargin(fail),'comfortable');assert.equal(writeMargin(fail,'wide'),false);
});
test('existing typography defaults and bounded sizes',()=>{
  assert.deepEqual(typographyDefaults,{font:'literary',spacing:'1.7',width:'760',alignment:'left',fontSize:19});
  for(const x of [NaN,Infinity,'30',null,undefined])assert.equal(normalFontSize(x),19);
  assert.equal(normalFontSize(-1),15);assert.equal(normalFontSize(90),30);assert.equal(normalFontSize(22),22);
});
test('CFI validation and visible range inclusion, not page-number equality',()=>{
  assert.equal(validCfi(cfi(10)),true);for(const x of [null,'epubcfi(','epubcfi('+ 'x'.repeat(8192)+')'])assert.equal(validCfi(x),false);
  assert.ok(includes(range(4,12),cfi(10)));assert.ok(includes(range(10,12),cfi(10)));assert.ok(!includes(range(11,20),cfi(10)));assert.ok(!includes({},cfi(10)));assert.ok(!containsCfi(range(1,20),cfi(10),()=>{throw Error();}));
});
test('rapid requests coalesce; second transaction waits for first',async()=>{
  const clock=manualClock(),gate=deferred(),runs=[];let idle=0;
  const worker=createReflow({...clock,ready:()=>true,onError:assert.fail,onIdle:()=>idle++,run:async valid=>{runs.push(valid);if(runs.length===1)await gate.promise;}});
  worker.request();worker.request();worker.request();assert.equal(clock.size,1);
  const first=clock.fire();assert.equal(runs.length,1);worker.request();worker.request();assert.equal(clock.size,0);
  gate.resolve();await first;assert.equal(clock.size,1);await clock.fire();assert.equal(runs.length,2);assert.equal(worker.pending,false);assert.equal(idle,1);
});
test('worker waits for existing navigation, bounds readiness wait',async()=>{
  const clock=manualClock();let ready=false,runs=0,errors=0;
  const worker=createReflow({...clock,ready:()=>ready,run:async()=>{runs++;},onError:()=>errors++,maxWait:2});
  worker.request();await clock.fire();assert.equal(runs,0);ready=true;await clock.fire();assert.equal(runs,1);
  ready=false;worker.request();await clock.fire();await clock.fire();assert.equal(errors,1);assert.equal(worker.pending,false);assert.equal(clock.size,0);
});
test('cancelled old book cannot unlock or complete a new book transaction',async()=>{
  const clock=manualClock(),one=deferred(),two=deferred(),valids=[];
  const worker=createReflow({...clock,ready:()=>true,onError:assert.fail,run:async valid=>{valids.push(valid);await (valids.length===1?one.promise:two.promise);}});
  worker.request();const old=clock.fire();worker.cancel();assert.equal(valids[0](),false);
  worker.request();const fresh=clock.fire();assert.equal(valids[1](),true);one.resolve();await old;assert.equal(worker.pending,true);assert.equal(valids[1](),true);two.resolve();await fresh;assert.equal(worker.pending,false);
});
test('relocation ignores wrong ranges and waits for completed action',async()=>{
  const rendition=new EventEmitter(),abort=new AbortController(),gate=deferred();let complete=false;
  const result=waitForRelocation(rendition,cfi(10),includes,()=>gate.promise,abort.signal).then(x=>{complete=true;return x;});
  rendition.emit('relocated',range(20,30));await flush();assert.equal(complete,false);
  rendition.emit('relocated',range(1,12));await flush();assert.equal(complete,false);gate.resolve();assert.deepEqual(await result,range(1,12));assert.equal(rendition.listenerCount('relocated'),0);
});
test('relocation cancellation, display error and timeout clean listeners',async()=>{
  const rendition=new EventEmitter(),abort=new AbortController();
  const cancelled=waitForRelocation(rendition,cfi(10),includes,()=>new Promise(()=>{}),abort.signal);abort.abort();await assert.rejects(cancelled,/cancelled/);assert.equal(rendition.listenerCount('relocated'),0);
  await assert.rejects(waitForRelocation(rendition,cfi(10),includes,()=>Promise.reject(Error('display')),new AbortController().signal),/display/);assert.equal(rendition.listenerCount('relocated'),0);
  await assert.rejects(waitForRelocation(rendition,cfi(10),includes,()=>{},new AbortController().signal,5),/timed out/);assert.equal(rendition.listenerCount('relocated'),0);
});
test('actual accepted reader anchors, snapshot schema and access checks retained',()=>{
  const original=read('../../../js/BP-reading.js'),wp002=integrateReader(original),wp003=integrateTypography(wp002);
  const section=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
  assert.equal(section(wp003,'function snapshot()','function saveState()'),section(wp002,'function snapshot()','function saveState()'));
  assert.equal(section(wp003,'setInterval(()=>{\n  if(navigator.onLine||!activeUser)return;','window.sgeulDisplay.mount'),section(wp002,'setInterval(()=>{\n  if(navigator.onLine||!activeUser)return;','window.sgeulDisplay.mount'));
  for(const [a,b] of [['async function verifyBPReadingUser','async function fetchProtectedEpub'],['async function fetchProtectedEpub','function registerThemes'],['async function saveOfflineBook','const supabase']]){
    assert.ok(wp002.includes(a)&&wp002.includes(b));assert.equal(section(wp003,a,b),section(wp002,a,b));
  }
  assert.equal((wp003.match(/window\.sgeulDisplay\.instant\(/g)||[]).length,4);
  assert.doesNotMatch(wp003,/node\.style\.setProperty\('font-family',fontFamilies/);
  assert.match(wp003,/if\(wp003Reflowing\)return;\s*const payload = snapshot\(\)/);
  assert.match(wp003,/rendition\.resize\(width,height,anchor\)/);
  assert.match(wp003,/wp003Abort\?\.abort\(\)/);
  assert.throws(()=>integrateTypography(wp002.replace('function closeBook() {','function closeBook(){')),/anchor mismatch/);
});
test('Android-only controls added once, existing font and width controls retained',()=>{
  const html=read('../../../pages/bp-reading.html'),out=integrateTypographyHtml(html);
  for(const id of ['reader-margin','reader-typography-reset','reader-font','reader-spacing','reader-width','font-larger','font-smaller'])assert.equal(out.split(`id="${id}"`).length,2);
  assert.doesNotMatch(html,/reader-margin|reader-typography-reset/);assert.match(out,/Maximum content width/);
  assert.throws(()=>integrateTypographyHtml(''),/anchor mismatch/);
});
test('actual reset handler leaves mode, motion, place, bookmarks and annotations untouched',async()=>{
  const vm=await import('node:vm');
  const transformed=integrateTypography(integrateReader(read('../../../js/BP-reading.js')));
  const start=transformed.indexOf("$('reader-typography-reset').onclick="),end=transformed.indexOf("$('cancel-book-search').onclick",start);
  assert.ok(start>0&&end>start);
  const controls=new Map(),$=id=>{if(!controls.has(id))controls.set(id,{});return controls.get(id);};
  const state={fontSize:28,position:cfi(18),theme:'night',bookmarks:[cfi(3)]};const appearance={font:'clean',spacing:'1.9',width:'920',alignment:'justify',motion:'instant'};const annotations=[{quote:'fixture'}];let margin;
  vm.runInNewContext(transformed.slice(start,end),{$,state,appearance,annotations,typographyDefaults,wp003SetMargin:v=>{margin=v;}});
  $('reader-typography-reset').onclick();assert.equal(state.fontSize,19);assert.equal(state.position,cfi(18));assert.equal(state.theme,'night');assert.deepEqual(state.bookmarks,[cfi(3)]);assert.deepEqual(annotations,[{quote:'fixture'}]);assert.equal(appearance.motion,'instant');assert.equal(appearance.font,'literary');assert.equal(appearance.spacing,'1.7');assert.equal(appearance.width,'760');assert.equal(appearance.alignment,'left');assert.equal(margin,'comfortable');
});
