// Access-token-only transport for the future native SgeulCreative plugin.
// Session data is a hint to native verification, not permission. No password,
// refresh token, localStorage copy, logging or independent login.
export function createCreativeSessionProvider({plugin,client,subject,isOnline}){
 if(!plugin)return null;
 let generation=0;
 async function invoke(method,id){
  const g=generation;
  const current=()=>g===generation&&subject()===id&&isOnline();
  if(typeof id!=='string'||!id||!current())throw Error('Current account required');
  const {data,error}=await client.auth.getSession();
  const session=data?.session;
  if(error||!current()||session?.user?.id!==id||typeof session.access_token!=='string'||session.access_token.length>8192||!session.access_token)throw Error('Current account session unavailable');
  const result=await plugin[method]({subject:id,accessToken:session.access_token});
  if(!current())throw Error('Account changed');
  return result;
 }
 return Object.freeze({
  capability:({subject:id})=>invoke('capability',id),
  open:({subject:id})=>invoke('open',id),
  async lock(){generation++;await plugin.lock()}
 });
}
