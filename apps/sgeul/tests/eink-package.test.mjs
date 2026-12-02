import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('production bundle includes display controls in shell and reader, plus all five reader adapters',async()=>{
 const [shell,readerHtml,app,readerJs,mode,css,info]=await Promise.all(['dist/index.html','dist/pages/bp-reading.html','dist/app.js','dist/reader.js','dist/display-mode.js','dist/eink.css','dist/build-info.json'].map(read));
 for(const html of [shell,readerHtml]){assert.match(html,/src="\/display-mode\.js"/);assert.match(html,/href="\/eink\.css"/);assert.doesNotMatch(html,/wp002-fixture-network\.js/);}
 assert.match(shell,/id="indies"/);assert.match(app,/sgeulDisplay\.mount/);assert.match(readerJs,/sgeulDisplay\.instant/);assert.match(readerJs,/wp003Reflow/);assert.match(readerJs,/chromeIdle/);assert.match(readerHtml,/id="reader-typography-reset"/);assert.match(readerJs,/reader-typography-reset/);assert.match(readerJs,/addEventListener\(["']cancel["']/);
 assert.match(mode,/sgeul-device-display-mode-v1/);assert.match(css,/data-sgeul-display="eink"/);assert.equal(JSON.parse(info).syntheticOnly,undefined);
 assert.match(readerJs,/bp_arc_reading_catalogue/);assert.doesNotMatch(readerJs,/wp002-api\.invalid|bp-reading-create-checkout|bp-reading-reconcile-order/);
});
