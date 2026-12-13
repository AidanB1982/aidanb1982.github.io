// Navigation only. Never treats a reader session as a Creative grant.
// A native implementation must independently validate identity, permissions,
// expiry and revocation at capability(), open() and every vault operation.
export function createCreativeEntry({provider,subject,lookupRole=async()=>false,render,report=()=>{}}){
 let generation=0,allowed=null,opening=false;
 const matches=(g,id)=>generation===g&&subject()===id;
 const valid=(grant,id)=>grant?.subject===id&&grant?.creative===true&&grant?.nativeVault===true;
 function clear(){generation++;allowed=null;render(false,false)}
 async function refresh(){
  clear();const g=generation,id=subject();
  if(!provider||typeof id!=='string'||!id)return false;
  try{
   if(await lookupRole(id)!==true||!matches(g,id))return false;
   const grant=await provider.capability({subject:id});
   if(!matches(g,id)||!valid(grant,id))return false;
   allowed=id;render(true,opening);return true;
  }catch{return false}
 }
 async function open(){
  const id=subject(),g=generation;
  if(!provider||!allowed||allowed!==id||opening)return false;
  opening=true;render(true,true);
  try{
   const role=await lookupRole(id);
   if(!matches(g,id))return false;
   if(role!==true){clear();return false}
   const grant=await provider.capability({subject:id});
   if(!matches(g,id))return false;
   if(!valid(grant,id)){clear();return false}
   // Native open must reverify; this UI check is not an authority or lease.
   const result=await provider.open({subject:id});
   if(!matches(g,id))return false;
   if(result?.opened!==true)throw Error('Creative unavailable');
   return true;
  }catch{if(matches(g,id)){clear();report('Creative is unavailable. Reopen your account to try again.')}return false}
  finally{opening=false;const current=subject();render(!!allowed&&allowed===current,false)}
 }
 async function lock(){
  clear();
  if(provider)await provider.lock();
 }
 return Object.freeze({refresh,open,clear,lock});
}
