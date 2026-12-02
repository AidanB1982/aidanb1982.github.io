import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {integrateReader} from '../scripts/display-integration.mjs';
import {integrateTypography} from '../scripts/typography-integration.mjs';
import {integrateRefresh} from '../scripts/refresh-integration.mjs';
const source=integrateTypography(integrateReader(fs.readFileSync(new URL('../../../js/BP-reading.js',import.meta.url),'utf8')));
const output=integrateRefresh(source);
test('refresh integration leaves navigation and security tail unchanged',()=>{
 for(const [a,b] of [['async function changePage','function closeBook'],['setInterval(()=>{\n  if(navigator.onLine||!activeUser)return;','await initialise();']]){
  assert.ok(source.includes(a)&&source.includes(b));assert.equal(output.slice(output.indexOf(a),output.indexOf(b)),source.slice(source.indexOf(a),source.indexOf(b)));
 }
});
test('clean page overlay makes no DOM writes; dirty overlay is reset',()=>{
 let writes=0,dirty=false,hidden=true,style=false,snapshot=false,cancel=0;
 const overlay={get hidden(){return hidden},set hidden(v){hidden=v;writes++},matches:()=>dirty,classList:{remove(){dirty=false;writes++}},hasAttribute:()=>style,removeAttribute(){style=false;writes++}};
 const sheet={hasAttribute:()=>false,removeAttribute(){writes++},querySelector:()=>snapshot?{remove(){snapshot=false;writes++}}:null};
 const fn=output.slice(output.indexOf('function resetPageTurn()'),output.indexOf('// Copy the outgoing page'));
 const ctx=vm.createContext({getPageTurnElements:()=>({overlay,sheet}),state:{gesture:{}},turnAnimation:null});vm.runInContext(fn,ctx);
 vm.runInContext('resetPageTurn()',ctx);assert.equal(writes,0);
 dirty=true;hidden=false;style=true;snapshot=true;ctx.turnAnimation={cancel(){cancel++}};vm.runInContext('resetPageTurn()',ctx);assert.equal(writes,4);assert.equal(cancel,1);assert.equal(ctx.state.gesture,null);
 vm.runInContext('resetPageTurn()',ctx);assert.equal(writes,4);
});
