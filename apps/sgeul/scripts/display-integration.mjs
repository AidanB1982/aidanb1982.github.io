// Transform only the Android bundle. Shared web reader source stays byte-identical.
export function replaceExactly(source, from, to, expected = 1) {
  const count = source.split(from).length - 1;
  if (count !== expected) throw Error('WP002 integration anchor mismatch: ' + from.slice(0, 70));
  return source.replaceAll(from, to);
}
export function integrateReader(source) {
  // Normalise checkout line endings before applying the exact, fail-closed anchors.
  source = source.replace(/\r\n/g, '\n');
  const replace = (a,b,n) => { source = replaceExactly(source,a,b,n); };
  replace("const libraryAtmosphere = startAtmosphere($('library'));", "const libraryAtmosphere = window.sgeulDisplay.atmosphere(startAtmosphere, $('library'));");
  replace('$("reader").dataset.theme = state.theme;', '$("reader").dataset.theme = window.sgeulDisplay.effectiveTheme(state.theme);');
  replace('preview.dataset.theme=state.theme;', 'preview.dataset.theme=window.sgeulDisplay.effectiveTheme(state.theme);');
  replace('state.rendition.themes.select(state.theme);', 'state.rendition.themes.select(window.sgeulDisplay.effectiveTheme(state.theme));');
  replace("}[state.theme];", "}[window.sgeulDisplay.effectiveTheme(state.theme)];\n  if(window.sgeulDisplay.eink) palette[1]='#000000';");
  replace("reducedMotion.matches||appearance.motion==='instant'", 'window.sgeulDisplay.instant(appearance.motion,reducedMotion.matches)');
  replace("appearance.motion==='instant'||reducedMotion.matches", 'window.sgeulDisplay.instant(appearance.motion,reducedMotion.matches)');
  replace("appearance.motion!=='instant'&&!reducedMotion.matches", '!window.sgeulDisplay.instant(appearance.motion,reducedMotion.matches)', 2);
  replace('if(pageTurnActive)queuedTurn=direction;', 'if(pageTurnActive&&!window.sgeulDisplay.eink)queuedTurn=direction;');
  replace('clearTimeout(chromeTimer);\n  chromeTimer = setTimeout', 'clearTimeout(chromeTimer);\n  if(window.sgeulDisplay.eink)return;\n  chromeTimer = setTimeout');
  // Mode only changes colours and motion, never saved theme/motion or CFI.
  // Do not trigger an explicit resize/display or saveState on a mode change.
  replace('await initialise();', `window.sgeulDisplay.mount(document.querySelector('.library-masthead'), () => !state.isLoading && !state.isNavigating && !state.gesture);
window.sgeulDisplay.mount($('panel-appearance'), () => !state.isLoading && !state.isNavigating && !state.gesture);
const einkNote=document.createElement('p');
einkNote.className='device-note';
einkNote.textContent='E-Ink uses white pages and instant turns. Your Standard theme and motion settings are preserved.';
$('panel-appearance').append(einkNote);
function refreshDisplayMode() {
  resetPageTurn();
  einkNote.hidden=!window.sgeulDisplay.eink;
  if(state.isOpen)wakeReaderChrome();
  for (const control of document.querySelectorAll('[data-reading-theme],#reading-theme,#reader-motion')) control.disabled=window.sgeulDisplay.eink;
  const theme=window.sgeulDisplay.effectiveTheme(state.theme);
  $('reader').dataset.theme=theme;
  $('type-preview').dataset.theme=theme;
  if(state.rendition){
    state.rendition.themes.select(theme);
    for(const contents of state.rendition.getContents()||[])applyDocumentAppearance(contents);
  }
}
window.sgeulDisplay.subscribe(refreshDisplayMode);
refreshDisplayMode();
await initialise();`);
  return source;
}
export function integrateShell(source) {
  source = replaceExactly(source, 'const atmosphere = startAtmosphere($("home"));', 'const atmosphere = window.sgeulDisplay.atmosphere(startAtmosphere, $("home"));\nwindow.sgeulDisplay.mount(document.querySelector(".masthead"));');
  return source;
}
export function integrateHtml(source) {
  return replaceExactly(source, '</head>', '<script src="/display-mode.js"></script><link rel="stylesheet" href="/eink.css"></head>');
}
// The virtual fixture origin is never contacted: the browser harness fulfils it.
// Replace the two exact native backend declarations without retaining their keys.
export function syntheticSource(source) {
  return source.replace('export async function openExternal(value) {', 'export async function openExternal(value) {\n  throw Error("External navigation disabled in WP002 fixture");')
    .replaceAll('/assets/book7.png', '/assets/fixture-cover.svg')
    .replace(/https:\/\/[a-z0-9-]+\.supabase\.co/g, 'https://wp002-api.invalid')
    .replace(/sb_publishable_[A-Za-z0-9_-]+/g, 'wp002-synthetic-public-key')
    .replace(/sb-[a-z0-9]+-auth-token/g, 'sb-wp002-api-auth-token')
    .replace(/https:\/\/[a-z0-9-]+\.myshopify\.com/g, 'https://wp002-api.invalid')
    .replace(/("X-Shopify-Storefront-Access-Token":\s*)"[^"]+"/g, '$1"wp002-synthetic-shop-key"');
}

export function assertSyntheticBundle(bundle, originalSources) {
  const literals = originalSources.flatMap(source => [
    ...source.matchAll(/https:\/\/[a-z0-9-]+\.(?:supabase\.co|myshopify\.com)/g),
    ...source.matchAll(/sb_publishable_[A-Za-z0-9_-]+/g),
    ...source.matchAll(/"X-Shopify-Storefront-Access-Token":\s*"([^"]+)"/g),
    ...source.matchAll(/sb-[a-z0-9]+-auth-token/g),
  ].map(match => match[1] || match[0]));
  if (!bundle.includes('https://wp002-api.invalid') || literals.some(value => bundle.includes(value)))
    throw Error('WP002 synthetic bundle contains an unexpected backend or credential');
}
