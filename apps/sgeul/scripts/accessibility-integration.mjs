import {replaceExactly} from './display-integration.mjs';
// Preserve the native dialog's focus contract on both explicit and system cancellation.
export function integrateAccessibility(source){
  source=replaceExactly(source,"$('close-panel').onclick = closePanel;",`$('close-panel').onclick = closePanel;
$('reader-panel').addEventListener('cancel',event=>{event.preventDefault();closePanel();});`);
  source=replaceExactly(source,'    panelTrigger?.focus();',`    if(panelTrigger?.isConnected&&!panelTrigger.disabled&&panelTrigger.getClientRects().length)panelTrigger.focus();
    else if(state.isOpen&&!$('reader-menu-toggle').hidden)$('reader-menu-toggle').focus();
    panelTrigger=null;`);
  return source;
}
