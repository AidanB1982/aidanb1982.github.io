import {replaceExactly} from './display-integration.mjs';
// Only the generated Android reader is affected. Never alter the navigation queue.
export function integrateRefresh(source) {
  source=replaceExactly(source,"  overlay.hidden=true;overlay.classList.remove('turn-next','turn-prev','turn-dragging');\n  overlay.removeAttribute('style');sheet.removeAttribute('style');",`  if(!overlay.hidden)overlay.hidden=true;
  if(overlay.matches('.turn-next,.turn-prev,.turn-dragging'))overlay.classList.remove('turn-next','turn-prev','turn-dragging');
  if(overlay.hasAttribute('style'))overlay.removeAttribute('style');
  if(sheet.hasAttribute('style'))sheet.removeAttribute('style');`);
  source=replaceExactly(source,"  $('reader').dataset.chrome = 'awake';", "  if($('reader').dataset.chrome !== 'awake')$('reader').dataset.chrome = 'awake';");
  return source;
}
