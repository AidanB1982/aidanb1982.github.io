import { readFile } from "node:fs/promises";
import { test } from "node:test";

async function runRecoveryTests(source, Params, decode) {
  const results=[];
  const check=(v,msg)=>{if(!v)throw Error(msg)};
  const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function b64(s){let out="",bits=0,n=0;for(const c of s){n=(n<<8)|c.charCodeAt(0);bits+=8;while(bits>=6){bits-=6;out+=alphabet[(n>>bits)&63]}}if(bits)out+=alphabet[(n<<(6-bits))&63];return out}
  const session=(user,sid,stamp=1)=>({user:{id:user},access_token:"header."+b64(JSON.stringify({sub:user,session_id:sid,iat:stamp}))+".sig"});
  const a=session("a","session-a"), refresh=session("a","session-a",2), b=session("b","session-b"), sameUserOther=session("a","session-other");
  const recoveryHash="#type=recovery&access_token="+a.access_token+"&refresh_token=synthetic";
  function fixture({hash="",search="?reset-password=1",initial=b,sessionError=null}={}) {
    let current=initial, callback, updateError=null, getError=sessionError, views=[], updates=[], codes=0,status="",timers=[];
    const verification={hidden:true}, fields={"circle-new-password":{value:"Test-password-123"},"circle-confirm-new-password":{value:"Test-password-123"},"circle-recovery-code":{value:""},"circle-recovery-verification":verification};
    const app={removeAttribute(){},setAttribute(){}};
    const document={title:"Test",addEventListener(){},getElementById(id){return id==="blackwood-circle-app"?app:fields[id]||null}};
    const auth={onAuthStateChange(cb){callback=cb},async getSession(){return {data:{session:current},error:getError}},async updateUser(attrs){updates.push(attrs);return {error:updateError}},async reauthenticate(){codes++;return {error:null}}};
    const window={location:{hash,search,origin:"https://example.invalid"},history:{replaceState(){}},supabase:{createClient(){return {auth}}}};
    const end=source.lastIndexOf("})();");check(end>0,"test harness anchor");
    const harness=source.slice(0,end)+`
      loadSupabaseLibrary = async function(){};
      renderLoadingState = function(){};
      beginAuthLoading = function(){return function(){}};
      hideAuthLoading = function(){};
      updateMemberIntroVisibility = function(){};
      renderRecoveryRequestView = function(message){ test.views.push("request"); test.status(message); };
      renderPasswordUpdateView = function(){ test.views.push("password"); };
      renderAuthView = function(){ test.views.push("auth"); };
      loadMemberDashboard = async function(){ test.views.push("dashboard"); };
      setAuthStatus = function(message){test.status(message);};
      window.testApi = {init:initBlackwoodMembersArea, update:handlePasswordUpdate, code:handleRecoveryCode, abandon:abandonRecovery};\n`+source.slice(end);
    new Function("window","document","URLSearchParams","atob","setTimeout","test",harness)(window,document,Params,decode,fn=>{timers.push(fn)}, {views,status:x=>{status=x}});
    const form={querySelectorAll(){return []}};
    return {api:window.testApi, views, updates, fields, verification,
      event(event,s){current=s;callback(event,s)}, setSession(s){current=s},setError(e){updateError=e},setGetError(e){getError=e},
      get codes(){return codes}, get status(){return status}, timers,
      submit(){return window.testApi.update({preventDefault(){},currentTarget:form})},
      sendCode(){return window.testApi.code({currentTarget:{closest(){return form}}})}};
  }
  async function test(name,fn){await fn();results.push(name)}
  await test("plain reset route rejects stored session",async()=>{const x=fixture();await x.api.init();check(x.views.join()==="request","stale session opened password form");await x.submit();check(x.updates.length===0,"stale update")});
  await test("expired callback cannot fall back to old account",async()=>{const x=fixture({hash:"#type=recovery&error_code=otp_expired"});await x.api.init();x.event("SIGNED_IN",b);check(!x.views.includes("password"),"expired callback opened form")});
  await test("matching recovery event opens form even after initial session lookup",async()=>{const x=fixture({hash:recoveryHash});await x.api.init();x.event("PASSWORD_RECOVERY",a);check(x.views.at(-1)==="password","matching event not accepted");await x.submit();check(x.updates.length===1&&x.views.at(-1)==="dashboard","fresh recovery failed")});
  await test("unrelated recovery event is ignored",async()=>{const x=fixture({hash:recoveryHash});await x.api.init();x.event("PASSWORD_RECOVERY",b);check(!x.views.includes("password"),"wrong recovery token accepted")});
  await test("refresh preserves form without re-render",async()=>{const x=fixture({hash:recoveryHash});await x.api.init();x.event("PASSWORD_RECOVERY",a);x.event("TOKEN_REFRESHED",refresh);check(x.views.filter(v=>v==="password").length===1,"form reset during refresh");await x.submit();check(x.updates.length===1,"refreshed session rejected")});
  await test("another user's session invalidates recovery",async()=>{const x=fixture({hash:recoveryHash});await x.api.init();x.event("PASSWORD_RECOVERY",a);x.event("SIGNED_IN",b);await x.submit();check(x.views.at(-1)==="request"&&x.updates.length===0,"wrong account update")});
  await test("same user different session rejected before update",async()=>{const x=fixture({hash:recoveryHash});await x.api.init();x.event("PASSWORD_RECOVERY",a);x.setSession(sameUserOther);await x.submit();check(x.updates.length===0&&x.views.at(-1)==="request","different session accepted")});
  await test("reauthentication exposes code and submits nonce",async()=>{const x=fixture({hash:recoveryHash});await x.api.init();x.event("PASSWORD_RECOVERY",a);x.setError({code:"reauthentication_needed"});await x.submit();check(!x.verification.hidden,"verification hidden");await x.submit();check(x.updates.length===1,"empty nonce retried");await x.sendCode();check(x.codes===1,"nonce request not sent");x.fields["circle-recovery-code"].value="123456";x.setError(null);await x.submit();check(x.updates[1].nonce==="123456"&&x.views.at(-1)==="dashboard","nonce not submitted")});
  await test("missing recovery callback times out safely",async()=>{const x=fixture({hash:recoveryHash});await x.api.init();check(x.timers.length===1,"no timeout");x.timers[0]();x.event("PASSWORD_RECOVERY",a);check(!x.views.includes("password"),"expired callback accepted")});
  await test("session lookup errors offer fresh link",async()=>{const x=fixture({hash:recoveryHash,sessionError:new Error("session unavailable")});await x.api.init();check(x.views.at(-1)==="request","no recovery request fallback")});
  await test("ordinary signed-in account still opens dashboard",async()=>{const x=fixture({search:""});await x.api.init();check(x.views.join()==="dashboard","normal sign-in affected")});
  return results;
}

test("Archivists recovery session and verification regressions", async () => {
  const source = await readFile(new URL("../js/members.js", import.meta.url), "utf8");
  const results = await runRecoveryTests(source, URLSearchParams, atob);
  for (const result of results) console.log("PASS:", result);
});
