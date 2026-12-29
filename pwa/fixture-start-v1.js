/* SUPER BETS — start the selected public screen during HTML parsing.
   Calendar and explicit match links are mutually exclusive. Inlined in the
   public shells; never initiate requests for account/recovery or unrelated views. */
(()=>{
"use strict";
try{
 const path=location.pathname,home=/^\/(?:index\.html)?$/.test(path),games=/^\/(?:jogos|jogos\.html)\/?$/.test(path);
 if(!home&&!games||document.hidden||navigator.onLine===false)return;
 const q=new URLSearchParams(location.search);
 // An explicit match link should start its exact details request before the
 // calendar scripts and styles finish. Do not warm any other match or API.
 if(games&&q.has("match")){
  const allowed=new Set(["sport","date","match","matchId","matchSlug"]),seen=new Set();
  for(const [k,v] of q){if(!allowed.has(k)||seen.has(k)||!v)return;seen.add(k);}
  const modality=q.get("sport")||"football",m=q.get("match"),explicitId=q.get("matchId"),explicitSlug=q.get("matchSlug");
  const valid=(v,max=160)=>typeof v==="string"&&v.length>=1&&v.length<=max&&/^[a-zA-Z0-9_-]+$/.test(v);
  if(location.hash||!["football","basketball"].includes(modality)||!valid(m)||explicitId!==null&&!valid(explicitId,100)||explicitSlug!==null&&!valid(explicitSlug))return;
  if(q.has("date")&&!/^\d{4}-\d{2}-\d{2}$/.test(q.get("date")))return;
  // The link's primary identity must agree with the explicit identifier(s).
  if(explicitId&&explicitSlug&&m!==explicitId&&m!==explicitSlug||explicitId&&!explicitSlug&&m!==explicitId)return;
  const id=explicitId||(explicitSlug&&m===explicitSlug?"":m),slug=explicitSlug||"";
  if(id&&!valid(id,100))return;
  const params=new URLSearchParams({sport:modality});if(id)params.set("id",id);if(slug)params.set("slug",slug);
  const url="/api/live-detail?"+params,controller=new AbortController(),started=Date.now();
  let failed=false,taken=false;
  const limit=15000,timer=setTimeout(()=>controller.abort(),limit);
  const request=(window.SBLiveTransport?.fetch||fetch)(url,{cache:"no-store",priority:"high",signal:controller.signal});
  request.then(()=>clearTimeout(timer),()=>{failed=true;clearTimeout(timer);});
  window.SBFirstMatch=Object.freeze({take(path,signal){
   if(taken||failed||path!==url||Date.now()-started>=limit||signal?.aborted)return null;
   taken=true;
   const cancel=()=>controller.abort();
   signal?.addEventListener("abort",cancel,{once:true});
   return request.finally(()=>signal?.removeEventListener("abort",cancel));
  }});
  return;
 }
 if(home&&(location.hash&&location.hash!=="#home"||location.search))return;
 if(games&&[...q.keys()].some(k=>!["sport","status","date"].includes(k)))return;
 if(games&&location.hash&&location.hash!=="#favoritos")return;
 const formatter=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"});
 const parts=Object.fromEntries(formatter.formatToParts(new Date()).map(x=>[x.type,x.value]));
 const today=parts.year+"-"+parts.month+"-"+parts.day;
 let date=today,sport="football",status="all";
 if(games){
  if(q.get("sport")==="basketball")sport="basketball";
  if(["all","live","upcoming","finished"].includes(q.get("status")))status=q.get("status");
  const requested=q.get("date");
  if(requested&&/^\d{4}-\d{2}-\d{2}$/.test(requested)){
   const delta=Math.round((Date.parse(requested+"T12:00:00Z")-Date.parse(today+"T12:00:00Z"))/86400000);
   if(Number.isInteger(delta)&&delta>=-1&&delta<=2)date=new Date(Date.parse(today+"T12:00:00Z")+delta*86400000).toISOString().slice(0,10);
  }
 }else{
  // Do not request in advance if the homepage already has a fresh per-tab edition.
  try{
   const raw=sessionStorage.getItem("sb_public_fixture_snapshot_v2:index");
   if(raw){const rows=JSON.parse(raw);if(Array.isArray(rows)&&rows.some(x=>x.key==="football|all|"+today&&Date.now()-x.at>=0&&Date.now()-x.at<60000))return;}
   else if(sessionStorage.getItem("sb_public_fixtures_return_v1"))return;
  }catch{}
 }
 const midnight=new Date(date+"T00:00:00Z"),hour=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",hourCycle:"h23"}).format(midnight);
 const from=hour==="01"?new Date(midnight.getTime()-86400000).toISOString().slice(0,10):date;
 const url="/api/live?sport="+sport+"&status="+status+"&date_from="+from+"&date_to="+date;
 const started=Date.now(),controller=new AbortController(),timeout=home?12000:15000,timer=setTimeout(()=>controller.abort(),timeout);
 const request=(window.SBLiveTransport?.fetch||fetch)(url,{cache:"no-store",priority:"high",signal:controller.signal});
 // Avoid unhandled failures if the user leaves before the deferred runtime starts.
 request.catch(()=>clearTimeout(timer));
 let taken=false;
 window.SBFirstFixtures=Object.freeze({take(path){
  if(taken||path!==url||Date.now()-started>=timeout)return null;
  taken=true;return request;
 }});
}catch{}
})();
