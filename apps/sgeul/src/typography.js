// Android-only layout preferences. Never add device margins to a reading snapshot.
export const marginKey = 'sgeul-device-page-margin-v1';
export const marginValues = Object.freeze({narrow:'52px',comfortable:'clamp(56px, 7vw, 90px)',wide:'clamp(64px, 12vw, 120px)'});
export function normalMargin(value) { return typeof value==='string' && Object.hasOwn(marginValues,value) ? value : 'comfortable'; }
export function readMargin(storage) { try { return normalMargin(storage().getItem(marginKey)); } catch { return 'comfortable'; } }
export function writeMargin(storage,value) { try { storage().setItem(marginKey,normalMargin(value)); return true; } catch { return false; } }
export const typographyDefaults = Object.freeze({font:'literary',spacing:'1.7',width:'760',alignment:'left',fontSize:19});
export function normalFontSize(value) { return Number.isFinite(value) ? Math.max(15,Math.min(30,value)) : typographyDefaults.fontSize; }
export function validCfi(value) { return typeof value==='string' && value.length<=8192 && value.startsWith('epubcfi(') && value.endsWith(')'); }
export function containsCfi(location,anchor,compare) {
  try { return validCfi(anchor)&&validCfi(location?.start?.cfi)&&validCfi(location?.end?.cfi)&&compare(location.start.cfi,anchor)<=0&&compare(anchor,location.end.cfi)<=0; }
  catch { return false; }
}
// A single debounced worker. Requests during work coalesce into one subsequent
// operation. Cancellation invalidates old completions without unlocking a new book.
export function createReflow({ready,run,onError,onIdle=()=>{},delay=120,schedule=setTimeout,unschedule=clearTimeout,maxWait=100}) {
  let timer=null,pending=false,owner=null,waits=0;
  const arm=()=>{if(timer!==null)unschedule(timer);timer=schedule(tick,delay);};
  async function tick(){
    timer=null;
    if(owner||!pending)return;
    if(!ready()){
      if(++waits>=maxWait){pending=false;waits=0;onError(Error('Reading layout did not become ready'));onIdle();}
      else arm();
      return;
    }
    pending=false;waits=0;const own={};owner=own;
    try {await run(()=>owner===own);}
    catch(error){if(owner===own)onError(error);}
    finally {if(owner===own){owner=null;if(pending)arm();else onIdle();}}
  }
  return {request(){pending=true;waits=0;if(!owner)arm();},cancel(){owner=null;pending=false;waits=0;if(timer!==null)unschedule(timer);timer=null;},get pending(){return pending||owner!==null;}};
}
// Register before invoking resize/display: EPUB.js may emit synchronously.
// Bound the wait and release listeners even when navigation fails or a book closes.
export function waitForRelocation(rendition,anchor,contains,action,signal,timeout=10000) {
  return new Promise((resolve,reject)=>{
    let timer,done=false,started=false,acted=false,matched;
    const cleanup=()=>{clearTimeout(timer);rendition.off('relocated',relocated);rendition.off('displayError',failed);signal.removeEventListener('abort',aborted);};
    const finish=(error,value)=>{if(done)return;done=true;cleanup();error?reject(error):resolve(value);};
    const aborted=()=>finish(Error('Reading layout cancelled'));
    const failed=()=>finish(Error('Reading layout display failed'));
    const relocated=location=>{if(started&&contains(location,anchor)){matched=location;if(acted)finish(null,matched);}};
    if(signal.aborted){reject(Error('Reading layout cancelled'));return;}
    rendition.on('relocated',relocated);rendition.on('displayError',failed);signal.addEventListener('abort',aborted,{once:true});
    timer=setTimeout(()=>finish(Error('Reading layout relocation timed out')),timeout);
    Promise.resolve().then(()=>{if(done)return;started=true;return action();}).then(()=>{acted=true;if(matched)finish(null,matched);},error=>finish(error));
  });
}
