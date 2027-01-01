/* SUPER BETS — start the selected public screen during HTML parsing.
   Calendar and explicit match links are mutually exclusive. Inlined in the
   public shells; never initiate requests for account/recovery or unrelated views. */
(()=>{
"use strict";
try{
 const path=location.pathname,home=/^\/(?:index\.html)?$/.test(path),games=/^\/(?:jogos|jogos\.html)\/?$/.test(path);
 if(!home&&!games)return;
 const q=new URLSearchParams(location.search);
 if(games){
  // A single, public-only selection contract for both the early request
  // and deferred runtime. Direct links always override device preferences.
  const key="sb_calendar_sport_v1",sports=["football","basketball"],states=["all","live","upcoming","finished"],limit=30;
  const offset=(value,today)=>{
   if(!/^\d{4}-\d{2}-\d{2}$/.test(value||"")||!/^\d{4}-\d{2}-\d{2}$/.test(today||""))return null;
   const t=Date.parse(value+"T12:00:00Z"),base=Date.parse(today+"T12:00:00Z");
   if(!Number.isFinite(t)||!Number.isFinite(base)||new Date(t).toISOString().slice(0,10)!==value)return null;
   return Math.round((t-base)/86400000);
  };
  const validDate=(value,today)=>{const d=offset(value,today);return d!==null&&Math.abs(d)<=limit;};
  const initialSport=()=>{const requested=q.get("sport");if(sports.includes(requested))return requested;if(location.search||location.hash)return "football";try{const saved=localStorage.getItem(key);if(sports.includes(saved))return saved;}catch{}return "football";};
  const rememberSport=sport=>{if(sports.includes(sport))try{localStorage.setItem(key,sport);}catch{}};
  const query=(sport,status,date)=>new URLSearchParams({sport,status,date}).toString();
  const link=(sport,status,date)=>sports.includes(sport)&&states.includes(status)&&offset(date,date)===0?"/jogos?"+query(sport,status,date):"";
  function sync(sport,status,date){
   // Never rewrite match, club, search, login/recovery or other deep links.
   const current=new URLSearchParams(location.search),seen=new Set();
   if(location.hash)return false;
   for(const [k,v] of current){if(!["sport","status","date"].includes(k)||seen.has(k)||!v)return false;seen.add(k);}
   if(!link(sport,status,date))return false;
   try{history.replaceState(history.state,"",location.pathname+"?"+query(sport,status,date));return true;}catch{return false;}
  }
  window.SBCalendarState=Object.freeze({initialSport,rememberSport,validDate,offset,link,sync,limit});
 }
 if(document.hidden||navigator.onLine===false)return;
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
  sport=window.SBCalendarState.initialSport();
  if(["all","live","upcoming","finished"].includes(q.get("status")))status=q.get("status");
  const requested=q.get("date");
  if(window.SBCalendarState.validDate(requested,today))date=requested;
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
