import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { integrateReader, integrateShell, integrateHtml, syntheticSource, assertSyntheticBundle, replaceExactly } from '../scripts/display-integration.mjs';
const script = readFileSync(new URL('../src/display-mode.js', import.meta.url), 'utf8');
const key = 'sgeul-device-display-mode-v1';
function boot(value, fail = false) {
  const records = new Map(value === undefined ? [] : [[key, value]]);
  const window = {}, document = { documentElement: { dataset: {} } };
  const localStorage = { getItem: k => { if (fail) throw Error(); return records.get(k); }, setItem: (k,v) => { if (fail) throw Error(); records.set(k,v); } };
  vm.runInNewContext(script,{window,document,localStorage});
  return { mode:window.sgeulDisplay, root:document.documentElement, records };
}
test('standard default and invalid storage fallback', () => {
  for (const initial of [undefined,'standard','invalid','EINK','null']) {
    const {mode,root}=boot(initial); assert.equal(mode.mode,'standard'); assert.equal(root.dataset.sgeulDisplay,'standard');
    assert.equal(mode.set('invalid'),false);
  }
});
test('selection persists and restores across documents',()=>{
  const {mode,records,root}=boot(); const notifications=[]; const stop=mode.subscribe(v=>notifications.push(v));
  assert.equal(mode.set('eink'),true); assert.equal(root.dataset.sgeulDisplay,'eink');
  assert.equal(boot(records.get(key)).mode.mode,'eink');
  mode.set('eink'); mode.set('standard'); stop(); mode.set('eink');
  assert.deepEqual(notifications,['eink','standard']); assert.deepEqual([...records.keys()],[key]);
});
test('storage exceptions retain safe default and page-local operation',()=>{
  const {mode,records}=boot('eink',true); assert.equal(mode.mode,'standard'); mode.set('eink'); assert.equal(mode.mode,'eink'); assert.equal(records.get(key),'eink');
});
test('effective theme and motion restore without modifying saved preferences',()=>{
  const {mode}=boot(); assert.equal(mode.effectiveTheme('night'),'night'); assert.equal(mode.instant('gentle',false),false);
  mode.set('eink'); assert.equal(mode.effectiveTheme('night'),'day'); assert.equal(mode.instant('gentle',false),true);
  mode.set('standard'); assert.equal(mode.effectiveTheme('night'),'night'); assert.equal(mode.instant('gentle',false),false);
  assert.equal(mode.instant('instant',false),true); assert.equal(mode.instant('gentle',true),true);
});
test('atmosphere never starts in eink; switching destroys and restores it',()=>{
  const {mode}=boot('eink'); let starts=0,stops=0,refresh=0;
  const instance=mode.atmosphere(()=>{starts++;return {destroy(){stops++},refresh(){refresh++}}},{});
  assert.equal(starts,0); mode.set('standard'); assert.equal(starts,1); instance.refresh(); assert.equal(refresh,1);
  mode.set('eink'); assert.equal(stops,1); mode.set('standard'); assert.equal(starts,2); instance.destroy(); assert.equal(stops,2); mode.set('eink'); mode.set('standard'); assert.equal(starts,2);
});
test('fixture substitutions and bundle guard reject original endpoint/key',()=>{
  const source='const url="https://fixture-project.supabase.co"; const key="sb_publishable_fixture_dummy"; const auth="sb-fixture-project-auth-token";';
  const clean=syntheticSource(source); assert.match(clean,/https:\/\/wp002-api.invalid/); assert.doesNotThrow(()=>assertSyntheticBundle(clean,[source]));
  assert.throws(()=>assertSyntheticBundle(clean+source,[source]),/unexpected backend/); assert.throws(()=>assertSyntheticBundle('',[source]));
});
test('exact transforms fail closed on changed integration anchors',()=>{
  assert.throws(()=>replaceExactly('aa','a','b')); assert.throws(()=>integrateReader('')); assert.throws(()=>integrateShell(''));
  const html=integrateHtml('<html><head></head></html>'); assert.match(html,/display-mode\.js/); assert.match(html,/eink\.css/);
});

test('fixture guard denies unactivated and unexpected destinations; forces redirect error',async()=>{
  const guard=readFileSync(new URL('./wp002-fixture-network.js',import.meta.url),'utf8');
  const calls=[];
  const create=(active)=>{
    const window={__SGEUL_WP002_SYNTHETIC_TEST__:active,fetch:async(input,init)=>{calls.push([input,init.redirect]);return true;}};
    function XHR(){} XHR.prototype.open=function(method,url){calls.push([method,url]);};
    const location={origin:'https://wp002-app.invalid',href:'https://wp002-app.invalid/index.html'};
    vm.runInNewContext(guard,{window,location,URL,Request,XMLHttpRequest:XHR,document:{addEventListener(){}}});
    return {window,XHR};
  };
  const inactive=create(false);await assert.rejects(inactive.window.fetch('/index.html'));assert.throws(()=>new inactive.XHR().open('GET','/index.html'));
  const active=create(true);await assert.rejects(active.window.fetch('https://unexpected.invalid'));assert.throws(()=>new active.XHR().open('GET','https://unexpected.invalid'));
  await active.window.fetch('https://wp002-api.invalid/auth/v1/user',{redirect:'follow'});
  assert.deepEqual(calls,[['https://wp002-api.invalid/auth/v1/user','error']]);assert.throws(()=>active.window.WebSocket());
});
