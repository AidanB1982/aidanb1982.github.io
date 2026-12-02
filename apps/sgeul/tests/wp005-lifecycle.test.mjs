import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createChromeIdle} from '../src/chrome-idle.js';
import {integrateReader} from '../scripts/display-integration.mjs';
import {integrateTypography} from '../scripts/typography-integration.mjs';
import {integrateRefresh} from '../scripts/refresh-integration.mjs';
import {integrateLifecycle} from '../scripts/lifecycle-integration.mjs';
function clock(){let now=0,id=0,scheduled=0;const jobs=new Map();return {now:()=>now,schedule(fn,ms){scheduled++;jobs.set(++id,{fn,at:now+ms});return id;},cancel:id=>jobs.delete(id),advance(ms){now+=ms;for(const [key,job] of [...jobs])if(job.at<=now){jobs.delete(key);job.fn();}},get count(){return scheduled},get active(){return jobs.size},get callback(){return jobs.values().next().value?.fn}}}
test('100 rapid pointer events coalesce to one initial cosmetic timer',()=>{const c=clock();let quiet=0;const idle=createChromeIdle({...c,enabled:()=>true,quiet:()=>quiet++});for(let i=0;i<100;i++){idle.touch();c.advance(10);}assert.equal(c.count,1);c.advance(3000);assert.equal(quiet,0);assert.equal(c.count,2);c.advance(990);assert.equal(quiet,1);assert.equal(c.active,0);});
test('suspension and close cancel pending work; stale callbacks cannot affect new book',()=>{const c=clock();let active=true,quiet=0;const idle=createChromeIdle({...c,enabled:()=>active,quiet:()=>quiet++});idle.touch();const stale=c.callback;active=false;idle.stop();assert.equal(c.active,0);idle.touch();assert.equal(c.active,0);active=true;idle.touch();stale();assert.equal(c.active,1);c.advance(4000);assert.equal(quiet,1);});
test('E-Ink/hidden state never arms a cosmetic timer and existing security checks survive',()=>{const c=clock();const idle=createChromeIdle({...c,enabled:()=>false,quiet:assert.fail});idle.touch();assert.equal(c.count,0);const src=integrateRefresh(integrateTypography(integrateReader(fs.readFileSync(new URL('../../../js/BP-reading.js',import.meta.url),'utf8'))));const out=integrateLifecycle(src);const tail=s=>s.slice(s.indexOf('setInterval(()=>{\n  if(navigator.onLine||!activeUser)return;'));assert.ok(tail(src).length>1000);assert.equal(tail(out),tail(src));assert.match(out,/visibilitychange.*chromeIdle.stop/);assert.match(out,/function closeBook\(\)[\s\S]*?chromeIdle.stop\(\)/);});
