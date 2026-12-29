/* SUPER BETS — single-flight public live data, never a persistent API cache.
   Each consumer has an independent abort signal; identical concurrent requests
   share the network and body download. A completed request is never reused. */
(()=>{
"use strict";
const inflight=new Map();
function keyFor(path){
 try{
  const u=new URL(path,location.origin);
  if(u.origin!==location.origin||u.username||u.password||u.hash)return null;
  const list=u.pathname==="/api/live",detail=u.pathname==="/api/live-detail";
  if(!list&&!detail)return null;
  const allowed=list?["sport","status","date_from","date_to","coverage","competition"]:["sport","id","slug"];
  const seen=new Set(),q=u.searchParams;
  for(const [k,v] of q){if(!allowed.includes(k)||seen.has(k)||!v)return null;seen.add(k);}
  if(!["football","basketball"].includes(q.get("sport")))return null;
  if(list){
   if(!["all","live","upcoming","finished"].includes(q.get("status"))||!/^\d{4}-\d{2}-\d{2}$/.test(q.get("date_from")||"")||!/^\d{4}-\d{2}-\d{2}$/.test(q.get("date_to")||""))return null;
   // Long priority/competition requests keep their existing independent budgets.
   if(q.has("coverage")||q.has("competition"))return null;
  }else if(!q.has("id")&&!q.has("slug")||[q.get("id"),q.get("slug")].some(v=>v!==null&&!/^[a-z0-9_-]{1,160}$/i.test(v)))return null;
  q.sort();return u.pathname+"?"+q;
 }catch{return null;}
}
function request(path,options={}){
 const key=keyFor(path),signal=options.signal;
 // Not a general-purpose fetch wrapper: do not coalesce authenticated, custom
 // header, non-GET or non-sports requests.
 if(!key||options.headers||options.body||options.method&&options.method!=="GET")return fetch(path,options);
 if(signal?.aborted)return Promise.reject(signal.reason||new DOMException("Aborted","AbortError"));
 let entry=inflight.get(key);
 if(!entry){
  const controller=new AbortController();
  entry={controller,users:0,done:false,promise:null};
  const owned=entry;
  const timer=setTimeout(()=>controller.abort(),15000);
  entry.promise=(async()=>{
   try{
    const response=await fetch(key,{cache:"no-store",credentials:"omit",priority:options.priority||"auto",signal:controller.signal});
    const body=await response.arrayBuffer();
    const headers=new Headers(response.headers);headers.delete("Content-Encoding");headers.delete("Content-Length");
    return {body:[204,205,304].includes(response.status)?null:body,status:response.status,statusText:response.statusText,headers};
   }finally{
    clearTimeout(timer);owned.done=true;if(inflight.get(key)===owned)inflight.delete(key);
   }
  })();
  inflight.set(key,entry);
 }
 const job=entry;
 job.users++;
 return new Promise((resolve,reject)=>{
  let completed=false;
  const finish=()=>{
   if(completed)return false;completed=true;signal?.removeEventListener("abort",onAbort);job.users--;
   if(!job.done&&job.users===0){if(inflight.get(key)===job)inflight.delete(key);job.controller.abort();}
   return true;
  };
  const onAbort=()=>{if(finish())reject(signal.reason||new DOMException("Aborted","AbortError"));};
  signal?.addEventListener("abort",onAbort,{once:true});
  job.promise.then(result=>{
   if(finish())try{resolve(new Response(result.body,{status:result.status,statusText:result.statusText,headers:result.headers}));}catch(e){reject(e);}
  },error=>{if(finish())reject(error);});
  if(signal?.aborted)onAbort();
 });
}
window.SBLiveTransport=Object.freeze({fetch:request});
})();
