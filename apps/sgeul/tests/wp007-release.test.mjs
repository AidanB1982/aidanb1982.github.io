import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {integrateReader} from '../scripts/display-integration.mjs';
import {integrateTypography} from '../scripts/typography-integration.mjs';
import {integrateRefresh} from '../scripts/refresh-integration.mjs';
import {integrateLifecycle} from '../scripts/lifecycle-integration.mjs';
import {integrateAccessibility} from '../scripts/accessibility-integration.mjs';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
test('cumulative transforms preserve snapshot and mandatory security tail',()=>{
 const raw=read('../../../js/BP-reading.js');const wp3=integrateTypography(integrateReader(raw));
 const final=integrateAccessibility(integrateLifecycle(integrateRefresh(wp3)));
 for(const [a,b] of [['function snapshot()','let statusTimer;'],['setInterval(()=>{\n  if(navigator.onLine||!activeUser)return;','await initialise();']]){
  assert.ok(wp3.includes(a)&&wp3.includes(b));assert.equal(final.slice(final.indexOf(a),final.indexOf(b)),wp3.slice(wp3.indexOf(a),wp3.indexOf(b)));
 }
 assert.match(final,/wp003Reflow\.cancel\(\)/);assert.match(final,/chromeIdle\.stop\(\)/);assert.match(final,/if\(wp003Reflow\.pending\)return;/);
});
test('release identity and native local-only configuration remain fixed',()=>{
 const pkg=JSON.parse(read('../package.json')),lock=JSON.parse(read('../package-lock.json')),cap=JSON.parse(read('../capacitor.config.json'));
 assert.equal(pkg.version,'0.2.4');assert.equal(lock.version,pkg.version);assert.equal(lock.packages[''].version,pkg.version);
 assert.equal(cap.appId,'uk.co.blackwoodpublishing.sgeul');assert.equal(cap.webDir,'dist');assert.equal(cap.server.url,undefined);assert.equal(cap.android.allowMixedContent,false);
 assert.match(read('../android/app/build.gradle'),/versionCode\s+10\b/);assert.match(read('../android/app/build.gradle'),/versionName\s+"0\.2\.4"/);
 assert.match(read('../android/app/src/main/AndroidManifest.xml'),/android:allowBackup="false"/);
 for(const [name,version] of Object.entries({...pkg.dependencies,...pkg.devDependencies}))assert.equal(lock.packages['node_modules/'+name].version,version);
});
test('synthetic build and browser gates remain explicit',()=>{
 const build=read('../scripts/build.mjs'),browser=read('./wp002-browser.cjs');
 assert.match(build,/fixture && process\.env\.SGEUL_WP002_SYNTHETIC !== "1"/);assert.match(build,/fixture \? await mkdtemp/);assert.match(build,/assertSyntheticBundle\(await readFile/);
 assert.match(browser,/serviceWorkers:'block'/);assert.match(browser,/routeWebSocket\('\*\*\/\*',ws=>ws\.close\(\)\)/);assert.match(browser,/assert\.deepEqual\(errors,\[\]\)/);assert.match(browser,/assert\.equal\(denied,0/);
});

test('complete reader integration is invariant to Windows CRLF checkouts and still rejects changed anchors',()=>{
 const raw=read('../../../js/BP-reading.js').replace(/\r\n/g,'\n');
 const transform=s=>integrateAccessibility(integrateLifecycle(integrateRefresh(integrateTypography(integrateReader(s)))));
 assert.equal(transform(raw.replace(/\n/g,'\r\n')),transform(raw));
 assert.throws(()=>transform(raw.replace('clearTimeout(chromeTimer);\n  chromeTimer = setTimeout','clearTimeout(chromeTimer);\n  chromeTimer=setTimeout').replace(/\n/g,'\r\n')),/anchor mismatch/);
});
