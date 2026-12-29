/* SUPER BETS — begin only the selected public calendar request during HTML parsing.
   Inlined in the two shells so it needs no additional network request. The runtime
   consumes this exact request once; unrelated views, account links and detail links
   never initiate a speculative calendar fetch. */
(()=>{
"use strict";
try{
 const path=location.pathname,home=/^\/(?:index\.html)?$/.test(path),games=/^\/(?:jogos|jogos\.html)\/?$/.test(path);
 if(!home&&!games||document.hidden||navigator.onLine===false)return;
 const q=new URLSearchParams(location.search);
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
