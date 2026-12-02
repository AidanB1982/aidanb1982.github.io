import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {integrateReader,integrateShell,integrateHtml,syntheticSource,assertSyntheticBundle} from '../scripts/display-integration.mjs';
const read = relative => readFileSync(new URL(relative,import.meta.url),'utf8');
test('actual shared reader adapter retains reading snapshots and security-sensitive code',()=>{
  const source=read('../../../js/BP-reading.js');
  const output=integrateReader(source);
  const snapshot = text=>text.slice(text.indexOf('function snapshot()'),text.indexOf('let statusTimer;'));
  assert.equal(snapshot(output),snapshot(source));
  const securityTail = text=>text.slice(text.indexOf('setInterval(()=>{\n  if(navigator.onLine||!activeUser)return;'),text.indexOf('await initialise();'));
  // The added mode binding occurs at the tail only, after existing initialisation function.
  assert.ok(securityTail(output).startsWith(securityTail(source)));
  for(const anchor of ['async function fetchProtectedEpub','async function verifyBPReadingUser','async function saveOfflineBook','async function initialiseOffline','supabase.auth.onAuthStateChange']) assert.ok(output.includes(anchor));
  assert.equal((output.match(/window\.sgeulDisplay\.instant\(/g)||[]).length,4);
  assert.match(output,/if\(pageTurnActive&&!window\.sgeulDisplay\.eink\)queuedTurn=direction;/);
  assert.match(output,/function refreshDisplayMode\(\)/);
  const mode = output.slice(output.indexOf('function refreshDisplayMode()'),output.indexOf('await initialise();'));
  assert.doesNotMatch(mode,/saveState\(|\.display\(|\.resize\(|state\.position\s*=/);
});
test('actual shell and both HTML files integrate without changing source files',()=>{
  const shell=read('../src/app.js'),shared=read('../../../pages/bp-reading.html'),html=read('../src/index.html');
  assert.match(integrateShell(shell),/sgeulDisplay\.atmosphere/);
  for(const source of [html,shared]) {
    assert.doesNotMatch(source,/display-mode\.js|eink\.css/);
    assert.match(integrateHtml(source),/display-mode\.js/);
  }
});
test('actual backend literals are replaced only in synthetic source',()=>{
  const sources=[read('../src/client.js'),read('../src/shop.js'),read('../../../js/BP-reading.js'),read('../src/app.js')];
  const output=sources.map(syntheticSource).join('\n');
  assert.doesNotThrow(()=>assertSyntheticBundle(output,sources));
  assert.throws(()=>assertSyntheticBundle(output+sources[0],sources),/unexpected backend/);
});
