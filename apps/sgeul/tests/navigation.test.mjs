import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { officialExternalURL, openExternalWith } from '../src/external-links.js';
import { projectPublicExcerpt } from '../scripts/public-excerpt.mjs';
const app = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(app, 'dist');
const read = p => readFile(path.join(app, p), 'utf8');
test('fixed external navigation denies credentials, non-HTTPS, private routes and unknown checkout targets', () => {
  for (const bad of ['javascript:alert(1)', 'https://user:pass@blackwoodpublishing.co.uk/pages/contact.html', 'http://blackwoodpublishing.co.uk/pages/contact.html', 'https://blackwoodpublishing.co.uk:444/pages/contact.html', 'https://studio.sgeul.net/', 'https://blackwoodpublishing.co.uk/account/private-studio/', 'https://blackwoodpublishing.co.uk/pages/contact.html?redirect=anything', 'https://vmbd0z-c6.myshopify.com/checkout', 'https://vmbd0z-c6.myshopify.com/cart/123:2', 'https://evil.example/']) assert.equal(officialExternalURL(bad), null, bad);
  for (const good of ['https://blackwoodpublishing.co.uk/pages/members.html?reset-password=1', 'https://blackwoodpublishing.co.uk/pages/privacy-policy.html#sgeul-author-induction-privacy','https://blackwoodpublishing.co.uk/pages/contact.html','https://www.openstreetmap.org/copyright','https://mybook.to/DrownedFjord','https://amzn.eu/d/0iArX1Pv','https://vmbd0z-c6.myshopify.com/cart/123:1']) assert.equal(officialExternalURL(good), good);
});
test('approved links use native Browser or isolated browser fallback; denied URLs never launch', async () => {
  const url = 'https://blackwoodpublishing.co.uk/pages/contact.html', calls=[];
  const hooks = {native:true,browser:async options=>calls.push(options),windowOpen:(...args)=>calls.push(args)};
  await openExternalWith(url,hooks);await openExternalWith(url,{...hooks,native:false});
  await assert.rejects(openExternalWith('https://studio.sgeul.net/',hooks));
  assert.deepEqual(calls,[{url},[url,'_blank','noopener,noreferrer']]);
});
test('public excerpt projection removes broken web-shell references but preserves manuscript and offline reading source',async()=>{
  for(const page of ['pages/gatestein-log.html','pages/the-third-night.html']){
    const source=await read('../../'+page),projected=projectPublicExcerpt(page,source);
    assert.equal(await read('dist/'+page),projected);
    const manuscript=s=>s.match(/<article\s[\s\S]*?<\/article>/)?.[0];
    assert.equal(manuscript(projected),manuscript(source).replace('href="/pages/recovered-files.html"','href="/index.html"').replace('Return to Recovered Files','Return to Sgeul').replace(/href="(https:\/\/(?:mybook\.to|amzn\.eu)[^"]+)"/,'href="$1" data-public-external'));
    assert.doesNotMatch(projected,/\/js\/(?:header|analytics-consent)\.js|\/css\/(?:header|styles|site-polish)\.css|href="\/pages\/recovered-files\.html"/);
    assert.match(projected,/href="\/index\.html"/);assert.match(projected,/src="\/public-excerpt\.js"/);
    assert.throws(()=>projectPublicExcerpt(page,source.replace('/css/header.css','/css/unknown.css')));
  }
});
test('all packaged HTML references resolve locally or use the exact approved external links',async()=>{
  const walk=async dir=>{const result=[];for(const f of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,f.name);if(f.isDirectory())result.push(...await walk(file));else if(f.name.endsWith('.html'))result.push(file);}return result};
  for(const file of await walk(dist)){
    const html=await readFile(file,'utf8');
    for(const m of html.matchAll(/\b(href|src|data-external)=["']([^"']+)["']/g)){
      const [,attr,value]=m;if(value.startsWith('#')){assert(html.includes('id="'+value.slice(1)+'"'),`${file}: missing anchor ${value}`);continue}
      if(/^https?:/i.test(value)){assert.notEqual(attr,'src','Remote executable/resource reference');assert.equal(officialExternalURL(value),value,`${file}: unexpected external destination`);continue}
      assert(!value.startsWith('//')&&!/^[a-z][a-z\d+.-]*:/i.test(value),`${file}: unsafe URL ${value}`);
      const pathname=new URL(value,'https://localhost/'+path.relative(dist,file).split(path.sep).join('/')).pathname;
      const target=path.resolve(dist,'.'+decodeURIComponent(pathname));assert(target.startsWith(dist+path.sep));assert((await stat(target)).isFile(),`${file}: ${value}`);
    }
  }
});
