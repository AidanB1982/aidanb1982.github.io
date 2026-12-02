import {replaceExactly} from './display-integration.mjs';
// The accepted WP002 transform runs first. Every anchor is checked; no web source edits.
export function integrateTypography(source) {
  const replace=(a,b,n)=>{source=replaceExactly(source,a,b,n);};
  source='import {marginValues,normalMargin,readMargin,writeMargin,typographyDefaults,normalFontSize,validCfi,containsCfi,createReflow,waitForRelocation} from "../apps/sgeul/src/typography.js";\n'+source;
  replace("const appearance = {font: 'literary', spacing: '1.7', width: '760', alignment: 'left', motion: 'gentle'};",`const appearance = {font: 'literary', spacing: '1.7', width: '760', alignment: 'left', motion: 'gentle'};
let wp003Margin=readMargin(()=>localStorage), wp003Reflowing=false, wp003Anchor=null, wp003Abort=null;
const wp003Frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const wp003Contains=(location,anchor)=>containsCfi(location,anchor,(a,b)=>new window.ePub.CFI().compare(a,b));
function wp003Layout(){
  const surface=$('reading-surface');
  surface.style.setProperty('--sgeul-page-margin',marginValues[wp003Margin]);
  document.querySelector('.reading-column').style.maxWidth=appearance.width+'px';
  $('reader-margin').value=wp003Margin;
}
const wp003Reflow=createReflow({
  ready:()=>state.isOpen&&!state.isLoading&&!state.isNavigating&&!state.gesture&&Boolean(getCurrentCfi()),
  onError:()=>{if(state.isOpen){closeBook();showLibraryError('Reading layout could not be restored. Reopen your book to retry from your saved place.');}},
  onIdle:()=>{delete $('reader').dataset.sgeulReflow;$('epub-viewer').removeAttribute('aria-busy');},
  run:async valid=>{
    const rendition=state.rendition, opening=state.openingId;
    const anchor=wp003Anchor||state.position||getCurrentCfi();
    const current=()=>valid()&&state.isOpen&&opening===state.openingId&&rendition===state.rendition;
    if(!validCfi(anchor))throw Error('Invalid reflow anchor');
    const abort=new AbortController();wp003Abort=abort;
    state.isNavigating=true;wp003Reflowing=true;lastPageSample=null;
    $('reader').dataset.sgeulReflow='busy';$('epub-viewer').setAttribute('aria-busy','true');resetPageTurn();
    try {
      wp003Layout();applyReaderPreferences();
      await wp003Frame();await wp003Frame();if(!current())return;
      const rect=$('epub-viewer').getBoundingClientRect();
      const width=Math.floor(rect.width),height=Math.floor(rect.height),key=width+'x'+height;
      if(width<1||height<1)throw Error('Reading area unavailable');
      const location=await waitForRelocation(rendition,anchor,wp003Contains,async()=>{
        if(!current())return;
        if(key!==readerLastSize){
          readerLastSize=key;
          // EPUB.js 0.3.93 queues display(anchor) on its synchronous resized event.
          let resized=false;const mark=()=>{resized=true;};
          rendition.on('resized',mark);
          try {rendition.resize(width,height,anchor);} finally {rendition.off('resized',mark);}
          if(!resized)await rendition.display(anchor);
        }else{
          // Reflow the existing iframe geometry before moving to the logical place.
          for(const contents of rendition.getContents()||[])contents.expand();
          await wp003Frame();if(current())await rendition.display(anchor);
        }
      },abort.signal);if(!current())return;
      // Read the actual visible range after the renderer's relocation signal.
      const visible=await rendition.currentLocation();if(!current())return;
      if(!wp003Contains(visible,anchor)||!wp003Contains(location,anchor))throw Error('Reflow did not preserve the logical passage');
      wp003Anchor=anchor;wp003Reflowing=false;handleRelocation(visible);
    } finally {
      if(current()){
        wp003Abort=null;wp003Reflowing=false;state.isNavigating=false;
        updateReaderProgress();resizeReaderViewport();
      }
    }
  }
});
function wp003Request(){if(state.isOpen&&!state.isLoading){if(!wp003Reflowing)$('reader').dataset.sgeulReflow='pending';$('epub-viewer').setAttribute('aria-busy','true');wp003Reflow.request();}}
function wp003SetMargin(value){wp003Margin=normalMargin(value);if(!writeMargin(()=>localStorage,wp003Margin))showStatus('Page margin could not be saved on this device.');$('reader-margin').value=wp003Margin;wp003Request();}
`);
  // Use body inheritance rather than forcing a font onto every publisher element.
  replace("    node.style.setProperty('font-family',fontFamilies[appearance.font],'important');",'    // Preserve explicit publisher font families, including poetry and code.');
  replace("  doc.body.style.setProperty('line-height',appearance.spacing,'important');", "  doc.body.style.setProperty('line-height',appearance.spacing,'important');\n  doc.body.style.setProperty('text-align',appearance.alignment,'important');");
  replace("  doc.body.style.setProperty('text-align',appearance.alignment,'important');",`  doc.body.style.setProperty('text-align',appearance.alignment,'important');
  if(state.book?.packaging?.metadata?.layout!=='pre-paginated'){
    let style=doc.getElementById('sgeul-wp003-reflow-style');
    if(!style){
      style=doc.createElement('style');style.id='sgeul-wp003-reflow-style';
      style.textContent='img,svg {max-inline-size:100%;max-block-size:calc(100vh - 40px);} img {object-fit:contain;} p,li,td,th {overflow-wrap:anywhere;} pre {white-space:pre-wrap;overflow-wrap:anywhere;} table {max-inline-size:100%;}';
      doc.head.append(style);
    }
  }`);
  // One absolute root size; remove the redundant percentage override.
  replace(`  state.rendition.themes.fontSize(
    \u0060\${Math.round(
      state.fontSize / 19 * 100
    )}%\u0060
  );`,'');
  replace("    document.querySelector('.reading-column').style.maxWidth=appearance.width+'px';",'    wp003Layout();');
  replace("  document.querySelector('.reading-column').style.maxWidth = appearance.width + 'px';",'  wp003Layout();');
  replace('if(width>0&&height>0&&key!==readerLastSize){readerLastSize=key;state.rendition.resize(width,height);}', 'if(width>0&&height>0&&key!==readerLastSize&&!wp003Reflowing)wp003Request();');
  replace('        spread: "none"','        spread: "none",\n        resizeOnOrientationChange: false');
  replace("window.addEventListener('resize',resizeReaderViewport);","window.addEventListener('resize',resizeReaderViewport);\nwindow.addEventListener('orientationchange',resizeReaderViewport);");
  replace('function handleRelocation(location) {','function handleRelocation(location) {\n  if(wp003Reflowing)return;');
  replace('  state.position = cfi;','  if(wp003Anchor&&!wp003Contains(location,wp003Anchor))wp003Anchor=null;\n  state.position = wp003Anchor||cfi;');
  replace('async function changePage(direction,options={}) {','async function changePage(direction,options={}) {\n  if(wp003Reflow.pending)return;');
  replace('  if(!canTurn(direction))return;','  if(!canTurn(direction))return;\n  wp003Anchor=null;');
  replace('async function jumpTo(target, remember = true) {','async function jumpTo(target, remember = true) {\n  if(wp003Reflow.pending)return;');
  replace('  const current = getCurrentCfi();\n  lastPageSample = null;', '  const current = getCurrentCfi();\n  wp003Anchor=null;\n  lastPageSample = null;');
  replace('      state.gesture ||','      state.gesture || wp003Reflow.pending ||');
  replace('    const savedPosition = state.position;', '    const savedPosition = state.position;\n    wp003Anchor=validCfi(savedPosition)?savedPosition:null;');
  replace('      state.position = null;\n\n      await rendition.display();', '      state.position = null;wp003Anchor=null;\n\n      await rendition.display();');
  replace('function closeBook() {','function closeBook() {\n  wp003Reflow.cancel();wp003Abort?.abort();wp003Abort=null;wp003Reflowing=false;wp003Anchor=null;delete $("reader").dataset.sgeulReflow;$("epub-viewer").removeAttribute("aria-busy");');
  replace('Number.isFinite(stored.fontSize) ? clamp(stored.fontSize, 15, 30) : 19','normalFontSize(stored.fontSize)');
  replace("typeof stored.position === 'string' && stored.position.startsWith('epubcfi(')", 'validCfi(stored.position)');
  replace('    applyReaderPreferences();\n    if (key === \'width\') resizeReaderViewport();\n    saveState();',"    if(key==='motion'){saveState();return;}\n    wp003Request();");
  replace('    saveState();\n    applyReaderPreferences();\n\n    showStatus(\n      `Text size:', '    wp003Request();\n\n    showStatus(\n      `Text size:',2);
  replace("$('cancel-book-search').onclick = () => {",`$('reader-margin').onchange=event=>wp003SetMargin(event.target.value);
$('reader-typography-reset').onclick=()=>{
  const {fontSize,...defaults}=typographyDefaults;
  Object.assign(appearance,defaults);state.fontSize=fontSize;
  for(const [key,id] of Object.entries({font:'reader-font',spacing:'reader-spacing',width:'reader-width',alignment:'reader-alignment'}))$(id).value=appearance[key];
  wp003SetMargin('comfortable');
};
$('cancel-book-search').onclick = () => {`);
  replace('function saveState() {','function saveState() {\n  if(wp003Reflowing)return;');
  replace('    state.isLoading = false;\n    state.hasStarted = true;', '    state.isLoading = false;\n    resizeReaderViewport();\n    state.hasStarted = true;');
  replace('() => !state.isLoading && !state.isNavigating && !state.gesture', '() => !state.isLoading && !state.isNavigating && !state.gesture && !wp003Reflow.pending',2);
  // Keep the user's mode/theme controls independent; avoid overlapping theme reflows.
  replace('    state.theme = requested;\n\n    saveState();\n    applyReaderPreferences();',`    state.theme = requested;
    if(wp003Reflow.pending)wp003Request();
    else {refreshDisplayMode();$('reading-theme').value=state.theme;document.querySelectorAll('[data-reading-theme]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.readingTheme===state.theme)));saveState();}`);
  return source;
}
export function integrateTypographyHtml(html){
  return replaceExactly(html,'<label class="setting">Page width',`<label class="setting">Page margins<select id="reader-margin"><option value="narrow">Narrow</option><option value="comfortable" selected>Comfortable</option><option value="wide">Wide</option></select></label><p class="device-note">Margins adjust the reading area on this device. Maximum content width is separate.</p><button class="control" id="reader-typography-reset" type="button">Reset typography and margins</button><label class="setting">Maximum content width`);
}
