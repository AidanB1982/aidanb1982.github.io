/* Runs inside the existing WP002 synthetic browser context; no new routing or endpoints. */
const assert=require('node:assert/strict');
const marginKey='sgeul-device-page-margin-v1';
async function extendFixture(buffer,JSZip){
  const zip=await JSZip.loadAsync(buffer);
  const opf=await zip.file('OEBPS/book.opf').async('string');
  const nav=await zip.file('OEBPS/nav.xhtml').async('string');
  zip.file('OEBPS/book.opf',opf.replace('</manifest>','<item id="specimens" href="specimens.xhtml" media-type="application/xhtml+xml"/><item id="final" href="final.xhtml" media-type="application/xhtml+xml"/><item id="art" href="art.svg" media-type="image/svg+xml"/></manifest>').replace('</spine>','<itemref idref="specimens"/><itemref idref="final"/></spine>'));
  zip.file('OEBPS/nav.xhtml',nav.replace('</ol>','<li><a href="specimens.xhtml">Layout specimens</a></li><li><a href="final.xhtml">Boundary final</a></li></ol>'));
  zip.file('OEBPS/art.svg','<svg xmlns="http://www.w3.org/2000/svg" width="900" height="180" viewBox="0 0 900 180"><rect width="450" height="180" fill="#d00"/><rect x="450" width="450" height="180" fill="#06c"/></svg>');
  zip.file('OEBPS/specimens.xhtml',`<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Layout specimens</title><style>h1{font-size:1.5em;font-weight:bold;} .verse{margin-left:1em;text-indent:1em;text-align:left;} pre{font-family:monospace;white-space:pre;} table{border-collapse:collapse;} td,th{border:1px solid currentColor;padding:2px;}</style></head><body><h1 id="specimen-heading">Layout specimens</h1><p>Readable synthetic prose.</p><p class="verse" id="verse">Line one<br/>Line two<br/>Line three</p><pre id="fixed-text">  alpha   beta\n  gamma   delta</pre><table id="specimen-table"><thead><tr><th>Heading</th><th>Value</th></tr></thead><tbody><tr><td>Meaningful cell</td><td>123</td></tr></tbody></table><figure><img id="specimen-art" src="art.svg" width="900" height="180" alt="Two coloured rectangles"/><figcaption>Illustration with meaningful colours</figcaption></figure><p>Final specimen text.</p></body></html>`);
  zip.file('OEBPS/final.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Boundary final</title></head><body><h1>Boundary final</h1><p>Final synthetic chapter.</p></body></html>');
  return zip.generateAsync({type:'nodebuffer'});
}
async function seedInvalid(page,stateKey){
  await page.evaluate(({marginKey,stateKey})=>{
    localStorage.setItem(marginKey,'invalid');
    localStorage.setItem(stateKey,JSON.stringify({theme:'invalid',fontSize:'bad',position:'epubcfi(',appearance:{font:'bad',spacing:'bad',width:'bad',alignment:'bad',motion:'bad'}}));
  },{marginKey,stateKey});
}
async function verify({page,snapshot,stateKey,mode,select,openShelves,sync,reportStage}){
  const waitIdle=()=>page.waitForFunction(()=>{
    const reader=document.getElementById('reader'),viewer=document.getElementById('epub-viewer'),stage=viewer?.querySelector('.epub-container');
    return reader&&!reader.hidden&&!reader.hasAttribute('data-sgeul-reflow')&&viewer&&!viewer.hasAttribute('aria-busy')&&stage&&Math.abs(stage.getBoundingClientRect().width-viewer.getBoundingClientRect().width)<2&&Math.abs(stage.getBoundingClientRect().height-viewer.getBoundingClientRect().height)<2;
  },{},{timeout:25000});
  const openPanel=async id=>{if(!await page.locator('#'+id).isVisible())await page.locator('#reader-menu-toggle').click();await page.locator('#'+id).click();await page.locator('#reader-panel').waitFor({state:'visible'});};
  const closePanel=()=>page.locator('#close-panel').click();
  const width=()=>page.locator('#epub-viewer').evaluate(el=>Math.floor(el.getBoundingClientRect().width));
  const turn=async id=>{const previous=(await snapshot()).position;await page.locator('#'+id).click();await page.waitForFunction(({stateKey,previous})=>JSON.parse(localStorage.getItem(stateKey)||'{}').position!==previous,{stateKey,previous});};
  const visibleAnchor=async anchor=>{
    assert.match(anchor,/^epubcfi\(/);
    await page.waitForFunction(anchor=>{
      const viewer=document.getElementById('epub-viewer');if(!viewer||viewer.hasAttribute('aria-busy'))return false;
      const clip=viewer.getBoundingClientRect();
      for(const frame of viewer.querySelectorAll('iframe'))try{
        const doc=frame.contentDocument;const range=new window.ePub.CFI(anchor).toRange(doc);if(!range)continue;
        const rect=range.getBoundingClientRect(),box=frame.getBoundingClientRect();
        if(rect.height>0&&box.left+rect.left>=clip.left-3&&box.left+rect.left<=clip.right+3&&box.top+rect.top<clip.bottom&&box.top+rect.bottom>clip.top)return true;
      }catch{}
      return false;
    },anchor,{timeout:10000});
  };
  // Invalid preferences were seeded before the initial WP002 library navigation.
  reportStage('invalid settings and noninitial CFI');
  await waitIdle();const defaults=await snapshot();
  assert.equal(defaults.fontSize,19);assert.equal(defaults.theme,'parchment');assert.deepEqual(defaults.appearance,{font:'literary',spacing:'1.7',width:'760',alignment:'left',motion:'gentle'});
  await turn('page-arrow-right');await turn('page-arrow-right');
  const anchor=(await snapshot()).position;await visibleAnchor(anchor);
  reportStage('margin geometry and keyboard');
  await openPanel('open-appearance');
  assert.equal(await page.locator('#reader-margin').inputValue(),'comfortable');
  const margin=page.getByRole('combobox',{name:'Page margins'});assert.equal(await margin.count(),1);
  const originalWidth=await width();
  await margin.focus();await page.keyboard.press('ArrowUp');await waitIdle();assert.equal(await margin.inputValue(),'narrow');assert.ok(await width()>originalWidth);await visibleAnchor(anchor);
  await margin.selectOption('wide');await waitIdle();assert.ok(await width()<originalWidth);await visibleAnchor(anchor);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),marginKey),'wide');
  assert.equal(await page.locator('#reader-margin').evaluate(el=>el.getBoundingClientRect().height>=48),true);
  reportStage('Standard rapid typography changes');
  // Standard and E-Ink use the same existing controls, with mode switching blocked only during active layout work.
  await select('#panel-appearance').selectOption('standard');assert.equal(await mode(),'standard');
  await page.evaluate(()=>{
    const set=(id,value)=>{const el=document.getElementById(id);el.value=value;el.dispatchEvent(new Event('change'));};
    set('reader-font','classic');set('reader-font','clean');set('reader-spacing','1.9');set('reader-spacing','1.5');set('reader-alignment','justify');
    document.getElementById('font-larger').click();document.getElementById('font-larger').click();
  });
  await waitIdle();const changed=await snapshot();assert.equal(changed.fontSize,21);assert.equal(changed.appearance.font,'clean');assert.equal(changed.appearance.spacing,'1.5');assert.equal(changed.appearance.alignment,'justify');await visibleAnchor(anchor);
  const actual=await page.locator('#epub-viewer iframe').first().evaluate(el=>{const doc=el.contentDocument;return {size:doc.defaultView.getComputedStyle(doc.documentElement).fontSize,bodyFont:doc.defaultView.getComputedStyle(doc.body).fontFamily,lineHeight:doc.defaultView.getComputedStyle(doc.body).lineHeight};});
  assert.equal(actual.size,'21px');assert.match(actual.bodyFont,/Arial|Helvetica/);assert.ok(Math.abs(parseFloat(actual.lineHeight)-31.5)<1);
  await select('#panel-appearance').selectOption('eink');assert.equal(await mode(),'eink');await visibleAnchor(anchor);
  await closePanel();
  reportStage('portrait and landscape viewport reflow');
  for(const viewport of [{width:320,height:640},{width:844,height:390},{width:1100,height:800},{width:390,height:844}]){
    await page.setViewportSize(viewport);await page.evaluate(()=>window.dispatchEvent(new Event('orientationchange')));await waitIdle();await visibleAnchor(anchor);
    const rect=await page.locator('#epub-viewer').boundingBox();assert.ok(rect.width>=180&&rect.height>=100);assert.ok(rect.x>=0&&rect.x+rect.width<=viewport.width+1);
  }
  reportStage('reopen and device margin persistence');
  // Reopen after navigation to verify actual persisted device margins and book typography.
  await page.reload();await page.waitForLoadState('domcontentloaded');await page.locator('#library').waitFor({state:'visible'});await openShelves();
  await page.locator('.book-card[data-edition-id="41"] .open-book').click();await page.locator('#reader-menu-toggle').waitFor({state:'visible',timeout:30000});await waitIdle();await visibleAnchor(anchor);
  await openPanel('open-appearance');assert.equal(await margin.inputValue(),'wide');assert.equal(await page.locator('#reader-font').inputValue(),'clean');assert.equal(await page.locator('#reader-spacing').inputValue(),'1.5');
  reportStage('reset typography only');
  // Reset keeps mode, motion and existing reading identity; only typography and margins reset.
  const beforeReset=await snapshot();await page.getByRole('button',{name:'Reset typography and margins'}).click();await waitIdle();const reset=await snapshot();
  assert.equal(reset.fontSize,19);assert.deepEqual(reset.appearance,{font:'literary',spacing:'1.7',width:'760',alignment:'left',motion:beforeReset.appearance.motion});assert.equal(reset.theme,beforeReset.theme);assert.deepEqual(reset.bookmarks,beforeReset.bookmarks);assert.deepEqual(reset.annotations,beforeReset.annotations);assert.equal(await mode(),'eink');assert.equal(await margin.inputValue(),'comfortable');await visibleAnchor(anchor);
  await closePanel();
  reportStage('publisher formatting and chapter boundaries');
  await openPanel('open-contents');await page.getByRole('button',{name:'Layout specimens'}).click();await waitIdle();
  const specimen=page.frameLocator('#epub-viewer iframe').locator('#specimen-heading');await specimen.waitFor({state:'attached'});
  const formats=await page.locator('#epub-viewer iframe').first().evaluate(frame=>{
    const d=frame.contentDocument,w=d.defaultView,h=d.querySelector('#specimen-heading'),p=d.querySelector('.verse'),pre=d.querySelector('#fixed-text'),table=d.querySelector('#specimen-table'),art=d.querySelector('#specimen-art');
    return {heading:parseFloat(w.getComputedStyle(h).fontSize),body:parseFloat(w.getComputedStyle(d.body).fontSize),verseBreaks:p.querySelectorAll('br').length,indent:parseFloat(w.getComputedStyle(p).textIndent),preFont:w.getComputedStyle(pre).fontFamily,cells:table.querySelectorAll('td,th').length,artFilter:w.getComputedStyle(art).filter,artWidth:art.getBoundingClientRect().width,tableWidth:table.getBoundingClientRect().width};
  });
  assert.ok(formats.heading>formats.body);assert.equal(formats.verseBreaks,2);assert.ok(formats.indent>0);assert.match(formats.preFont,/mono/i);assert.equal(formats.cells,4);assert.equal(formats.artFilter,'none');assert.ok(formats.artWidth<=await width()+1);assert.ok(formats.tableWidth<=await width()+1);
  // A chapter boundary must work in both directions, not just within one spine item.
  await turn('page-arrow-left');await page.frameLocator('#epub-viewer iframe').getByRole('heading',{name:'Fixture chapter'}).waitFor({state:'attached'});
  await turn('page-arrow-right');await page.frameLocator('#epub-viewer iframe').locator('#specimen-heading').waitFor({state:'attached'});
  assert.ok(!JSON.stringify(await snapshot()).includes(marginKey));assert.ok(!JSON.stringify(await snapshot()).includes('"wide"'));
  assert.ok(sync.every(entry=>!JSON.stringify(entry).includes(marginKey)&&!JSON.stringify(entry).includes('"margin"')));
  console.log('PASS WP003 bundled typography: defaults, margins, rapid changes, CFI, modes, viewports, persistence, reset, formatting and chapter boundaries.');
}
// Only bounded error type, known property names and source coordinates are emitted.
function reportError(error){
  const type=['TypeError','ReferenceError','RangeError','SyntaxError','AssertionError','TimeoutError','Error'].includes(error?.name)?error.name:'Error';
  const property=/Cannot read properties of (null|undefined) \(reading '([A-Za-z][A-Za-z0-9_-]{0,48})'\)/.exec(String(error?.message||''));
  console.error('[WP003 diagnostic] '+type+(property?' '+property[1]+' property '+property[2]:''));
  const stack=String(error?.stack||'');
  for(const match of stack.matchAll(/(?:reader\.js|app\.js|wp002-browser\.cjs|wp003-browser-checks\.cjs):(\d+):(\d+)/g))console.error('[WP003 diagnostic] '+match[0]);
}
module.exports={extendFixture,seedInvalid,verify,reportError};
