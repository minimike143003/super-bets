/* SUPER BETS — Matchday preview with real fixtures, date tabs and direct match links. */
(()=>{
"use strict";
const list=document.getElementById("sbHomeMatchList"),statusEl=document.getElementById("sbHomeMatchStatus"),countEl=document.getElementById("sbHomeMatchCount"),tabs=document.getElementById("sbHomeMatchTabs"),allLink=document.getElementById("sbHomeAllMatches");
if(!list||!statusEl||!countEl||!tabs||!allLink)return;
let mode="today",homeSport="football",homeState="all",requestEpoch=0,paintedDate="";
const sportTabs=document.getElementById("sbHomeSportTabs"),stateTabs=document.getElementById("sbHomeStateTabs");
const editions=new Map(),pending=new Map();
 const es=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const field=(g,keys,fallback="")=>{for(const k of keys){const v=g?.[k];if(v!==undefined&&v!==null&&v!=="")return v;}return fallback;};
 const name=(v,fallback)=>typeof v==="object"?String(field(v,["name","title","label"],fallback)):String(v||fallback);
 const normalize=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const priorities=[
 ["portuguese primeira liga","portuguese primeria liga","primeira liga","primeria liga","liga portugal betclic","liga portugal"],
 ["uefa champions league","champions league"],["uefa europa league","europa league"],["uefa conference league","uefa europa conference league","conference league"],["english premier league","premier league"],["spanish la liga","la liga","laliga"],["italian serie a","serie a"],["german bundesliga","bundesliga"],["french ligue 1","ligue 1"],["portuguese cup","taca de portugal"],["portuguese league cup","taca da liga"]
 ];
 const state=g=>{const v=normalize(field(g,["status","status_type","state","fixture_status","status_text"]));if(["live","inplay","in play","in progress","1h","2h","ht","halftime","half time","extra time","penalties","live now"].includes(v))return "live";if(/^(?:[1-4](?:st|nd|rd|th)? quarter|q[1-4]|[12](?:st|nd)? half|ot\d*|overtime(?: \d+)?|break)$/.test(v))return "live";if(["finished","ft","ended","complete","completed","after extra time","after penalties","aet","full time"].includes(v))return "finished";if(["upcoming","scheduled","not started","notstarted","ns","timed","fixture","pending","to start","pre match"].includes(v))return "upcoming";return "";};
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
 const rank=(g,modality=homeSport)=>{const n=normalize(comp(g));const leagues=modality==="basketball"?[["nba","national basketball association"],["euroleague","euro league","turkish airlines euroleague"],["portuguese basketball league","liga portuguesa de basquetebol","liga betclic","lpb"],["eurocup","euro cup"],["acb","liga acb","spanish liga acb"]]:priorities;const i=leagues.findIndex(x=>x.includes(n));return i===-1?99:i;};
 const dateFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"});
 const day=(date=new Date())=>{if(!Number.isFinite(date.getTime()))return "";const p=Object.fromEntries(dateFormat.formatToParts(date).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;};

 const timeLabel=(g,modality=homeSport)=>{const st=state(g);if(st==="live"){const stText=normalize(field(g,["status_text","status_label"],g.status));if(stText.includes("half time")||stText.includes("halftime")||stText.includes("intervalo")||normalize(g.status)==="ht")return "Intervalo";if(modality==="basketball"){const q=stText.match(/(?:^q([1-4])$|^([1-4])(?:st|nd|rd|th)? quarter$)/);if(q)return (q[1]||q[2])+"º período";return /^(ot\d*|overtime)/.test(stText)?"Prolongamento":"Ao vivo";}const m=field(g,["minute","elapsed","live_minute","match_minute"]);return m!==""&&/^\d{1,3}(?:\+\d{1,2})?$/.test(String(m))?String(m)+"′ · Ao vivo":"Ao vivo";}if(st==="finished")return "Final";const value=kick(g),d=new Date(value);return !value||/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(d.getTime())?"Hora por confirmar":d.toLocaleTimeString("pt-PT",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit"});};
 const logoURL=value=>{try{if(typeof value!=="string"||value.length>600)return "";const u=new URL(value);if(!["http:","https:"].includes(u.protocol)||u.username||u.password)return "";u.protocol="https:";return u.href;}catch{return "";}};
 const teamLogo=(g,side)=>{const nested=[g?.[side],g?.[side+"_team"],g?.["team_"+side]];return [g?.[side+"_logo"],g?.[side+"_team_logo"],...nested.flatMap(v=>v&&typeof v==="object"?[v.logo,v.logo_url,v.image]:[])].map(logoURL).find(Boolean)||"";};
 const initials=n=>{const words=String(n||"").trim().split(/\s+/).filter(Boolean);return (words.length>1?words.slice(0,2).map(p=>Array.from(p)[0]).join(""):Array.from(words[0]||"SB").slice(0,2).join("")).toUpperCase();};
 const team=(g,side)=>{const n=nameOf(g,side),logo=teamLogo(g,side);return '<span class="sb-home-preview-team '+side+'"><span class="sb-home-preview-crest" aria-hidden="true"><span>'+es(initials(n))+'</span>'+(logo?'<img loading="eager" decoding="async" src="'+es(logo)+'" alt="" onload="if(this.naturalWidth)this.parentElement.classList.add(\'has-logo\')" onerror="this.parentElement.dataset.failedAt=Date.now();this.remove()">':'')+'</span><b>'+es(n)+'</b></span>';};
 // A short live update may omit the logos that were present in the full fixture.
 // Keep only an earlier logo for the same fixture, side and matching team.
 function retainCrests(previous,next){
  if(!previous)return next;let result=next;
  for(const side of ["home","away"]){const current=nameOf(next,side),old=nameOf(previous,side),a=field(next,[side+"_slug",side+"_team_slug"]),b=field(previous,[side+"_slug",side+"_team_slug"]),url=teamLogo(previous,side);if(!teamLogo(next,side)&&url&&normalize(current)===normalize(old)&&!["casa","fora",""].includes(normalize(current))&&(!a||!b||String(a)===String(b))){if(result===next)result={...next};result[side+"_logo"]=url;}}
  return result;
 }
 function rowModel(g,d,modality=homeSport){const status=state(g),home=nameOf(g,"home"),away=nameOf(g,"away"),h=field(g,["home_score","score_home","home_goals","home_points"]),a=field(g,["away_score","score_away","away_goals","away_points"]),href=matchLink(g,d,modality),label=timeLabel(g,modality);return {g,key:modality+"|"+d+"|"+fixtureKey(g,modality),shape:JSON.stringify([href,home,away,teamLogo(g,"home"),teamLogo(g,"away")]),href,home,away,label,competition:comp(g),live:status==="live",score:status==="upcoming"?"VS":h!==""&&a!==""?String(h)+" : "+String(a):"—"};}
 const setText=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 function updateRows(models){
  const previous=new Map([...list.children].filter(el=>el.dataset.homeFixtureKey).map(el=>[el.dataset.homeFixtureKey,el]));const desired=new Set();const focused=document.activeElement,focusedKey=focused?.dataset?.homeFixtureKey;
  for(const [index,m] of models.entries()){
   let row=previous.get(m.key);const retry=row&&[...row.querySelectorAll(".sb-home-preview-crest[data-failed-at]")].some(el=>Date.now()-Number(el.dataset.failedAt)>=120000);
   if(!row||row.dataset.homeFixtureShape!==m.shape||retry){
    const old=row;row=document.createElement(m.href?"a":"div");row.className="sb-home-preview-row"+(m.href?" sb-home-match-link":"");row.dataset.homeFixtureKey=m.key;row.dataset.homeFixtureShape=m.shape;if(m.href)row.href=m.href;
    row.innerHTML='<div class="sb-home-preview-meta"><span></span><span></span></div><div class="sb-home-preview-scoreline">'+team(m.g,"home")+'<strong class="sb-home-preview-score"></strong>'+team(m.g,"away")+'</div>'+(m.href?'<span class="sb-home-match-arrow" aria-hidden="true">›</span>':"");
    if(old)old.replaceWith(row);
   }
   const meta=row.querySelector(".sb-home-preview-meta");setText(meta.children[0],m.competition);setText(meta.children[1],m.label);meta.children[1].classList.toggle("is-live",m.live);setText(row.querySelector(".sb-home-preview-score"),m.score);
   if(m.href){const label=m.home+" – "+m.away+", "+m.label+", abrir centro do jogo";if(row.getAttribute("aria-label")!==label)row.setAttribute("aria-label",label);}
   desired.add(row);if(list.children[index]!==row)list.insertBefore(row,list.children[index]||null);
  }
  for(const child of [...list.children])if(!desired.has(child))child.remove();
  if(focusedKey&&document.activeElement!==focused){[...desired].find(row=>row.dataset.homeFixtureKey===focusedKey&&row.tagName==="A")?.focus({preventScroll:true});}
 }


 const tomorrow=()=>{const d=new Date(day()+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)};
 const selectedDate=()=>mode==="tomorrow"?tomorrow():day();
 const snapshotKey="sb_public_fixtures_return_v1";
 const cacheKey=(d,modality=homeSport)=>modality+"|all|"+d;
 const dayStorage=d=>d===day()?snapshotKey:snapshotKey+":"+d;
 const validId=value=>/^[a-z0-9_-]{1,160}$/i.test(String(value||""));
 const nameOf=(g,side)=>name(field(g,side==="home"?["home","home_name","home_team","team_home"]:["away","away_name","away_team","team_away"]),side==="home"?"Casa":"Fora");
 function identity(g,modality=homeSport){
  const nested=g.match||g.fixture||{},path=String(field(g,["url","match_url","matchUrl"],"")).split(/[?#]/)[0].split("/").filter(Boolean);
  const slugOnly=modality==="basketball"&&path.at(-3)==="basketball"&&path.at(-2)==="match";
  const a=String(field(g,["id","match_id","fixture_id","event_id","matchId"],field(nested,["id","match_id","fixture_id"],slugOnly?"":path.at(-1)||"")));
  const b=String(field(g,["slug","match_slug","matchSlug"],field(nested,["slug","match_slug"],slugOnly?path.at(-1):path.at(-2)||"")));
  return {id:validId(a)&&!(modality==="basketball"&&a===b&&/[-_]vs[-_]/i.test(a))?a:"",slug:validId(b)&&b!=="match"?b:""};
 }
 function matchLink(g,d,modality=homeSport){const {id,slug}=identity(g,modality);if(!id&&!slug)return "";const q=new URLSearchParams({sport:modality,date:d,match:id||slug});if(id)q.set("matchId",id);if(slug)q.set("matchSlug",slug);return "/jogos?"+q;}
 function read(d,modality=homeSport){const key=cacheKey(d,modality);if(editions.has(key))return editions.get(key);try{const shared=window.SBFixtureCache?.read(key,300000);if(shared){editions.set(key,shared);return shared;}if(modality!=="football")return null;const raw=sessionStorage.getItem(dayStorage(d));if(!raw||raw.length>=700000)return null;const item=JSON.parse(raw),age=Date.now()-item.at;if(item.key===key&&age>=0&&age<300000&&Array.isArray(item.matches)){editions.set(key,item);return item;}}catch{}return null;}
 const fixtureKey=(g,modality=homeSport)=>{const x=identity(g,modality);return x.id||(x.slug?(modality==="basketball"?x.slug+"|"+kick(g):x.slug):[comp(g),kick(g),nameOf(g,"home"),nameOf(g,"away")].join("|"));};
 function mergeObserved(oldRows,newRows,retainMissing=false,modality=homeSport){
  const old=new Map((oldRows||[]).map(g=>[fixtureKey(g,modality),g])),out=new Map(retainMissing?old:[]);
  for(const g of newRows){const k=fixtureKey(g,modality),prev=old.get(k);const stale=prev&&((Number(prev._sbObservedAt)||0)>(Number(g._sbObservedAt)||0)||state(prev)==="finished"&&state(g)==="live"||state(prev)==="live"&&state(g)==="upcoming");out.set(k,stale?prev:retainCrests(prev,g));}
  return [...out.values()];
 }
 function write(d,matches,data,modality=homeSport){const prev=read(d,modality);matches=mergeObserved(prev?.matches,matches,!!(data.partial||data.sourceLimited),modality);
 const key=cacheKey(d,modality),item={key,at:Date.now(),matches,partial:!!data.partial,sourceLimited:!!data.sourceLimited};editions.set(key,item);for(const k of editions.keys())if(![day(),tomorrow()].includes(k.split("|").at(-1)))editions.delete(k);
 try{window.SBFixtureCache?.write(key,item);}catch{}return item;}
 function daySummary(rows,modality=homeSport){
  const seen=new Set(),matches=[],counts={all:0,live:0,upcoming:0,finished:0};
  for(const g of rows||[]){const st=state(g),k=fixtureKey(g,modality);if(!st||seen.has(k))continue;seen.add(k);matches.push(g);counts[st]++;counts.all++;}
  return {matches,counts};
 }
 function dayPicks(rows,filter,modality=homeSport){
  const order={live:0,upcoming:1,finished:2},time=(a,b)=>String(kick(a)||"9999").localeCompare(String(kick(b)||"9999"));
  const valid=daySummary(rows,modality).matches.filter(g=>filter==="all"||state(g)===filter);
  const candidates=valid.sort((a,b)=>order[state(a)]-order[state(b)]||(filter==="upcoming"?time(a,b)||rank(a,modality)-rank(b,modality):filter==="finished"?-time(a,b)||rank(a,modality)-rank(b,modality):rank(a,modality)-rank(b,modality)||time(a,b)));
  return candidates.slice(0,5);
 }
 function freshness(item,d){return item&&Date.now()-item.at<(d===day()?60000:300000);}
 function refreshControls(){
  tabs.querySelectorAll("[data-home-day]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.homeDay===mode)));
  sportTabs?.querySelectorAll("[data-home-sport]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.homeSport===homeSport)));
  stateTabs?.querySelectorAll("[data-home-state]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.homeState===homeState)));
  const q=new URLSearchParams({sport:homeSport,date:selectedDate()});if(homeState!=="all")q.set("status",homeState);allLink.href="/jogos?"+q;
  allLink.querySelector("span:first-child").textContent=homeState==="live"?"Ver todos os jogos em direto":homeState==="finished"?"Ver todos os resultados":homeState==="upcoming"?"Ver calendário de próximos jogos":mode==="tomorrow"?"Ver calendário de amanhã":"Ver calendário completo";
 }
 function paint(d,item,{updating=false,failed=false}={}){
  if(selectedDate()!==d||item&&item.key!==cacheKey(d))return;paintedDate=d;refreshControls();const dayLabel=mode==="tomorrow"?"Amanhã":"Hoje",summary=item?daySummary(item.matches):null;
  stateTabs?.querySelectorAll("[data-home-count]").forEach(el=>setText(el,summary?String(summary.counts[el.dataset.homeCount]):"—"));
  countEl.hidden=true;
  if(!item){list.setAttribute("aria-busy",String(!failed));list.innerHTML=failed?'<div class="sb-home-preview-message"><span>Não foi possível consultar os jogos.</span><button type="button" class="sb-home-fixture-retry" data-sb-home-fixture-retry>Tentar novamente</button></div>':'<p class="sb-home-preview-message">A consultar os encontros…</p>';statusEl.textContent=failed?"Dados temporariamente indisponíveis":dayLabel+" · a consultar calendário";return;}
  const picks=dayPicks(summary.matches,homeState);statusEl.textContent=dayLabel+" · "+(homeSport==="basketball"?"Basquetebol":"Futebol")+" · "+summary.counts.all+" "+(summary.counts.all===1?"jogo disponível":"jogos disponíveis")+(item.partial||item.sourceLimited?" · cobertura parcial":"")+(failed?" · sem atualização":updating?" · a atualizar":"");list.setAttribute("aria-busy","false");
  if(picks.length)updateRows(picks.map(g=>rowModel(g,d)));
  else{const message=failed||item.partial||item.sourceLimited?"O calendário ainda não está completo. Não há jogos disponíveis neste filtro.":homeState==="live"?"Não há jogos em direto neste momento.":homeState==="finished"?"Ainda não há resultados nesta data.":homeState==="upcoming"?"Não há próximos jogos nesta data.":"Ainda não há encontros disponíveis nesta data.";if(list.querySelector(".sb-home-preview-message")?.textContent!==message)list.innerHTML='<p class="sb-home-preview-message">'+message+'</p>';}
 }
 function fetchEdition(d,modality=homeSport){
  const key=cacheKey(d,modality);if(pending.has(key))return pending.get(key);
  const work=(async()=>{
   const midnight=new Date(d+"T00:00:00Z"),hour=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",hourCycle:"h23"}).format(midnight),from=hour==="01"?new Date(midnight.getTime()-86400000).toISOString().slice(0,10):d;
   const url="/api/live?sport="+modality+"&status=all&date_from="+encodeURIComponent(from)+"&date_to="+encodeURIComponent(d);const early=window.SBFirstFixtures?.take(url);const response=await (early||(window.SBLiveTransport?.fetch||fetch)(url,{cache:"no-store",signal:AbortSignal.timeout(12000)}));if(!response.ok)throw Error("Dados indisponíveis");const data=await response.json();if(!Array.isArray(data.matches))throw Error("Dados indisponíveis");
   if(d===day())window.SBNotifications?.observeFixtures(data.matches,modality,data.updatedAt,!data.partial&&!data.sourceLimited);
   const matches=data.matches.filter(g=>day(new Date(kick(g)))===d),item=write(d,matches,data,modality);
   if(d===day()&&modality==="football")window.SBHub?.homeUpdate(item.matches);
   return item;
  })();pending.set(key,work);work.finally(()=>{if(pending.get(key)===work)pending.delete(key);}).catch(()=>{});return work;
 }
 async function refresh(force=false){if(document.hidden||document.documentElement.dataset.sbView!=="home")return false;const d=selectedDate(),epoch=++requestEpoch,cached=read(d);paint(d,cached,{updating:!!cached&&(force||!freshness(cached,d))});
  if(cached&&!force&&freshness(cached,d))return true;
  try{const item=await fetchEdition(d);if(epoch===requestEpoch)paint(d,item);return true;}catch{if(epoch===requestEpoch)paint(d,read(d),{failed:true});return false;}
 }
 let pulsePending=false;
 async function livePulse(){if(pulsePending||document.hidden||navigator.connection?.saveData||navigator.onLine===false||document.documentElement.dataset.sbView!=="home"||mode==="tomorrow")return;
  const modality=homeSport,d=day(),key=cacheKey(d,modality),item=read(d,modality);if(!item||pending.has(key)||!item.matches.some(g=>state(g)==="live"||state(g)==="upcoming"&&Math.abs(Date.parse(kick(g))-Date.now())<10*60000)&&homeState!=="live")return;
  pulsePending=true;try{const midnight=new Date(d+"T00:00:00Z"),hour=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",hourCycle:"h23"}).format(midnight),from=hour==="01"?new Date(midnight.getTime()-86400000).toISOString().slice(0,10):d;
    const r=await (window.SBLiveTransport?.fetch||fetch)("/api/live?"+new URLSearchParams({sport:modality,status:"live",date_from:from,date_to:d}),{cache:"no-store",priority:"low",signal:AbortSignal.timeout(9000)});if(!r.ok)return;const data=await r.json();if(!Array.isArray(data.matches)||d!==day())return;
    window.SBNotifications?.observeFixtures(data.matches,modality,data.updatedAt,false,!data.partial&&!data.sourceLimited);
    const latest=read(d,modality);if(!latest||d!==day()||!data.matches.length)return;const matches=mergeObserved(latest.matches,data.matches.filter(g=>day(new Date(kick(g)))===d),true,modality);
    const next={...latest,matches};editions.set(key,next);if(modality==="football")window.SBHub?.homeUpdate(matches);if(homeSport===modality&&mode!=="tomorrow")paint(d,next);
  }catch{}finally{pulsePending=false;}
 }
 window.SBHomePullRefresh=()=>refresh(true);
 list.addEventListener("click",event=>{if(event.target.closest("[data-sb-home-fixture-retry]"))refresh(true);});
 window.addEventListener("online",()=>{if(document.documentElement.dataset.sbView==="home")refresh(true);});
 tabs.addEventListener("click",event=>{const b=event.target.closest("[data-home-day]");if(!b||!["today","tomorrow"].includes(b.dataset.homeDay)||b.dataset.homeDay===mode)return;mode=b.dataset.homeDay;homeState="all";refreshControls();refresh();});
 sportTabs?.addEventListener("click",event=>{const b=event.target.closest("[data-home-sport]");if(!b||!["football","basketball"].includes(b.dataset.homeSport)||homeSport===b.dataset.homeSport)return;homeSport=b.dataset.homeSport;homeState="all";refreshControls();refresh();});
 stateTabs?.addEventListener("click",event=>{const b=event.target.closest("[data-home-state]");if(!b||!["all","live","upcoming","finished"].includes(b.dataset.homeState)||homeState===b.dataset.homeState)return;homeState=b.dataset.homeState;refreshControls();refresh();});
 refreshControls();refresh();
 // Date tabs use the current Lisbon day, not the day at app launch.
 // Check rollover even while viewing tomorrow; retain the normal 5-min cache
 // for future fixtures and do not send extra requests while a tab is hidden.
 function maintainHomeDay(){
  if(document.hidden||document.documentElement.dataset.sbView!=="home")return;
  const d=selectedDate();if(paintedDate===d)return;
  if(navigator.onLine===false){paint(d,read(d),{failed:true});return;}
  refresh();
 }
 function maintainHomeEdition(){
  if(document.hidden||navigator.onLine===false||document.documentElement.dataset.sbView!=="home")return;
  const d=selectedDate();if(mode!=="tomorrow"||!freshness(read(d),d))refresh();
 }
 setInterval(maintainHomeEdition,60000);setInterval(()=>{maintainHomeDay();livePulse();},10000);
 window.addEventListener("hashchange",()=>{if(document.documentElement.dataset.sbView==="home")refresh();});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
})();

