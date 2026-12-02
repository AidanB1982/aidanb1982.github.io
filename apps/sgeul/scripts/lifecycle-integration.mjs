import {replaceExactly} from './display-integration.mjs';
// Cosmetic work only: the access/expiry/ARC timers and account flush are untouched.
export function integrateLifecycle(source){
  source='import {createChromeIdle} from "../apps/sgeul/src/chrome-idle.js";\n'+source;
  source=replaceExactly(source,`let chromeTimer;
function wakeReaderChrome() {
  if (!state.isOpen) return;
  if($('reader').dataset.chrome !== 'awake')$('reader').dataset.chrome = 'awake';
  clearTimeout(chromeTimer);
  if(window.sgeulDisplay.eink)return;
  chromeTimer = setTimeout(() => {
    if (!state.isOpen) return;
    // Keep controls available while someone uses a panel or keyboard focus.
    if ($('reader-panel').open || document.activeElement?.closest('.reader-controls,.reader-bottom,.reading-scrubber,#reader-menu-toggle,#reader-panel')) {
      wakeReaderChrome(); return;
    }
    setControlsVisible(false);
    $('reader').dataset.chrome = 'quiet';
  }, 4000);
}`,`const chromeIdle=createChromeIdle({
  enabled:()=>state.isOpen&&!document.hidden&&!window.sgeulDisplay.eink,
  quiet:()=>{
    // Keep controls available while someone uses a panel or keyboard focus.
    if ($('reader-panel').open || document.activeElement?.closest('.reader-controls,.reader-bottom,.reading-scrubber,#reader-menu-toggle,#reader-panel')) {chromeIdle.touch();return;}
    setControlsVisible(false);
    if($('reader').dataset.chrome!=='quiet')$('reader').dataset.chrome='quiet';
  }
});
function wakeReaderChrome(){
  if(!state.isOpen)return;
  if($('reader').dataset.chrome!=='awake')$('reader').dataset.chrome='awake';
  chromeIdle.touch();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)chromeIdle.stop();else wakeReaderChrome();});
window.addEventListener('pagehide',()=>chromeIdle.stop());
window.addEventListener('pageshow',wakeReaderChrome);`);
  source=replaceExactly(source,'  clearTimeout(chromeTimer);','  chromeIdle.stop();');
  return source;
}
