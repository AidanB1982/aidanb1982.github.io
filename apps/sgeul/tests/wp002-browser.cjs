/* Explicit synthetic browser test: never run a normal production bundle here. */
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
if (process.env.SGEUL_WP002_SYNTHETIC !== '1') throw Error('Set SGEUL_WP002_SYNTHETIC=1 explicitly');
const { chromium } = require('playwright');
const JSZip = require('jszip');
const app = path.resolve(__dirname,'..');
const wp003=process.env.SGEUL_WP003_SYNTHETIC==='1' ? require('./wp003-browser-checks.cjs') : null;
const APP = 'https://wp002-app.invalid', API = 'https://wp002-api.invalid';
const modeKey = 'sgeul-device-display-mode-v1';
const user={id:'00000000-0000-4000-8000-000000000123',aud:'authenticated',role:'authenticated',email:'wp002@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const stateKey=`bp-reading:${user.id}:edition:41:v2`;
const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
const token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,exp:Math.floor(Date.now()/1000)+3600,aud:'authenticated'})+'.fixture';
const session={access_token:token,refresh_token:'synthetic-refresh',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user};
const cors={'Access-Control-Allow-Origin':APP,'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type, accept-profile, content-profile, prefer, x-supabase-api-version, range, range-unit','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Expose-Headers':'X-BP-ARC-Reference,X-BP-Offline-Until'};
const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' blob:; img-src 'self' blob: data:; font-src 'self' blob: data:; connect-src 'self' https://wp002-api.invalid blob: data:; frame-src 'self' blob: data:; object-src 'none'; form-action 'none'; worker-src 'none'";
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
async function fixtureEpub(){
  const zip=new JSZip(); zip.file('mimetype','application/epub+zip',{compression:'STORE'});
  zip.file('META-INF/container.xml','<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  zip.file('OEBPS/book.opf','<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:wp002:fixture</dc:identifier><dc:title>Fixture novel</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c"/></spine></package>');
  zip.file('OEBPS/nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="chapter.xhtml">Fixture chapter</a></li></ol></nav></body></html>');
  const paragraphs=Array.from({length:180},(_,i)=>`<p>Fixture paragraph ${i+1}. This invented reading text is long enough to exercise pagination and restore a stable location. Nothing here belongs to a real reader or published book.</p>`).join('');
  zip.file('OEBPS/chapter.xhtml',`<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Fixture chapter</title></head><body><h1>Fixture chapter</h1>${paragraphs}<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="red"/></svg></body></html>`);
  return zip.generateAsync({type:'nodebuffer'});
}
let stage='fixture build';
(async()=>{
  let browser,dir;
  try {
    const build=spawnSync(process.execPath,['scripts/build.mjs','--wp002-fixture'],{cwd:app,encoding:'utf8'});
    assert.equal(build.status,0,'Synthetic build failed; inspect build locally without sharing credentials');
    dir=/^WP002_FIXTURE_DIR=(.+)$/m.exec(build.stdout)?.[1]?.trim();
    assert.ok(dir && path.dirname(dir)===os.tmpdir() && path.basename(dir).startsWith('sgeul-wp002-fixture-'),'Fixture output must be disposable');
    assert.ok(fs.existsSync(path.join(dir,'WP002-SYNTHETIC-ONLY')));
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'build-info.json'))).syntheticOnly,true);
    stage='browser isolation setup';
    const baseEpub=await fixtureEpub();
    const epub=wp003 ? await wp003.extendFixture(baseEpub,JSZip) : baseEpub;
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,proxy:{server:'http://127.0.0.1:9'},args:['--disable-background-networking','--disable-component-update','--no-first-run','--no-default-browser-check']});
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
    assert.equal(typeof context.routeWebSocket,'function','Playwright with WebSocket routing is required');
    await context.routeWebSocket('**/*',ws=>ws.close());
    let denied=0,revoked=false,saves=0,opens=0,revision=0;
    const sync=[];
    await context.addInitScript(()=>{window.__SGEUL_WP002_SYNTHETIC_TEST__=true;Object.defineProperty(navigator,'onLine',{get:()=>sessionStorage.getItem('wp002-offline')!=='1'});});
    await context.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url()),method=request.method();
      const json=(value,status=200)=>route.fulfill({status,contentType:'application/json',headers:cors,body:JSON.stringify(value)});
      if(url.origin===APP && method==='GET'){
        const relative=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname);
        const file=path.resolve(dir,'.'+relative);
        if(!file.startsWith(dir+path.sep)) {denied++;return route.abort();}
        if(relative==='/favicon.ico') return route.fulfill({status:204});
        if(relative==='/data/public-bookshops.json')return route.fulfill({contentType:'application/json',body:JSON.stringify({shops:[
          {name:'Fixture Bookshop A',town:'Fixture Town',address:'1 Synthetic Road',lat:55.846,lng:-4.424,website:'https://fixture-shop.invalid'},
          {name:'Fixture Bookshop B',town:'Fixture Town',address:'2 Synthetic Road',lat:55.846,lng:-4.424},
          {name:'Fixture Bookshop C',town:'Other Fixture Town',address:'3 Synthetic Road',lat:55.953,lng:-3.188}
        ]})});
        if(!fs.existsSync(file)||!fs.statSync(file).isFile()) return route.fulfill({status:404,body:'Fixture asset unavailable'});
        return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream',headers:{'Content-Security-Policy':csp,'Cache-Control':'no-store'}});
      }
      if(url.origin!==API){denied++;return route.abort();}
      if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
      const p=url.pathname;
      if(p==='/auth/v1/token' && method==='POST')return json(session);
      if(p==='/auth/v1/user' && method==='GET')return json(user);
      if(p==='/auth/v1/logout' && method==='POST')return json({});
      if(p==='/rest/v1/member_profiles' && method==='GET')return json({is_admin:false});
      if(p==='/rest/v1/bp_reading_memberships' && method==='GET')return json(null);
      if(p==='/rest/v1/bp_reading_catalog' && method==='GET')return json([41,42].map(id=>({edition_id:id,book_id:'fixture-'+id,title:'Fixture '+id,author:'Synthetic Author',cover_url:'/assets/fixture-cover.svg'})));
      if(p==='/rest/v1/bp_reading_purchases' && method==='GET')return json([{book_id:'fixture-41',revoked_at:null}]);
      if(p==='/rest/v1/bp_reading_state' && method==='GET')return json(url.searchParams.get('select')==='payload,revision'?null:[]);
      if(p==='/rest/v1/rpc/bp_reading_can_read' && method==='POST')return json(request.postDataJSON().p_edition_id===41);
      if(p==='/rest/v1/rpc/bp_reading_save_state' && method==='POST'){sync.push(request.postDataJSON());return json(++revision);}
      if(p==='/rest/v1/rpc/bp_arc_reading_catalogue' && method==='POST')return json([{assignment_id:9,edition_id:41,book_id:'fixture-arc',title:'Fixture ARC',author:'Synthetic Author',cover_url:'/assets/fixture-cover.svg',can_read:true,terms_accepted:false}]);
      if(p==='/functions/v1/bp-reading-deliver-epub' && method==='POST'){
        const body=request.postDataJSON(); if(body.editionId!==41)return json({error:'Denied'},403);
        return route.fulfill({body:epub,contentType:'application/epub+zip',headers:{...cors,'X-BP-Offline-Until':new Date(Date.now()+86400000).toISOString()}});
      }
      if(p==='/functions/v1/bp-reading-arc' && method==='POST'){
        const body=request.postDataJSON(); if(body.assignmentId!==9||revoked)return json({error:'Denied'},403);
        if(body.action==='check')return json({eligible:true,offlineUntil:new Date(Date.now()+86400000).toISOString()});
        if(body.acceptedTerms!==true)return json({error:'Terms required'},403);
        if(body.action==='save')saves++;else opens++;
        return route.fulfill({body:epub,contentType:'application/epub+zip',headers:{...cors,'X-BP-ARC-Reference':'WP002-ARC-FIXTURE','X-BP-Offline-Until':new Date(Date.now()+86400000).toISOString()}});
      }
      denied++;return route.abort();
    });
    const page=await context.newPage();
    // WP002_D02_DOCUMENT_READY: do not poll a transient navigation document.
    const waitForReaderLibrary = async () => {
      await page.waitForURL(url => url.origin === APP && url.pathname === '/pages/bp-reading.html', {waitUntil:'domcontentloaded'});
      await page.waitForLoadState('domcontentloaded');
      const missing = await page.evaluate(() => ['library','reader','panel-appearance','page-turn-sheet','page-turn-overlay','type-preview','reader-access','book-grid','library-error'].filter(id => !document.getElementById(id)));
      assert.deepEqual(missing, [], 'Completed reader document lacks required DOM elements');
      console.log('PASS WP002 reader document contract');
      await page.waitForFunction(() => {const library=document.getElementById('library');return library !== null && !library.hidden;});
    };
 const errors=[]; page.on('pageerror',error=>{errors.push('Page error');if(wp003)wp003.reportError(error);});
    const openShelves=async()=>{for(const group of await page.locator('details.reading-collection').all())if(!await group.evaluate(el=>el.open))await group.locator('summary').click();};
    const snapshot=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'{}'),stateKey);
    const mode=()=>page.locator('html').getAttribute('data-sgeul-display');
    const select=where=>page.locator(where).getByRole('combobox',{name:'Display mode'});
    stage='shell preference, keyboard and sign-in';
    await page.goto(APP); await page.waitForFunction(()=>!document.getElementById('sign-in').hidden);
    assert.equal(await mode(),'standard'); await select('.masthead').focus(); await page.keyboard.press('ArrowDown'); assert.equal(await mode(),'eink');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),modeKey),'eink');
    await page.reload(); assert.equal(await mode(),'eink');
    await page.locator('[name=email]').fill(user.email);await page.locator('[name=password]').fill('synthetic-password-not-real');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.waitForFunction(()=>!document.getElementById('arc-entry').hidden);
    assert.equal(await page.locator('[data-reading-atmosphere]').count(),0);
    assert.equal(await page.locator('.auth-loading__mark img').evaluate(el=>getComputedStyle(el).animationName),'none');
    assert.equal(await page.locator('#home-status').textContent(),'');
    assert.equal(await page.locator('.app-nav button').count(),5);
    await page.getByRole('button',{name:'Authors',exact:true}).click();
    await page.locator('#authors').waitFor({state:'visible'});
    assert.equal(await page.locator('#authors #creative-author-space').count(),1);
    assert.equal(await page.locator('#creative-author-space').isVisible(),false);
    await page.getByRole('button',{name:'Home',exact:true}).click();
    stage='Indies offline map and premium shell';
    if(process.env.SGEUL_UI_PREVIEW_DIR){
      fs.mkdirSync(process.env.SGEUL_UI_PREVIEW_DIR,{recursive:true});
      await select('.masthead').selectOption('standard');
      await page.screenshot({path:path.join(process.env.SGEUL_UI_PREVIEW_DIR,'home-standard.png'),fullPage:true,animations:'disabled'});
    }
    await page.getByRole('button',{name:'Indies',exact:true}).click();
    await page.locator('#indies-count').filter({hasText:'1–3 of 3 listings'}).waitFor();
    await page.locator('#indies-map-panel summary').click();
    await page.locator('#indies-map .indies-reference-label').first().waitFor({state:'visible'});
    await page.locator('#indies-map .indies-land').first().waitFor({state:'visible'});
    await page.locator('#indies-map .indies-cluster').first().waitFor({state:'visible'});
    await page.locator('#indies-search').fill('Fixture Town');
    await page.getByRole('button',{name:'Find bookshops'}).click();
    await page.getByText('1–2 of 2 listings',{exact:true}).waitFor();
    const cluster=page.locator('#indies-map .indies-cluster');
    await cluster.waitFor({state:'visible'});
    // Coincident shops stay separately discoverable at maximum zoom.
    await cluster.click();await cluster.click();await cluster.click();
    await page.locator('#indies-map .leaflet-popup-content').getByText('Fixture Bookshop A',{exact:true}).waitFor();
    await page.locator('#indies-map .leaflet-popup-content').getByText('Fixture Bookshop B',{exact:true}).waitFor();
    await page.locator('#indies-reset').click();
    await page.getByText('1–3 of 3 listings',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Show Fixture Bookshop A on map',exact:true}).click();
    await page.locator('#indies-map .leaflet-popup-content').getByText('Fixture Bookshop A',{exact:true}).waitFor();
    const popupFits=()=>page.locator('#indies-map .leaflet-popup-content').evaluate(el=>{
      const map=el.closest('#indies-map'),heading=el.querySelector('.indies-popup-heading'),title=heading?.querySelector('h3');
      return !!title&&el.clientWidth>=Math.min(170,map.clientWidth-60)&&title.clientWidth>=el.clientWidth-24&&title.scrollWidth<=title.clientWidth+1&&el.getBoundingClientRect().width<=map.clientWidth-30;
    });
    assert.equal(await popupFits(),true,'Readable full-width map popup at 390px');
    await page.setViewportSize({width:320,height:720});
    await page.getByRole('button',{name:'Show Fixture Bookshop A on map',exact:true}).click();
    await page.locator('#indies-map .leaflet-popup-content').getByText('Fixture Bookshop A',{exact:true}).waitFor();
    assert.equal(await popupFits(),true,'Readable full-width map popup at 320px');
    await page.setViewportSize({width:390,height:844});
    await page.locator('#indies-overview').click();
    await page.locator('#indies-map .indies-reference-label').first().waitFor({state:'visible'});
    await page.setViewportSize({width:320,height:720});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'No horizontal overflow at 320px');
    await page.setViewportSize({width:390,height:844});
    if(process.env.SGEUL_UI_PREVIEW_DIR)await page.screenshot({path:path.join(process.env.SGEUL_UI_PREVIEW_DIR,'indies-standard.png'),fullPage:true,animations:'disabled'});
    await select('.masthead').selectOption('eink');
    assert.equal(await mode(),'eink');
    assert.equal(await page.locator('#indies-map').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
    if(process.env.SGEUL_UI_PREVIEW_DIR)await page.screenshot({path:path.join(process.env.SGEUL_UI_PREVIEW_DIR,'indies-eink.png'),fullPage:true,animations:'disabled'});
    await page.getByRole('button',{name:'Home',exact:true}).click();
    await page.getByRole('button',{name:'Indies',exact:true}).click();
    await page.locator('#indies-map .indies-land').first().waitFor({state:'visible'});
    await page.getByRole('button',{name:'Home',exact:true}).click();
    console.log('PASS Indies offline basemap, search, coincident shops, mode and reopening');
    if(wp003)await wp003.seedInvalid(page,stateKey);
    stage='library and purchase eligibility';
    await page.locator('a[href="/pages/bp-reading.html"]').click(); await waitForReaderLibrary(); await openShelves();
    assert.equal(await mode(),'eink'); assert.equal(await page.locator('[data-reading-atmosphere]').count(),0);
    const skip=page.locator('body > .skip-link');
    assert.equal(await skip.evaluate(el=>el.getBoundingClientRect().width<=1),true,'Skip link does not occupy reading layout');
    await skip.focus();
    assert.equal(await skip.evaluate(el=>el===document.activeElement&&el.getBoundingClientRect().width>1),true,'Keyboard skip link remains available');
    await skip.evaluate(el=>el.blur());
    assert.equal(await page.locator('.book-card[data-edition-id="42"] .open-book').textContent(),'Access required');
    await page.locator('.book-card[data-edition-id="41"] .open-book').click();
    await page.waitForFunction(()=>!document.getElementById('reader-menu-toggle').hidden,{},{timeout:30000});
    await page.evaluate(()=>{window.wp002Snapshots=0;const observer=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1&&(node.matches?.('.turn-page-snapshot')||node.querySelector?.('.turn-page-snapshot')))window.wp002Snapshots++;});observer.observe(document.getElementById('page-turn-sheet'),{childList:true,subtree:true});});
    stage='EPUB navigation and snapshot suppression';
    // Display completion can precede the renderer's asynchronous relocation event.
    // Require a genuinely persisted complete CFI and idle layout before navigation.
    await page.waitForFunction(key => {
      const value=JSON.parse(localStorage.getItem(key)||'{}').position;
      const viewer=document.getElementById('epub-viewer');
      return typeof value==='string' && /^epubcfi\(.+\)$/.test(value) &&
        viewer && !viewer.hasAttribute('aria-busy') && viewer.querySelector('iframe');
    },stateKey,{timeout:30000});
    const initial=(await snapshot()).position; assert.match(initial,/^epubcfi\(.+\)$/);
    await page.locator('#page-arrow-right').click(); await page.waitForFunction(({key,initial})=>JSON.parse(localStorage.getItem(key)).position!==initial,{key:stateKey,initial});
    const next=(await snapshot()).position; assert.notEqual(next,initial);
    await page.locator('#page-arrow-left').click(); await page.waitForFunction(({key,next})=>JSON.parse(localStorage.getItem(key)).position!==next,{key:stateKey,next});
    await page.waitForTimeout(150);
    assert.equal((await snapshot()).position,initial);
    await page.evaluate(()=>{const button=document.getElementById('page-arrow-right');button.click();button.click();});
    await page.waitForFunction(({key,initial})=>JSON.parse(localStorage.getItem(key)).position!==initial,{key:stateKey,initial});
    await page.waitForTimeout(250);assert.equal((await snapshot()).position,next,'Rapid duplicate input must not skip a page');
    await page.keyboard.press('PageUp');await page.waitForFunction(({key,next})=>JSON.parse(localStorage.getItem(key)).position!==next,{key:stateKey,next});
    await page.waitForTimeout(150);assert.equal((await snapshot()).position,initial);
    assert.equal(await page.evaluate(()=>window.wp002Snapshots),0);
    stage='mode restoration and CFI/sync isolation';
    await page.locator('#reader-menu-toggle').click(); await page.locator('#open-appearance').click();
    const before=await snapshot(); assert.equal(await page.locator('#reader-motion').isDisabled(),true);
    await select('#panel-appearance').selectOption('standard'); assert.equal(await mode(),'standard');
    assert.equal(await page.locator('#reader-motion').isEnabled(),true); assert.equal(await page.locator('#reader').getAttribute('data-theme'),before.theme);
    await select('#panel-appearance').selectOption('eink'); assert.equal(await page.locator('#reader').getAttribute('data-theme'),'day');
    await page.locator('#close-panel').click();
    // Give any relocation callback time to persist; mode switching must not move the CFI.
    await page.waitForTimeout(1500); const after=await snapshot(); assert.equal(after.position,before.position);assert.equal(after.theme,before.theme);assert.equal(after.appearance.motion,before.appearance.motion);
    assert.ok(!JSON.stringify(after).includes('sgeul-device-display-mode'));assert.ok(!JSON.stringify(after).includes('"eink"'));
    assert.ok(sync.length>0,'Expected a real bundled client sync attempt');assert.ok(sync.every(entry=>!JSON.stringify(entry).includes('"eink"')));
    if(wp003){stage='WP003 typography, reflow, viewports and chapter boundaries';await wp003.verify({page,snapshot,stateKey,mode,select,openShelves,sync,reportStage:value=>{stage='WP003 '+value;}});}
    stage='ARC consent, offline save, reopen and revocation';
    await page.goto(APP);await page.waitForFunction(()=>!document.getElementById('arc-entry').hidden);await page.locator('#arc-entry').click();await waitForReaderLibrary();await openShelves();
    for(const checkbox of await page.locator('.arc-reading-terms input').all())await checkbox.check();
    await page.getByRole('button',{name:'Save offline',exact:true}).click();await page.waitForFunction(()=>document.getElementById('reading-offline-status').textContent.includes('saved on this device'));assert.equal(saves,1);
    await page.evaluate(()=>sessionStorage.setItem('wp002-offline','1'));await page.goto(APP);await page.waitForFunction(()=>!document.getElementById('saved-books').hidden);await page.locator('#saved-book-list a').click();await waitForReaderLibrary();await openShelves();await page.getByRole('button',{name:'Read your ARC',exact:true}).click();await page.waitForFunction(()=>!document.getElementById('reader-menu-toggle').hidden,{},{timeout:30000});assert.equal(opens,0);assert.equal(await mode(),'eink');
    revoked=true;await page.evaluate(()=>{sessionStorage.removeItem('wp002-offline');window.dispatchEvent(new Event('online'));});await page.waitForFunction(()=>document.getElementById('library-error').textContent.includes('ARC access could not be verified'));
    stage='sign-out and network denial';
    await page.goto(APP);await page.getByRole('button',{name:'Account',exact:true}).click();await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.waitForFunction(()=>!document.getElementById('sign-in').hidden);
    assert.equal(await page.evaluate(()=>localStorage.getItem('bp-reading-offline-account-v1')),null);assert.equal(await page.evaluate(key=>localStorage.getItem(key),stateKey),null);assert.equal(await mode(),'eink');
    assert.equal(await page.evaluate(async()=>{try{await fetch('https://unexpected-wp002.invalid');return false;}catch{return true;}}),true);
    assert.deepEqual(errors,[]);assert.equal(denied,0,'Unexpected network destination or API operation was denied');
    const probe=await context.newPage();await assert.rejects(probe.goto('https://unexpected-wp002.invalid'));assert.equal(denied,1);await probe.close();
    console.log('PASS WP002 bundled synthetic browser: preference, keyboard, static loading, snapshot-free turns, CFI, standard restoration, sync isolation, entitlement denial, ARC offline/revocation and sign-out; unexpected network blocked.');
  } finally {
    if(browser)await browser.close();
    if(dir&&path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('sgeul-wp002-fixture-')&&fs.existsSync(path.join(dir,'WP002-SYNTHETIC-ONLY')))fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{if(wp003)wp003.reportError(error);console.error('WP002 browser verification failed at '+stage+'. Inspect locally; no request payloads or credentials emitted.');process.exitCode=1;});
