/* SUPER BETS — Matchday preview with real fixtures, date tabs and direct match links. */
(()=>{
"use strict";
const list=document.getElementById("sbHomeMatchList"),statusEl=document.getElementById("sbHomeMatchStatus"),countEl=document.getElementById("sbHomeMatchCount"),tabs=document.getElementById("sbHomeMatchTabs"),allLink=document.getElementById("sbHomeAllMatches");
if(!list||!statusEl||!countEl||!tabs||!allLink)return;
let mode="today",lastRender="",requestEpoch=0;
const editions=new Map(),pending=new Map();
 const es=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const field=(g,keys,fallback="")=>{for(const k of keys){const v=g?.[k];if(v!==undefined&&v!==null&&v!=="")return v;}return fallback;};
 const name=(v,fallback)=>typeof v==="object"?String(field(v,["name","title","label"],fallback)):String(v||fallback);
 const normalize=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const priorities=[
 ["portuguese primeira liga","portuguese primeria liga","primeira liga","primeria liga","liga portugal betclic","liga portugal"],
 ["uefa champions league","champions league"],["uefa europa league","europa league"],["uefa conference league","uefa europa conference league","conference league"],["english premier league","premier league"],["spanish la liga","la liga","laliga"],["italian serie a","serie a"],["german bundesliga","bundesliga"],["french ligue 1","ligue 1"],["portuguese cup","taca de portugal"],["portuguese league cup","taca da liga"]
 ];
 const state=g=>{const v=normalize(field(g,["status","status_type","state","fixture_status","status_text"]));if(["live","inplay","in play","in progress","1h","2h","ht","halftime","half time","extra time","penalties","live now"].includes(v))return "live";if(["finished","ft","ended","complete","completed","after extra time","after penalties","aet","full time"].includes(v))return "finished";if(["upcoming","scheduled","not started","notstarted","ns","timed","fixture","pending","to start","pre match"].includes(v))return "upcoming";return "";};
 const comp=g=>name(field(g,["competition_name","competition","league_name","league"]),"Competição");
function matchKickoff(g){
 const dayValue=String(field(g,["date","match_date","fixture_date"],""));
 const raw=field(g,["time","start_time","kickoff","kickoff_at","scheduled_at","starting_at","timestamp","start_timestamp"],"");
 if(typeof raw==="number"||/^\d{10,13}$/.test(String(raw))){const n=Number(raw),d=new Date(n<1e12?n*1000:n);if(Number.isFinite(d.getTime()))return d.toISOString();}
 let value=String(raw||dayValue).trim();
 if(/^\d{1,2}:\d{2}(?::\d{2})?$/.test(value)&&/^\d{4}-\d{2}-\d{2}$/.test(dayValue))value=dayValue+"T"+value.padStart(5,"0");
 if(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value))value=value.replace(" ","T")+"Z";
 if(value&&Number.isFinite(new Date(value).getTime()))return value;
 return /^\d{4}-\d{2}-\d{2}$/.test(dayValue)?dayValue:"";
}

 const kick=matchKickoff;
 const rank=g=>{const n=normalize(comp(g));const i=priorities.findIndex(x=>x.includes(n));return i===-1?99:i;};
 const dateFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"});
 const day=(date=new Date())=>{if(!Number.isFinite(date.getTime()))return "";const p=Object.fromEntries(dateFormat.formatToParts(date).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;};

 const timeLabel=g=>{const st=state(g);if(st==="live"){const stText=normalize(field(g,["status_text","status_label"]));if(stText.includes("half time")||stText.includes("halftime")||stText.includes("intervalo")||normalize(g.status)==="ht")return "Intervalo";const m=field(g,["minute","elapsed","live_minute","match_minute"]);return m!==""&&/^\d{1,3}$/.test(String(m))?String(m)+"′ · Ao vivo":"Ao vivo";}if(st==="finished")return "Final";const d=new Date(kick(g));return Number.isNaN(d.getTime())?"Por começar":d.toLocaleTimeString("pt-PT",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit"});};
 const team=(g,side)=>{const home=side==="home",n=name(field(g,home?["home","home_name","home_team","team_home"]:["away","away_name","away_team","team_away"]),home?"Casa":"Fora"),raw=field(g,home?["home_logo","home_team_logo"]:["away_logo","away_team_logo"]),logo=typeof raw==="string"&&/^https?:\/\//i.test(raw)?raw:"";return '<span class="sb-home-preview-team '+side+'"><span class="sb-home-preview-crest"><span>'+es(n.slice(0,2).toUpperCase())+'</span>'+(logo?'<img loading="lazy" decoding="async" src="'+es(logo)+'" alt="" onerror="this.remove()">':'')+'</span><b>'+es(n)+'</b></span>';};

 const tomorrow=()=>{const d=new Date(day()+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)};
 const selectedDate=()=>mode==="tomorrow"?tomorrow():day();
 const snapshotKey="sb_public_fixtures_return_v1";
 const cacheKey=d=>"football|all|"+d;
 const dayStorage=d=>d===day()?snapshotKey:snapshotKey+":"+d;
 const validId=value=>/^[a-z0-9_-]{1,160}$/i.test(String(value||""));
 const nameOf=(g,side)=>name(field(g,side==="home"?["home","home_name","home_team","team_home"]:["away","away_name","away_team","team_away"]),side==="home"?"Casa":"Fora");
 function identity(g){
  const nested=g.match||g.fixture||{},path=String(field(g,["url","match_url","matchUrl"],"")).split("?")[0].split("/").filter(Boolean);
  const a=String(field(g,["id","match_id","fixture_id","event_id","matchId"],field(nested,["id","match_id","fixture_id"],path.at(-1)||"")));
  const b=String(field(g,["slug","match_slug","matchSlug"],field(nested,["slug","match_slug"],path.at(-2)||"")));
  return {id:validId(a)?a:"",slug:validId(b)?b:""};
 }
 function matchLink(g,d){const {id,slug}=identity(g);if(!id&&!slug)return "";const q=new URLSearchParams({sport:"football",date:d,match:id||slug});if(id)q.set("matchId",id);if(slug)q.set("matchSlug",slug);return "/jogos?"+q;}
 function read(d){if(editions.has(d))return editions.get(d);try{const shared=window.SBFixtureCache?.read(cacheKey(d),300000);if(shared){editions.set(d,shared);return shared;}const raw=sessionStorage.getItem(dayStorage(d));if(!raw||raw.length>=700000)return null;const item=JSON.parse(raw),age=Date.now()-item.at;if(item.key===cacheKey(d)&&age>=0&&age<300000&&Array.isArray(item.matches)){editions.set(d,item);return item;}}catch{}return null;}
 const fixtureKey=g=>{const x=identity(g);return x.id||x.slug||[comp(g),kick(g),nameOf(g,"home"),nameOf(g,"away")].join("|");};
 function mergeObserved(oldRows,newRows,retainMissing=false){
  const old=new Map((oldRows||[]).map(g=>[fixtureKey(g),g])),out=new Map(retainMissing?old:[]);
  for(const g of newRows){const k=fixtureKey(g),prev=old.get(k);const stale=prev&&((Number(prev._sbObservedAt)||0)>(Number(g._sbObservedAt)||0)||state(prev)==="finished"&&state(g)==="live"||state(prev)==="live"&&state(g)==="upcoming");out.set(k,stale?prev:g);}
  return [...out.values()];
 }
 function write(d,matches,data){const prev=read(d);matches=mergeObserved(prev?.matches,matches,!!(data.partial||data.sourceLimited));
 const item={key:cacheKey(d),at:Date.now(),matches,partial:!!data.partial,sourceLimited:!!data.sourceLimited};editions.set(d,item);for(const k of editions.keys())if(k!==day()&&k!==tomorrow())editions.delete(k);
 try{window.SBFixtureCache?.write(cacheKey(d),item);}catch{}return item;}
 function freshness(item,d){return item&&Date.now()-item.at<(d===day()?60000:300000);}
 function refreshControls(){
  tabs.querySelectorAll("[data-home-day]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.homeDay===mode)));
  const real=read(day()),live=real?.matches.filter(g=>state(g)==="live").length;
  const badge=tabs.querySelector("[data-home-live-count]");badge.hidden=!(live>0);badge.textContent=live||"";
  const q=new URLSearchParams({date:selectedDate()});if(mode==="live")q.set("status","live");allLink.href="/jogos?"+q;allLink.querySelector("span:first-child").textContent=mode==="live"?"Ver todos os jogos em direto":mode==="tomorrow"?"Ver calendário de amanhã":"Ver calendário completo";
 }
 function paint(d,item,{updating=false,failed=false}={}){
  if(selectedDate()!==d)return;refreshControls();const dayLabel=mode==="tomorrow"?"Amanhã":"Hoje";
  if(!item){countEl.hidden=true;lastRender="";list.setAttribute("aria-busy",String(!failed));list.innerHTML='<p class="sb-home-preview-message">'+(failed?"Não foi possível consultar os jogos.":"A consultar os encontros…")+'</p>';statusEl.textContent=failed?"Dados temporariamente indisponíveis":dayLabel+" · a consultar calendário";return;}
  const valid=item.matches.filter(g=>state(g)),live=valid.filter(g=>state(g)==="live").length,order={live:0,upcoming:1,finished:2},seen=new Set();
  const candidates=valid.filter(g=>mode!=="live"||state(g)==="live").sort((a,b)=>order[state(a)]-order[state(b)]||rank(a)-rank(b)||String(kick(a)).localeCompare(String(kick(b))));
  const picks=candidates.filter(g=>{const {id,slug}=identity(g);const k=id||slug||[comp(g),kick(g),nameOf(g,"home"),nameOf(g,"away")].join("|");if(seen.has(k))return false;seen.add(k);return true;}).slice(0,4);
  countEl.hidden=live===0;countEl.textContent=live+" ao vivo";statusEl.textContent=(mode==="live"?live+" "+(live===1?"jogo em direto":"jogos em direto"):dayLabel+" · "+valid.length+" "+(valid.length===1?"jogo disponível":"jogos disponíveis"))+(item.partial||item.sourceLimited?" · cobertura parcial":"")+(failed?" · sem atualização":updating?" · a atualizar":"");list.setAttribute("aria-busy","false");
  const sig=JSON.stringify([d,mode,picks.map(g=>[identity(g),comp(g),nameOf(g,"home"),nameOf(g,"away"),timeLabel(g),state(g),field(g,["home_score","score_home","home_goals","home_points"]),field(g,["away_score","score_away","away_goals","away_points"]),g.home_logo,g.away_logo])]);
  if(sig===lastRender)return;lastRender=sig;
  list.innerHTML=picks.length?picks.map(g=>{const st=state(g),h=field(g,["home_score","score_home","home_goals","home_points"]),a=field(g,["away_score","score_away","away_goals","away_points"]),score=st==="upcoming"?"VS":h!==""&&a!==""?String(h)+" : "+String(a):"—",href=matchLink(g,d);
   const inner='<div class="sb-home-preview-meta"><span>'+es(comp(g))+'</span><span class="'+(st==="live"?"is-live":"")+'">'+es(timeLabel(g))+'</span></div><div class="sb-home-preview-scoreline">'+team(g,"home")+'<strong class="sb-home-preview-score">'+es(score)+'</strong>'+team(g,"away")+'</div>'+(href?'<span class="sb-home-match-arrow" aria-hidden="true">›</span>':"");
   return href?'<a class="sb-home-preview-row sb-home-match-link" href="'+es(href)+'" aria-label="'+es(nameOf(g,"home")+" – "+nameOf(g,"away")+", "+timeLabel(g)+", abrir centro do jogo")+'">'+inner+'</a>':'<div class="sb-home-preview-row">'+inner+'</div>';
  }).join(""):'<p class="sb-home-preview-message">'+(mode==="live"?"Não há jogos em direto neste momento.":mode==="tomorrow"?"Ainda não há encontros disponíveis para amanhã.":"Não há encontros disponíveis para hoje.")+'</p>';
 }
 function fetchEdition(d){
  if(pending.has(d))return pending.get(d);
  const work=(async()=>{
   const midnight=new Date(d+"T00:00:00Z"),hour=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",hourCycle:"h23"}).format(midnight),from=hour==="01"?new Date(midnight.getTime()-86400000).toISOString().slice(0,10):d;
   const url="/api/live?sport=football&status=all&date_from="+encodeURIComponent(from)+"&date_to="+encodeURIComponent(d);const early=window.SBFirstFixtures?.take(url);const response=await (early||(window.SBLiveTransport?.fetch||fetch)(url,{cache:"no-store",signal:AbortSignal.timeout(12000)}));if(!response.ok)throw Error("Dados indisponíveis");const data=await response.json();if(!Array.isArray(data.matches))throw Error("Dados indisponíveis");
   if(d===day())window.SBNotifications?.observeFixtures(data.matches,"football",data.updatedAt,true);
   const matches=data.matches.filter(g=>day(new Date(kick(g)))===d),item=write(d,matches,data);
   if(d===day())window.SBHub?.homeUpdate(item.matches);
   return item;
  })();pending.set(d,work);work.finally(()=>{if(pending.get(d)===work)pending.delete(d);}).catch(()=>{});return work;
 }
 async function refresh(force=false){if(document.hidden||document.documentElement.dataset.sbView!=="home")return false;const d=selectedDate(),epoch=++requestEpoch,cached=read(d);paint(d,cached,{updating:!!cached&&(force||!freshness(cached,d))});
  if(cached&&!force&&freshness(cached,d))return true;
  try{const item=await fetchEdition(d);if(epoch===requestEpoch)paint(d,item);return true;}catch{if(epoch===requestEpoch)paint(d,read(d),{failed:true});return false;}
 }
 let pulsePending=false;
 async function livePulse(){if(pulsePending||document.hidden||navigator.connection?.saveData||navigator.onLine===false||document.documentElement.dataset.sbView!=="home"||mode==="tomorrow")return;
  const d=day(),item=read(d);if(!item||pending.has(d)||!item.matches.some(g=>state(g)==="live"||state(g)==="upcoming"&&Math.abs(Date.parse(kick(g))-Date.now())<10*60000)&&mode!=="live")return;
  pulsePending=true;try{const midnight=new Date(d+"T00:00:00Z"),hour=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",hourCycle:"h23"}).format(midnight),from=hour==="01"?new Date(midnight.getTime()-86400000).toISOString().slice(0,10):d;
    const r=await (window.SBLiveTransport?.fetch||fetch)("/api/live?"+new URLSearchParams({sport:"football",status:"live",date_from:from,date_to:d}),{cache:"no-store",priority:"low",signal:AbortSignal.timeout(9000)});if(!r.ok)return;const data=await r.json();if(!Array.isArray(data.matches))return;
    window.SBNotifications?.observeFixtures(data.matches,"football",data.updatedAt,false,true);
    const latest=read(d);if(!latest||d!==day()||!data.matches.length)return;const matches=mergeObserved(latest.matches,data.matches.filter(g=>day(new Date(kick(g)))===d),true);
    const next={...latest,matches};editions.set(d,next);window.SBHub?.homeUpdate(matches);if(mode!=="tomorrow")paint(d,next);
  }catch{}finally{pulsePending=false;}
 }
 window.SBHomePullRefresh=()=>refresh(true);
 tabs.addEventListener("click",event=>{const b=event.target.closest("[data-home-day]");if(!b||!["today","live","tomorrow"].includes(b.dataset.homeDay)||b.dataset.homeDay===mode)return;mode=b.dataset.homeDay;refreshControls();refresh();});
 refreshControls();refresh();
 setInterval(()=>{if(mode!=="tomorrow")refresh();},60000);setInterval(livePulse,10000);
 window.addEventListener("hashchange",()=>{if(document.documentElement.dataset.sbView==="home")refresh();});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
})();

