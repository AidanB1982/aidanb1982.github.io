// Cosmetic inactivity timer only. Never use for access, expiry or sync timers.
export function createChromeIdle({quiet,enabled,now=()=>performance.now(),schedule=setTimeout,cancel=clearTimeout,delay=4000}) {
  let timer=null, deadline=0, generation=0;
  function stop(){generation++;if(timer!==null)cancel(timer);timer=null;deadline=0;}
  function arm(wait){const own=generation;timer=schedule(()=>{
    if(own!==generation)return;
    timer=null;
    if(!enabled())return stop();
    const remaining=deadline-now();
    if(remaining>0){arm(remaining);return;}
    quiet();
  },wait);}
  function touch(){if(!enabled()){stop();return;}deadline=now()+delay;if(timer===null)arm(delay);}
  return {touch,stop};
}
