
(()=>{
let sbPinnedCalendarDate="";
let sport="football",status="all",day=0,timer=null,searchTerm="",competitionFilter="",lastMatches=[],lastSidebarMatches=[],leagueBrowse=false,loadGeneration=0,datePinned=false;
const dailyCatalogueCache=new Map(),fixtureRangePending=new Map(),primaryFixtureCache=new Map();
let hubMine=false,hubFocusPrevious=null;
let activePrimaryKey='',lastPrimaryStarted=0,lastPaintedCatalogue=null,primaryLoadingKey='';
const title=document.getElementById("listTitle"),box=document.getElementById("matches"),label=document.getElementById("updateLabel");
const totalGames=document.getElementById("totalGames"),liveGames=document.getElementById("liveGames"),competitionCount=document.getElementById("competitionCount"),coverageCount=document.getElementById("coverageCount"),syncState=document.getElementById("syncState"),syncSub=document.getElementById("syncSub");
const searchInput=document.getElementById("liveMatchSearch"),competitionSelect=document.getElementById("liveCompetitionFilter"),clearFilters=document.getElementById("clearLiveFilters");
const sports={football:"⚽ Futebol",basketball:"🏀 Basquetebol"},states={live:"Ao vivo",upcoming:"Próximos",finished:"Terminados",all:"Todos"};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const field=(o,ks,def="")=>{for(const k of ks)if(o&&o[k]!==undefined&&o[k]!==null&&o[k]!=="")return o[k];return def;};
function sbFixtureRef(g,modality){
 const nested=g.match||g.fixture||{},path=String(field(g,["url","match_url","matchUrl"],"")).split(/[?#]/)[0].split("/").filter(Boolean);
 const basketball=modality==="basketball",slugOnly=basketball&&path.length===3&&path[0]==="basketball"&&path[1]==="match";
 const id=field(g,["id","match_id","fixture_id","event_id","matchId"],field(nested,["id","match_id","fixture_id"],slugOnly?"":path.at(-1)||""));
 const slug=field(g,["slug","match_slug","matchSlug"],field(nested,["slug","match_slug"],slugOnly?path.at(-1):path.at(-2)||""));
 return {id:String(id||""),slug:String(slug==="match"&&basketball?(slugOnly?path.at(-1):""):slug||"")};
}
function liveClockInfo(g){
 if(statusOf(g)==="upcoming")return {minute:null,label:kickoffLabel(g),paused:false};
 if(sport==="basketball")return {minute:null,label:mcStatus(g,"basketball"),paused:false};
 const raw=String(field(g,["live_minute","minute","elapsed"],"")).trim();
 const text=String(field(g,["status_text","status_label"],"")).trim();
 const paused=/half[ _-]?time|halftime|\bht\b|intervalo|break/i.test(text);
 const extra=raw.match(/^(\d{1,3})\s*\+\s*(\d{1,2})/);
 const numeric=raw.match(/^(\d{1,3})/);
 let minute=numeric?Number(numeric[1]):null;
 if(paused&&minute===null)minute=45;
 if(minute===null&&!paused){
  const kickoff=matchKickoff(g);
  const started=kickoff?new Date(kickoff).getTime():NaN;
  if(Number.isFinite(started)){const elapsed=Math.max(0,Math.floor((Date.now()-started)/60000));minute=/second|2nd|segunda/i.test(text)?45+Math.max(0,elapsed-60):Math.min(45,elapsed);}
 }
 const label=paused?(minute===null?45:minute)+"' · INTERVALO":extra?extra[1]+"'+ "+extra[2]:minute!==null?minute+"'":text;
 return {minute,label,paused:paused||/finished|ended|final/i.test(String(field(g,["status"],"")))};
}
function tickLiveClocks(){
 if(document.hidden||navigator.onLine===false)return;
 document.querySelectorAll('[data-live-clock="true"]').forEach(el=>{
  const base=Number(el.dataset.liveBase),started=Number(el.dataset.liveStart);
  if(!Number.isFinite(base)||!Number.isFinite(started))return;
  const target=el.querySelector(".fixture-card-time")||(!el.children.length?el:null);if(target){const next=(base+Math.min(1,Math.max(0,Math.floor((Date.now()-started)/60000))))+"'";if(target.textContent!==next)target.textContent=next;}
 });
}

function date(){return sbPinnedCalendarDate||addDaysISO(lisbonDay(new Date()),day);}
function addDaysISO(value,amount){const d=new Date(value+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+amount);return d.toISOString().slice(0,10);}
function renderLiveRadar(games){
const root=document.getElementById("liveRadar"),track=document.getElementById("liveRadarTrack"),count=document.getElementById("radarCount");
if(!root||!track)return;
const live=(Array.isArray(games)?games:[]).filter(g=>statusOf(g)==="live");
if(count)count.textContent=String(live.length).padStart(2,"0");
if(!live.length){if(track.querySelector(".live-radar-empty"))return;track.innerHTML='<div class="live-radar-empty"><span>◌</span><div><b>Sem jogos em direto neste momento</b><small>O radar atualiza automaticamente e mostra aqui os encontros assim que começarem.</small></div></div>';return;}
const radarMarkup=live.slice(0,12).map(g=>{
const home=field(g,["home","home_name","home_team","team_home"],"Equipa casa"),away=field(g,["away","away_name","away_team","team_away"],"Equipa visitante");
const hs=field(g,["home_score","score_home","home_goals","home_points"]),as=field(g,["away_score","score_away","away_goals","away_points"]);
const score=hs!==""&&as!==""?String(hs)+" : "+String(as):"—";
const clock=liveClockInfo(g),minute=clock.label||"EM DIRETO";
const comp=field(g,["competition_name","competition","league_name","league"],"Em direto");
const {id:matchId,slug}=sbFixtureRef(g,sport);
const homeLogo=field(g,["home_logo","home_team_logo"]),awayLogo=field(g,["away_logo","away_team_logo"]);
return '<button type="button" class="live-radar-card match-open" data-match-id="'+esc(matchId)+'" data-match-slug="'+esc(slug)+'" data-match-sport="'+sport+'" data-match-time="'+esc(matchKickoff(g))+'" data-home="'+esc(home)+'" data-away="'+esc(away)+'" data-score="'+esc(score)+'" data-home-logo="'+esc(homeLogo)+'" data-away-logo="'+esc(awayLogo)+'" data-competition="'+esc(comp)+'"><span class="live-radar-card-top"><i></i><b>EM DIRETO</b><small>'+esc(minute)+'</small></span><span class="live-radar-comp">'+esc(comp)+'</span><span class="live-radar-teams"><span>'+sbTeamBadgeHtml(home,homeLogo,"preview")+'<b>'+esc(home)+'</b></span><strong>'+esc(score)+'</strong><span>'+sbTeamBadgeHtml(away,awayLogo,"preview")+'<b>'+esc(away)+'</b></span></span><span class="live-radar-open">ABRIR CENTRO DO JOGO <em>↗</em></span></button>';
}).join("");
if(track.dataset.sbRadarMarkup!==radarMarkup||!track.querySelector(".live-radar-card")){const left=track.scrollLeft;track.dataset.sbRadarMarkup=radarMarkup;track.innerHTML=radarMarkup;track.scrollLeft=left;}
}
function renderLiveHeroSpotlight(games){
 const root=document.getElementById("liveHeroSpotlight");
 if(!root)return;
 const list=Array.isArray(games)?games:[];
 const rank={live:0,upcoming:1,finished:2};
 const chosen=[...list].sort((a,b)=>{
  const sa=String(field(a,["status"],"")).toLowerCase(),sb=String(field(b,["status"],"")).toLowerCase();
  if((rank[sa]??3)!==(rank[sb]??3))return (rank[sa]??3)-(rank[sb]??3);
  return String(field(a,["time","start_time","date"],"")).localeCompare(String(field(b,["time","start_time","date"],"")));
 })[0];
 if(!chosen){
  root.innerHTML='<div class="live-hero-placeholder"><span class="live-hero-empty-mark">—</span><b>Sem jogos para destacar</b><small>Altera o estado ou a data para consultar outros encontros.</small></div>';
  return;
 }
 const home=field(chosen,["home","home_name","home_team","team_home"],"Equipa casa"),away=field(chosen,["away","away_name","away_team","team_away"],"Equipa visitante");
 const hs=field(chosen,["home_score","score_home","home_goals","home_points"]),as=field(chosen,["away_score","score_away","away_goals","away_points"]);
 const hasScore=hs!==""&&as!=="",score=hasScore?String(hs)+" : "+String(as):"VS";
 const state=String(field(chosen,["status"],"")).toLowerCase(),clock=liveClockInfo(chosen);
 const stateText=state==="live"?(clock.label||"EM DIRETO"):state==="finished"?"TERMINADO":"PRÓXIMO JOGO";
 const comp=field(chosen,["competition_name","competition","league_name","league"],"Competição");
 const {id:matchId,slug}=sbFixtureRef(chosen,sport);
 const homeLogo=field(chosen,["home_logo","home_team_logo"]),awayLogo=field(chosen,["away_logo","away_team_logo"]);
 const rawTime=field(chosen,["time","start_time","date"],"");
 let time=stateText;
 if(state==="live")time=stateText;
 else if(state==="upcoming"&&rawTime){const parsed=new Date(rawTime);time=Number.isNaN(parsed.getTime())?String(rawTime):parsed.toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit"});}
 root.innerHTML='<button type="button" class="live-hero-match match-open" data-match-id="'+esc(matchId)+'" data-match-slug="'+esc(slug)+'" data-match-sport="'+sport+'" data-match-time="'+esc(matchKickoff(chosen))+'" data-home="'+esc(home)+'" data-away="'+esc(away)+'" data-score="'+esc(score)+'" data-home-logo="'+esc(homeLogo)+'" data-away-logo="'+esc(awayLogo)+'" data-competition="'+esc(comp)+'"><span class="live-hero-match-meta"><b class="'+(state==="live"?"is-live":state==="finished"?"is-finished":"")+'">'+esc(stateText)+'</b><small>'+esc(comp)+'</small></span><span class="live-hero-scoreline"><span class="live-hero-team">'+sbTeamBadgeHtml(home,homeLogo,"preview")+'<b>'+esc(home)+'</b></span><strong>'+esc(score)+'</strong><span class="live-hero-team">'+sbTeamBadgeHtml(away,awayLogo,"preview")+'<b>'+esc(away)+'</b></span></span><span class="live-hero-match-foot"><small>'+esc(time)+'</small><b>VER CENTRO DO JOGO <i>↗</i></b></span></button>';
}
function competitionFlag(country){
 const c=String(country||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 const flags={"algeria":"🇩🇿","argelia":"🇩🇿","bahrain":"🇧🇭","bahrein":"🇧🇭","ghana":"🇬🇭","iraq":"🇮🇶","iraque":"🇮🇶","jordan":"🇯🇴","jordania":"🇯🇴","libya":"🇱🇾","libia":"🇱🇾","oman":"🇴🇲","saudi arabia":"🇸🇦","arabia saudita":"🇸🇦","united arab emirates":"🇦🇪","uae":"🇦🇪","emirados arabes unidos":"🇦🇪","portugal":"🇵🇹","spain":"🇪🇸","espanha":"🇪🇸","england":"🏴","italy":"🇮🇹","italia":"🇮🇹","germany":"🇩🇪","alemanha":"🇩🇪","france":"🇫🇷","franca":"🇫🇷","netherlands":"🇳🇱","holanda":"🇳🇱","turkey":"🇹🇷","turquia":"🇹🇷","brazil":"🇧🇷","brasil":"🇧🇷","argentina":"🇦🇷","usa":"🇺🇸","united states":"🇺🇸","mexico":"🇲🇽","japan":"🇯🇵","japao":"🇯🇵","south korea":"🇰🇷","coreia do sul":"🇰🇷","scotland":"🏴","belgium":"🇧🇪","belgica":"🇧🇪","switzerland":"🇨🇭","suica":"🇨🇭","austria":"🇦🇹","greece":"🇬🇷","grecia":"🇬🇷","cyprus":"🇨🇾","chipre":"🇨🇾","morocco":"🇲🇦","marrocos":"🇲🇦","egypt":"🇪🇬","egito":"🇪🇬","south africa":"🇿🇦","africa do sul":"🇿🇦"};
 return flags[c]||"🌍";
}
function competitionInitials(name){
 const stop=new Set(["league","liga","premier","division","championship","cup","de","the"]);
 const words=String(name||"").replace(/[^A-Za-z0-9À-ÿ ]/g," ").trim().split(/\s+/).filter(Boolean);
 const useful=words.filter(w=>!stop.has(w.toLowerCase()));
 return (useful.length?useful:words).slice(0,2).map(w=>w[0]).join("").toUpperCase()||"LG";
}
function competitionBadgeInfo(game,name,country){
 const supplied=field(game,["competition_logo","league_logo","tournament_logo","competition_image","league_image"],"");
 const normal=String(name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt").replace(/[^a-z0-9]+/g," ").trim();
 const leagueLogos=[
  {id:39,names:["premier league","english premier league"]},
  {id:140,names:["la liga","laliga","primera division","spanish la liga"]},
  {id:78,names:["bundesliga","german bundesliga"]},
  {id:135,names:["serie a","italian serie a"]},
  {id:61,names:["ligue 1","french ligue 1"]},
  {id:94,names:["primeira liga","liga portugal","liga portugal betclic","portuguese primeira liga"]},
  {id:95,names:["liga portugal 2","liga portugal 2 meu super","segunda liga","portuguese segunda liga"]},
  {id:97,names:["taca da liga","portuguese league cup","league cup portugal","allianz cup"]},
  {id:2,names:["liga dos campeoes","uefa champions league","champions league"]},
  {id:3,names:["liga europa","uefa europa league","europa league"]},
  {id:848,names:["liga conferencia","uefa conference league","conference league"]},
  {id:5,names:["liga das nacoes","uefa nations league","nations league"]},
  {id:88,names:["eredivisie","dutch eredivisie","netherlands eredivisie"]},
  {id:45,names:["fa cup","english fa cup"]},
  {id:143,names:["taca de espanha","copa del rey"]},
  {id:96,names:["taca de portugal","portuguese cup"]}
 ];
 const canonical=mainLeagueDefinitions.find(l=>matchMainLeague(l,name,country))?.name;
 const canonicalNormal=normaliseLiveCompetition(canonical),countryNormal=normaliseLiveCompetition(country);
 const known=sport!=="football"?null:canonical?leagueLogos.find(x=>x.names.some(n=>normaliseLiveCompetition(n)===canonicalNormal)):leagueLogos.find(x=>[45,143].includes(x.id)&&x.names.some(n=>normal===normaliseLiveCompetition(n))&&(!countryNormal||(x.id===45?["england","inglaterra"].includes(countryNormal):["spain","espanha"].includes(countryNormal))));
 const mapped=known?"https://media.api-sports.io/football/leagues/"+known.id+".png":"";
 const suppliedUrl=supplied&&/^https:\/\//i.test(String(supplied))?String(supplied):"";
 const logo=mapped||suppliedUrl;
 return {logo,mapped,suppliedUrl,normal,known};
}
function competitionBadgeHtml(game,name,country){
 const {logo,mapped,suppliedUrl,normal,known}=competitionBadgeInfo(game,name,country);
 const countryCodes={"portugal":"PT","england":"EN","spain":"ES","espanha":"ES","germany":"DE","alemanha":"DE","italy":"IT","italia":"IT","france":"FR","franca":"FR","netherlands":"NL","holanda":"NL","scotland":"SCO","brazil":"BR","brasil":"BR","argentina":"AR","usa":"US","united states":"US","turkey":"TR","turquia":"TR","belgium":"BE","belgica":"BE","switzerland":"CH","suica":"CH","austria":"AT","greece":"GR","grecia":"GR","saudi arabia":"SA","arabia saudita":"SA","libya":"LY","libia":"LY","morocco":"MA","marrocos":"MA","japan":"JP","japao":"JP","south korea":"KR","coreia do sul":"KR"};
 const countryKey=String(country||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
 const fallback=esc(countryCodes[countryKey]||String(country||"").slice(0,2).toUpperCase()||"LG");
 const fallbackLabel=normal.includes("premier league")?"PL":(known?esc(competitionInitials(name)) : fallback);
 if(logo){
  const second=[suppliedUrl,mapped].find(url=>url&&url!==logo)||"";
  return '<span class="league-badge has-logo"><img src="'+esc(logo)+'" alt="" loading="lazy" decoding="async" data-fallback="'+esc(second)+'" data-final="'+fallbackLabel+'" onerror="if(this.dataset.fallback){this.src=this.dataset.fallback;this.dataset.fallback=\'\';}else{const parent=this.parentElement;if(parent){parent.classList.remove(\'has-logo\');parent.textContent=this.dataset.final||\'🏆\';}}"></span>';
 }
 return '<span class="league-badge">'+fallbackLabel+'</span>';
}
function sbTeamBadgeHtml(name,logo,kind="fixture"){
 const fallback=String(name||"").trim().split(/\s+/).filter(Boolean).slice(0,3).map(w=>w[0]).join("").toUpperCase()||"—";
 const css=kind==="fixture"?"team-placeholder":"";
 if(!/^https:\/\//i.test(String(logo||"")))return '<i class="'+css+'" aria-hidden="true">'+esc(fallback)+'</i>';
 return '<img'+(kind==="fixture"?' class="team-logo"':'')+' src="'+esc(logo)+'" alt="" loading="lazy" decoding="async" data-crest-text="'+esc(fallback)+'" data-crest-class="'+css+'" onerror="const fallback=document.createElement(\'i\');fallback.className=this.dataset.crestClass;fallback.setAttribute(\'aria-hidden\',\'true\');fallback.textContent=this.dataset.crestText;this.replaceWith(fallback);">';
}
function normaliseLiveCompetition(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
const mainLeagueDefinitions=[
["Liga Portugal Betclic","Portugal",["liga portugal betclic","primeira liga","liga portugal","portuguese primeira liga","portuguese primeria liga","primeria liga","liga betclic","liga portugal 1","liga nos"],["portugal"]],
["Taça da Liga","Portugal",["taca da liga","portuguese league cup","league cup portugal","league cup","allianz cup","taca da liga portugal"],["portugal"]],
["Taça de Portugal","Portugal",["taca de portugal","portuguese cup","portugal cup"],["portugal"]],
["Liga Portugal 2","Portugal",["liga portugal 2","liga portugal 2 meu super","segunda liga","portuguese segunda liga"],["portugal"]],
["Liga dos Campeões","Europa",["uefa champions league","champions league","liga dos campeoes"],["europe","europa","international","world"]],
["Liga Europa","Europa",["uefa europa league","europa league","liga europa"],["europe","europa","international","world"]],
["Liga Conferência","Europa",["uefa conference league","uefa europa conference league","conference league","europa conference league","liga conferencia"],["europe","europa","international","world"]],
["Liga das Nações","Europa",["uefa nations league","nations league","liga das nacoes"],["europe","europa","international","world"]],
["Premier League","Inglaterra",["premier league","english premier league","england premier league","premiership","epl"],["england","inglaterra","united kingdom","uk","gb"]],
["La Liga","Espanha",["la liga","laliga","primera division","spanish la liga","laliga ea sports","la liga ea sports","liga santander"],["spain","espanha"]],
["Serie A","Itália",["serie a","italian serie a","serie a enilive","serie a tim"],["italy","italia"]],
["Bundesliga","Alemanha",["bundesliga","german bundesliga","1 bundesliga"],["germany","alemanha"]],
["Ligue 1","França",["ligue 1","french ligue 1","ligue 1 mcdonald s"],["france","franca"]],
["Eredivisie","Países Baixos",["eredivisie","dutch eredivisie","netherlands eredivisie","vriendenloterij eredivisie"],["netherlands","paises baixos","holland"]]
].map(([name,country,aliases,countries])=>({name,country,key:name+"|"+country,aliases,countries}));
// Keep major competitions ahead of high-volume minor leagues without dropping any fixtures.
const sbMainCompetitionOrder=new Map([
 "Liga Portugal Betclic|Portugal","Liga dos Campeões|Europa","Liga Europa|Europa","Liga Conferência|Europa",
 "Premier League|Inglaterra","La Liga|Espanha","Serie A|Itália","Bundesliga|Alemanha","Ligue 1|França",
 "Taça de Portugal|Portugal","Taça da Liga|Portugal","Eredivisie|Países Baixos","Liga Portugal 2|Portugal","Liga das Nações|Europa"
].map((key,i)=>[key,i]));
// Editorial priority for the Portuguese audience; no dependence on fixture volume or status.
const sbAdditionalLeagueRanks=[
 [20,"world|international|mundo|europe|europa","fifa world cup|world cup|uefa european championship|euro|european championship"],
 [21,"south america|south america international|international|world|america do sul","copa libertadores|conmebol libertadores"],
 [22,"netherlands|paises baixos|holland","eredivisie"],
 [23,"belgium|belgica","belgian pro league|jupiler pro league|first division a|pro league"],
 [24,"turkey|turkiye|turquia","turkish super lig|super lig|super league"],
 [25,"scotland|escocia","scottish premiership|scottish premier league|premiership"],
 [26,"brazil|brasil","brazilian serie a|brasileirao serie a|serie a|campeonato brasileiro serie a"],
 [27,"argentina","argentine primera division|argentina primera division|primera division|liga profesional"],
 [28,"usa|united states|estados unidos|united states of america|canada","major league soccer|mls|usa major league soccer"],
 [29,"mexico","liga mx|mexican liga mx|mexican primera division"],
 [30,"saudi arabia|arabia saudita","saudi pro league|saudi professional league|saudi arabia pro league"],
 [31,"europe|europa|international|world","uefa women s champions league|uefa womens champions league|women s champions league"],
 [32,"england|inglaterra","fa women s super league|english women s super league|women s super league|women s super league 1|wsl"],
 [33,"portugal","liga bpi|campeonato nacional feminino|portuguese women s league"],
 [100,"england|inglaterra","english fa cup|fa cup|english league cup|efl cup|carabao cup"],
 [101,"spain|espanha","copa del rey|spanish copa del rey|spanish super cup|supercopa de espana"],
 [102,"italy|italia","coppa italia|italian cup|italian super cup"],
 [103,"germany|alemanha","dfb pokal|german cup|german dfb pokal"],
 [104,"france|franca","coupe de france|french cup"],
 [110,"england|inglaterra","english football league championship|english league championship|efl championship|english championship|championship"],
 [111,"spain|espanha","spanish segunda division|segunda division|la liga 2|laliga 2|laliga hypermotion"],
 [112,"italy|italia","italian serie b|serie b"],
 [113,"germany|alemanha","2 bundesliga|german bundesliga 2|german 2 bundesliga|bundesliga 2"],
 [114,"france|franca","french ligue 2|ligue 2"],
 [115,"portugal","liga 3|portuguese liga 3|campeonato de portugal"],
 [120,"south america|america do sul|international|world","copa sudamericana|conmebol sudamericana"],
 [121,"world|international|mundo","fifa club world cup|club world cup"],
 [122,"asia|international|world","afc champions league|afc champions league elite"],
 [123,"africa|international|world","caf champions league|africa cup of nations|afcon"],
 [130,"england|inglaterra","english football league one|english league one|efl league one|league one"],
 [131,"england|inglaterra","english football league two|english league two|efl league two|league two"],
 [132,"netherlands|paises baixos","eerste divisie|dutch eerste divisie"],
 [140,"denmark|dinamarca","danish superliga|superliga"],
 [141,"austria","austrian bundesliga|bundesliga"],
 [142,"switzerland|suica","swiss super league|super league"],
 [143,"greece|grecia","greek super league|super league"],
 [144,"norway|noruega","norwegian eliteserien|eliteserien"],
 [145,"sweden|suecia","swedish allsvenskan|allsvenskan"],
 [146,"poland|polonia","polish ekstraklasa|ekstraklasa"],
 [147,"czech republic|czechia|chequia","czech first league|first league"],
 [148,"japan|japao","japanese j1 league|j1 league|j league"],
 [149,"south korea|coreia do sul","k league 1|korean k league 1"],
 [150,"australia","a league|a league men|australian a league"],
 [151,"brazil|brasil","brazilian serie b|serie b|copa do brasil"],
 [152,"argentina","copa argentina|primera nacional"]
];
const sbEditorialRankCache=new Map();
function sbCompetitionPriority(key){
 const fixed=sbMainCompetitionOrder.get(key);if(fixed!==undefined)return fixed;
 if(sbEditorialRankCache.has(key))return sbEditorialRankCache.get(key);
 const [rawName,rawCountry]=String(key||"").split("|"),name=normaliseLiveCompetition(rawName),country=normaliseLiveCompetition(rawCountry);
 let rank=1000;
 for(const [priority,countries,names] of sbAdditionalLeagueRanks){if(countries.split("|").includes(country)&&names.split("|").includes(name)){rank=priority;break;}}
 if(rank===1000){
  const youth=/\b(u\s?\d{2}|under\s?\d{2}|youth|junior|reserve|reserves|sub\s?\d{2}|academ(y|ia))\b/.test(name);
  const friendly=/\b(friendly|friendlies|amistoso)\b/.test(name);
  const majorCountry=/^(portugal|england|inglaterra|spain|espanha|italy|italia|germany|alemanha|france|franca|netherlands|paises baixos|brazil|brasil|argentina)$/.test(country);
  rank=youth?1600:friendly?1500:majorCountry?1000:1100;
  if(/^(nba|national basketball association)$/.test(name))rank=0;
  if(/^(euroleague|euro league|eurocup|euro cup)$/.test(name))rank=1;
 }
 sbEditorialRankCache.set(key,rank);return rank;
}
function sbRankedFixtureSections(games,keyOf){
 const buckets=[{key:"priority",title:"Principais ligas",games:[],ranked:true},{key:"secondary",title:"Outras ligas e taças",games:[],ranked:true},{key:"other",title:"Restantes competições",games:[],ranked:true}];
 for(const game of games){const rank=sbCompetitionPriority(keyOf(game));buckets[rank<100?0:rank<1000?1:2].games.push(game);}
 return buckets.filter(x=>x.games.length);
}
const leagueSlugs={"Liga Portugal Betclic":"portuguese-primeria-liga","Taça da Liga":"portuguese-league-cup","Taça de Portugal":"portuguese-cup","Liga Portugal 2":"liga-portugal-2","Liga dos Campeões":"uefa-champions-league","Liga Europa":"uefa-europa-league","Liga Conferência":"uefa-europa-conference-league","Liga das Nações":"uefa-nations-league","Premier League":"english-premier-league","La Liga":"spanish-la-liga","Serie A":"italian-serie-a","Bundesliga":"bundesliga","Ligue 1":"french-ligue-1","Eredivisie":"netherlands-eredivisie"};
let leagueHubTab="fixtures",hubSelection=null,leagueDateFilter="",lastHubContentKey="",lastHubHeaderKey="",lastHubTabsKey="",lastHubToolsKey="";
const hubSearchValues=new Map();
let leagueTableView="compact";
const fixtureDayFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"});
function lisbonDay(d){if(!Number.isFinite(d.getTime()))return "";const p=Object.fromEntries(fixtureDayFormat.formatToParts(d).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;}
const fixtureDayMemo=new WeakMap();
function fixtureDay(g){if(!g||typeof g!=="object")return "";const cached=fixtureDayMemo.get(g);if(cached!==undefined)return cached;const value=matchKickoff(g),result=value?lisbonDay(new Date(value)):"";fixtureDayMemo.set(g,result);return result;}
function fixtureDayName(day){if(!day)return "Data por confirmar";const d=new Date(day+"T12:00:00Z");if(!Number.isFinite(d.getTime()))return "Data por confirmar";const label=d.toLocaleDateString("pt-PT",{timeZone:"Europe/Lisbon",weekday:"long",day:"numeric",month:"long"});return label.charAt(0).toUpperCase()+label.slice(1);}
function hubDateOptions(games){const map=new Map();for(const game of games){const day=fixtureDay(game);if(!day)continue;const item=map.get(day)||{day,all:0,finished:0};item.all++;if(statusOf(game)==="finished")item.finished++;map.set(day,item);}return [...map.values()].sort((a,b)=>a.day.localeCompare(b.day));}
function hubSearchToolbar(placeholder){const key=hubSelection?leagueDataKey(hubSelection,leagueHubTab):"";const val=hubSearchValues.get(key)||"";return '<div class="lh-searchbar"><label class="lh-search-label"><span aria-hidden="true">⌕</span><input type="search" data-hub-search placeholder="'+esc(placeholder)+'" aria-label="'+esc(placeholder)+'" value="'+esc(val)+'" autocomplete="off"></label><button type="button" class="lh-search-clear" data-hub-clear aria-label="Limpar pesquisa" '+(!val?'disabled':'')+'>Limpar</button><span class="lh-search-count" aria-live="polite"></span></div><div class="lh-search-empty" hidden>Nenhum resultado corresponde à tua pesquisa.</div>';}
function applyHubSearch(){
 const input=hubContent.querySelector("[data-hub-search]");if(!input)return;
 const q=normaliseLiveCompetition(input.value),parts=q.split(" ").filter(Boolean);
 const rows=[...hubContent.querySelectorAll(".lh-table tbody tr")];let count=0;
 for(const row of rows){const hay=normaliseLiveCompetition(row.textContent);const match=parts.every(t=>hay.includes(t));row.hidden=!match;if(match)count++;}
 for(const section of hubContent.querySelectorAll(".lh-table-section"))section.hidden=![...section.querySelectorAll("tbody tr")].some(row=>!row.hidden);
 const blank=hubContent.querySelector(".lh-search-empty");if(blank)blank.hidden=count>0;
 const countEl=hubContent.querySelector(".lh-search-count");if(countEl)countEl.textContent=q?count+" de "+rows.length:rows.length+" resultados";
 const clear=hubContent.querySelector("[data-hub-clear]");if(clear)clear.disabled=!input.value;
}

const leagueCalendarCache=new Map(),leagueHubCache=new Map(),leagueHubPending=new Set(),leagueHubErrors=new Map();
let calendarRevision=0,fixtureIndexCache=null,fixtureIndexSequence=0,sidebarPaintKey="",selectPaintRevision=0,railPaintRevision=0,overviewPaintRevision=0;
const leaguePublicCacheKey="sb_league_public_cache_v1",leaguePublicCacheRecords=new Map();
try{const saved=JSON.parse(sessionStorage.getItem(leaguePublicCacheKey)||"[]"),now=Date.now();for(const record of Array.isArray(saved)?saved:[]){if(!record||record.expires<=now||!record.key||!record.payload)continue;leaguePublicCacheRecords.set(record.key,record);if(record.kind==="calendar"){leagueCalendarCache.set(record.key,record.payload);calendarRevision++;}else if(record.kind==="data")leagueHubCache.set(record.key,record.payload);}}catch(e){}
function rememberPublicLeague(kind,key,payload,ttl){const record={kind,key,payload,expires:Date.now()+ttl};leaguePublicCacheRecords.delete(key);leaguePublicCacheRecords.set(key,record);try{const records=[...leaguePublicCacheRecords.values()].filter(r=>r.expires>Date.now()).slice(-8);while(records.length&&JSON.stringify(records).length>600000)records.shift();sessionStorage.setItem(leaguePublicCacheKey,JSON.stringify(records));}catch(e){}}

const sbLeagueGroupState=new Map();
const sbLeagueScopes=new Map();
function sbCurrentLeagueScope(){return sbLeagueScopes.get(sport)||"all";}
const sbLeagueSearchKey=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt").trim();
const sbLeagueCountries={england:"Inglaterra",spain:"Espanha",italy:"Itália",germany:"Alemanha",france:"França",netherlands:"Países Baixos",scotland:"Escócia",wales:"País de Gales","northern ireland":"Irlanda do Norte",ireland:"Irlanda",brazil:"Brasil",belgium:"Bélgica",greece:"Grécia",turkey:"Turquia",switzerland:"Suíça",austria:"Áustria",morocco:"Marrocos",egypt:"Egito",algeria:"Argélia",tunisia:"Tunísia","saudi arabia":"Arábia Saudita","united arab emirates":"Emirados Árabes Unidos",japan:"Japão","south korea":"Coreia do Sul",australia:"Austrália",china:"China","hong kong, china":"Hong Kong",cyprus:"Chipre","south africa":"África do Sul",poland:"Polónia",denmark:"Dinamarca",sweden:"Suécia",norway:"Noruega",finland:"Finlândia",czechia:"Chéquia",iceland:"Islândia",vietnam:"Vietname",thailand:"Tailândia",india:"Índia",malaysia:"Malásia",indonesia:"Indonésia",jordan:"Jordânia",iraq:"Iraque",libya:"Líbia",ethiopia:"Etiópia",zambia:"Zâmbia",qatar:"Catar",israel:"Israel",syria:"Síria",bahrain:"Bahrein",senegal:"Senegal",cameroon:"Camarões",sudan:"Sudão",niger:"Níger",chile:"Chile",mexico:"México",peru:"Peru",azerbaijan:"Azerbaijão",international:"Internacional",world:"Internacional",europe:"Europa"};
function sbLeagueCountryName(value){return sbLeagueCountries[sbLeagueSearchKey(value)]||String(value||"Internacional");}
let sbOtherCountriesOpen=false;
function sbApplyLeagueSearch(sidebar,query){
 if(!sidebar)return;
 const q=sbLeagueSearchKey(query),scroller=sidebar.querySelector(".sbx-league-groups");
 if(!scroller)return;
 const scope=sbCurrentLeagueScope(),mode=sidebar.dataset.renderedMode||"all",favorites=mode==="favorites",nav=sidebar.querySelector(".sbx-scope-nav");
 if(nav){nav.hidden=favorites;for(const btn of nav.querySelectorAll("button[data-league-scope]")){const selected=!q&&btn.dataset.leagueScope===scope;btn.classList.toggle("active",selected);btn.setAttribute("aria-pressed",String(selected));}}
 const optionSummary=sidebar.querySelector(".sbx-league-options summary small");if(optionSummary){const modeLabel=({live:"Ao vivo",upcoming:"Próximas",favorites:"Favoritas"})[mode]||"",scopeLabel=favorites?"":({portugal:"Portugal",europe:"Europa",major:"Top ligas",countries:"Países"})[scope]||"";optionSummary.textContent=[modeLabel,scopeLabel].filter(Boolean).join(" · ")||"Todas";}
 const clear=document.getElementById("liveLeagueSearchClear");if(clear)clear.hidden=!q;
 const info=sidebar.querySelector(".sbx-browse-caption");if(info){info.hidden=!q;info.textContent=favorites?"A pesquisar nas favoritas":mode==="all"?"A pesquisar em todas as ligas":"A pesquisar nas ligas deste filtro";}
 let hits=0,visibleGroups=0;
 for(const group of scroller.querySelectorAll(".sbx-league-group")){
 const key=group.dataset.groupKey,head=group.querySelector("[data-league-group]"),body=group.querySelector(".sbx-group-body"),rows=[...body.querySelectorAll(".sbx-league-entry")],groupMatch=!!q&&sbLeagueSearchKey(group.dataset.groupLabel).includes(q);
 const groupType=key.slice(key.indexOf("|")+1),country=groupType.startsWith("country:"),scoped=!q&&!favorites&&scope!=="all",inScope=!scoped||groupType===scope||(scope==="countries"&&country);
 let count=0;for(const row of rows){const match=!q||groupMatch||sbLeagueSearchKey(row.textContent+" "+(row.dataset.search||"")).includes(q);row.hidden=!match;if(match)count++;}
 group.hidden=!inScope||(!!q&&!count);if(!group.hidden){hits+=count;visibleGroups++;}
 const isActive=!!body.querySelector(".sbx-league-row.is-active"),direct=scoped&&scope!=="countries",open=q?count>0:direct?true:(sbLeagueGroupState.has(key)?sbLeagueGroupState.get(key):group.dataset.defaultOpen==="true"||isActive);
 group.classList.toggle("sbx-direct-group",direct);head.setAttribute("aria-expanded",String(open));head.disabled=direct;body.hidden=!open;group.classList.toggle("is-open",open);head.querySelector(".sbx-group-count").textContent=String(q?count:rows.length);
 }
 const countryList=scroller.querySelector(".sbx-other-country-list");
 if(countryList){const countries=[...countryList.querySelectorAll(".sbx-country-group")].filter(g=>!g.hidden);countryList.hidden=!countries.length;countryList.open=!!q||scope==="countries"||countries.some(g=>g.querySelector(".sbx-league-row.is-active"))||sbOtherCountriesOpen;const count=countryList.querySelector(".sbx-other-country-count");if(count)count.textContent=String(countries.length);countryList.querySelector("summary").onclick=()=>{if(!q&&scope!=="countries")sbOtherCountriesOpen=!countryList.open;};}
 scroller.querySelector(".sbx-query-empty")?.remove();
 const baseEmpty=scroller.querySelector(".sbx-base-empty");if(baseEmpty)baseEmpty.hidden=!!q;
 if((q&&!hits)||(!q&&!visibleGroups&&!baseEmpty)){const empty=document.createElement("div");empty.className="sbx-search-empty sbx-query-empty";empty.innerHTML=q?'<b>Não encontrámos essa competição</b><span>Experimenta outro nome ou país.</span>':'<b>Sem ligas nesta categoria</b><span>Escolhe outra categoria ou altera o filtro.</span>';scroller.append(empty);}
}
function readFixtureCompetition(g){let c=field(g,["competition_name","competition","league_name","league"],"Outras competições");if(typeof c==="object")c=field(c,["name","title"],"Outras competições");return String(c);}
function readFixtureCountry(g){let c=field(g,["country","country_name","competition_country","league_country"],"");if(c&&typeof c==="object")c=field(c,["name","title"],"");return String(c||"");}
function indexFixtures(allGames,catalogue,modality){
 if(fixtureIndexCache&&fixtureIndexCache.allGames===allGames&&fixtureIndexCache.catalogue===catalogue&&fixtureIndexCache.modality===modality&&fixtureIndexCache.calendarRevision===calendarRevision)return fixtureIndexCache;
 const supplement=[...leagueCalendarCache.values()].filter(x=>x.sport===modality).flatMap(x=>x.matches||[]);
 const sidebarGames=mergeFixtures(supplement,catalogue,allGames);
 const definitions=modality==="football"?mainLeagueDefinitions:[];
 const meta=new WeakMap(),canonicalByRaw=new Map(),sampleByKey=new Map();
 const info=g=>{let m=meta.get(g);if(m)return m;const name=readFixtureCompetition(g),country=readFixtureCountry(g),raw=name+"|"+country;let canonical=canonicalByRaw.get(raw);if(!canonical){canonical=definitions.find(l=>matchMainLeague(l,name,country))?.key||raw;canonicalByRaw.set(raw,canonical);}m={name,country,raw,canonical,state:statusOf(g)};meta.set(g,m);return m;};
 const build=games=>{const options=new Map(),byKey=new Map();let live=0,upcoming=0;
  for(const g of games){const m=info(g),old=options.get(m.raw)||{name:m.name,country:m.country,count:0,live:0,upcoming:0,finished:0};old.count++;if(m.state==="live"){old.live++;live++;}else if(m.state==="upcoming"){old.upcoming++;upcoming++;}else if(m.state==="finished")old.finished++;options.set(m.raw,old);
   for(const key of m.canonical===m.raw?[m.raw]:[m.raw,m.canonical]){if(!byKey.has(key))byKey.set(key,[]);byKey.get(key).push(g);if(!sampleByKey.has(key))sampleByKey.set(key,g);}
  }return {options,byKey,live,upcoming};};
 const side=build(sidebarGames),primary=build(allGames);
 const fixedLeagues=[...definitions].sort((a,b)=>sbCompetitionPriority(a.key)-sbCompetitionPriority(b.key)).map(league=>{const games=side.byKey.get(league.key)||[],item={name:league.name,country:league.country,count:games.length,live:0,upcoming:0,finished:0};const keys=new Set();for(const g of games){const m=info(g);keys.add(m.raw);if(Object.hasOwn(item,m.state)&&typeof item[m.state]==="number")item[m.state]++;}return {key:league.key,item,fixed:true,keys:[...keys],league};});
 const fixedKeys=new Set(fixedLeagues.flatMap(x=>x.keys));
 const otherLeagues=[...side.options.entries()].filter(([key])=>!fixedKeys.has(key)).sort((a,b)=>sbCompetitionPriority(a[0])-sbCompetitionPriority(b[0])||a[1].name.localeCompare(b[1].name,"pt")||a[1].country.localeCompare(b[1].country,"pt")).map(([key,item])=>({key,item,fixed:false}));
 fixtureIndexCache={revision:++fixtureIndexSequence,allGames,catalogue,modality,calendarRevision,sidebarGames,info,side,primary,fixedLeagues,fixedKeys,otherLeagues,sampleByKey,definitions};return fixtureIndexCache;
}
const europeanLeagueNames=["Liga dos Campeões","Liga Europa","Liga Conferência"],euroStorageKey="sb_uefa_public_calendars_v2";
let euroPrefetchAt=0,leagueUiReady=false,euroRenderQueued=false;
const euroFresh=(cal)=>!!cal&&cal.planVersion===6&&Date.now()-Number(cal.fetchedAt||0)<(cal.partial?300000:1800000);
try{const saved=JSON.parse(localStorage.getItem(euroStorageKey)||"{}");for(const name of europeanLeagueNames){const key="football|"+leagueSlugs[name],cal=saved[key];if(cal&&Array.isArray(cal.matches)&&Date.now()-Number(cal.fetchedAt||0)<86400000&&Number(cal.fetchedAt||0)>Number(leagueCalendarCache.get(key)?.fetchedAt||0)){leagueCalendarCache.set(key,cal);calendarRevision++;}}}catch(e){}
function rememberEuroCalendar(ctx,calendar){try{const saved=JSON.parse(localStorage.getItem(euroStorageKey)||"{}");saved[calendarKey(ctx)]=calendar;const compact={};for(const name of europeanLeagueNames){const key="football|"+leagueSlugs[name],cal=saved[key];if(cal&&Date.now()-Number(cal.fetchedAt||0)<86400000)compact[key]=cal;}if(JSON.stringify(compact).length<900000)localStorage.setItem(euroStorageKey,JSON.stringify(compact));}catch(e){}}
async function prefetchEuroCalendars(){if(document.hidden||detailSession||primaryLoadingKey||lastMatches.some(g=>statusOf(g)==="live")||navigator.connection?.saveData||/^(slow-2g|2g)$/.test(navigator.connection?.effectiveType||"")||!leagueUiReady||sport!=="football"||Date.now()-euroPrefetchAt<180000)return;euroPrefetchAt=Date.now();for(const name of europeanLeagueNames){if(document.hidden||detailSession||primaryLoadingKey||sport!=="football")break;const definition=mainLeagueDefinitions.find(l=>l.name===name);if(!definition)continue;const ctx={sport:"football",key:definition.key,name,country:definition.country,slug:leagueSlugs[name],definition};const cached=leagueCalendarCache.get(calendarKey(ctx));if(!euroFresh(cached))await requestLeagueData(ctx,"calendar",!!cached||leagueHubErrors.has(leagueDataKey(ctx,"calendar")));}}
const calendarKey=ctx=>ctx.sport+"|"+ctx.slug;
const leagueDataKey=(ctx,section)=>calendarKey(ctx)+"|"+section;
const isEuropeanClub=ctx=>/^uefa-(champions-league|europa-league|europa-conference-league)$/.test(ctx.slug);
const hubEl=document.getElementById("leagueHub"),hubContent=document.getElementById("leagueHubContent");
function hubRead(o,keys,def=""){if(!o||typeof o!=="object")return def;const norm=k=>String(k).toLowerCase().replace(/[^a-z0-9]/g,"");for(const key of keys){const k=Object.keys(o).find(x=>norm(x)===norm(key));const v=k===undefined?undefined:o[k];if(v!==undefined&&v!==null&&v!=="")return v;}return def;}
function hubText(v,def=""){if(v&&typeof v==="object")return hubText(hubRead(v,["name","full_name","short_name","display_name","title","label","value"],def),def);return v===null||v===undefined||v===""?def:String(v);}
function hubStat(row,keys){const direct=hubRead(row,keys,null);if(direct!==null)return hubText(direct,"—");const stats=hubRead(row,["stats","statistics","values"],null);if(Array.isArray(stats)){const found=stats.find(x=>keys.some(k=>normaliseLiveCompetition(k)===normaliseLiveCompetition(hubRead(x,["name","type","label","key"],""))));return found?hubText(hubRead(found,["value","displayValue","total"],"—"),"—"):"—";}return hubText(hubRead(stats,keys,"—"),"—");}
function hubImage(value,alt=""){const src=hubText(value);return /^https:\/\//i.test(src)?'<img src="'+esc(src)+'" loading="lazy" decoding="async" alt="'+esc(alt)+'">':'';}
function hubTeam(row){const team=hubRead(row,["team","club","participant","competitor"],null);return {name:hubText(hubRead(row,["team_name","club_name","participant_name"],team||hubRead(row,["name"],""))),logo:hubRead(row,["team_logo","team_image","logo","badge"],hubRead(team,["logo","image","badge","logo_url"],"")),slug:hubText(hubRead(row,["team_slug","club_slug"],hubRead(team,["slug"],"")))};}
function hubRows(data,type){
 const found=[],seen=new Set();const walk=(v,group="",depth=0)=>{
 if(!v||typeof v!=="object"||depth>8)return;
 if(Array.isArray(v)){v.forEach(x=>walk(x,group,depth+1));return;}
 const team=hubTeam(v);const player=hubRead(v,["player","athlete","person"],null);
 const playerName=hubText(hubRead(v,["player_name","athlete_name","full_name"],player||hubRead(v,["name"],"")));
 const stat=type==="table"?hubStat(v,["points","pts","point"]):hubStat(v,type==="goals"?["goals","goal","goals_total","total_goals","value","count","total","stat"]:["assists","assist","assists_total","total_assists","value","count","total","stat"]);
 const played=type==="table"?hubStat(v,["played","matches","games","games_played","matches_played","p","mp"]):"—";
 const rank=hubStat(v,["position","rank","place","pos","ranking"]);
 const candidate=type==="table"?(team.name&&(stat!=="—"||played!=="—")&&(hubRead(v,["team","team_name","club","name"],null)!==null)):(playerName&&stat!=="—"&&(player!==null||hubRead(v,["player_name","athlete_name","name"],null)!==null));
 if(candidate){const id=group+"|"+(type==="table"?team.name:playerName)+"|"+stat;if(!seen.has(id)){seen.add(id);found.push({row:v,group,team,player,playerName,stat,played,rank});}return;}
 const label=hubText(hubRead(v,["group_name","group","stage_name","stage","table_name"],""));
 for(const [k,value] of Object.entries(v))if(value&&typeof value==="object"&&!["team","player","athlete","competition","sport","logo","image","stats","statistics","meta"].includes(k.toLowerCase()))walk(value,label||group,depth+1);
 };walk(data);return found;
}
function hubEmpty(text,sub){return '<div class="lh-empty"><span>◇</span><strong>'+esc(text)+'</strong><p>'+esc(sub)+'</p></div>';}
function lhBasketPercentage(row){
 const raw=hubStat(row,["win_pct","win_percentage","winning_percentage","win_rate"]);
 if(raw!=="—"){const n=Number(String(raw).replace("%","").replace(",","."));if(Number.isFinite(n)&&n>=0&&n<=100){const pct=String(raw).includes("%")||n>1?n:n*100;return pct.toLocaleString("pt-PT",{maximumFractionDigits:1})+"%";}}
 const wins=lhInt(hubStat(row,["wins","win","won","w"])),loss=lhInt(hubStat(row,["losses","loss","lost","l"])),played=lhInt(hubStat(row,["played","matches","games","games_played","matches_played","p","mp"]));
 const total=played>0?played:wins!==null&&loss!==null?wins+loss:null;
 return wins!==null&&total>0&&wins<=total?(wins/total*100).toLocaleString("pt-PT",{maximumFractionDigits:1})+"%":"—";
}
function lhGroupLabel(group){return group.replace(/Eastern Conference/i,"Conferência Este").replace(/Western Conference/i,"Conferência Oeste");}
function lhOrderedRanks(items){return items.every(r=>lhInt(r.rank)>0)?[...items].sort((a,b)=>lhInt(a.rank)-lhInt(b.rank)):items;}
function hubTable(payload,ctx){
 const data=payload?.data,rows=hubRows(data,"table");if(!rows.length)return hubEmpty("Classificação não disponibilizada","A fonte não publicou uma tabela para esta competição ou fase.");
 const season=hubText(hubRead(data,["season_name","season","year"],""));
 const groups=new Map();for(const r of rows){const g=r.group||"";if(!groups.has(g))groups.set(g,[]);groups.get(g).push(r);}
 const basketball=ctx.sport==="basketball",showPts=!basketball||(!/national.basketball.association|^nba$/i.test(ctx.slug||ctx.name||"")&&rows.some(r=>lhInt(r.stat)>0)),showGB=basketball&&rows.some(r=>hubStat(r.row,["games_back","gb"])!=="—");
 const columns=[["J","Jogos",false],["V","Vitórias",!basketball],...(!basketball?[["E","Empates",true]]:[]),["D","Derrotas",!basketball],[basketball?"PF":"GM",basketball?"Pontos marcados":"Golos marcados",true],[basketball?"PC":"GS",basketball?"Pontos sofridos":"Golos sofridos",true],[basketball?"DP":"DG",basketball?"Diferença de pontos":"Diferença de golos",basketball],...(showGB?[["GB","Jogos atrás do líder",true]]:[]),...(basketball?[["V%","Percentagem de vitórias",false]]:[]),...(showPts?[["Pts","Pontos na classificação",basketball]]:[])];
 const values=r=>{
  const v=r.row,gf=hubStat(v,basketball?["points_for","points_scored","pf","for"]:["goals_for","goals_scored","gf","for"]),ga=hubStat(v,basketball?["points_against","points_conceded","pa","against"]:["goals_against","goals_conceded","ga","against"]);
  let gd=hubStat(v,["goal_difference","goals_diff","point_difference","points_diff","gd","dp","diff","difference"]);
  if(gd==="—"&&lhInt(gf)!==null&&lhInt(ga)!==null)gd=Number(gf)-Number(ga);
  if(gd!=="—"&&Number(gd)>0)gd="+"+Number(gd);
  return [r.played,hubStat(v,["wins","win","won","w"]),...(!basketball?[hubStat(v,["draws","draw","drawn","d"])]:[]),hubStat(v,["losses","loss","lost","l"]),gf,ga,gd,...(showGB?[hubStat(v,["games_back","gb"])]:[]),...(basketball?[lhBasketPercentage(v)]:[]),...(showPts?[r.stat]:[])];
 };
 const tables=[...groups].map(([group,items])=>'<section class="lh-table-section lh-standings-section">'+(group?'<h4>'+esc(lhGroupLabel(group))+'</h4>':'')+'<div class="lh-table-scroll"><table class="lh-table lh-standings-table'+(basketball?' lh-basket-standings':'')+'"><thead><tr><th scope="col" class="lh-position-col">#</th><th scope="col" class="lh-club-col">Equipa</th>'+columns.map(([label,desc,detail])=>'<th scope="col" class="'+(detail?'lh-detail-col ':'')+(['Pts','V%'].includes(label)?'lh-key-col':'')+'" title="'+esc(desc)+'">'+label+'</th>').join("")+'</tr></thead><tbody>'+lhOrderedRanks(items).map(r=>{
  const num=String(r.rank);
  return '<tr class="'+(lhInt(num)===1?'lh-league-leader':'')+'"><td class="lh-position-col"><span class="lh-rank">'+esc(num)+'</span></td><td class="lh-club-col">'+lhClub(r.team,ctx.sport)+'</td>'+values(r).map((value,i)=>{const [key,,detail]=columns[i],emphasis=key==="Pts"||key==="V%",diff=key==="DG"||key==="DP";return '<td class="'+(detail?'lh-detail-col ':'')+(emphasis?'lh-key-col ':diff&&Number(value)!==0?(Number(value)>0?'lh-positive ':Number(value)<0?'lh-negative ':''):'')+'">'+(emphasis?'<strong class="lh-points">'+esc(value)+'</strong>':esc(value))+'</td>';}).join("")+'</tr>';
 }).join("")+'</tbody></table></div></section>').join("");
 const view=leagueTableView==="full"?"full":"compact";
 return '<div class="lh-data-head"><h3>Classificação'+(season?' · '+esc(season):'')+'</h3><span>'+rows.length+' equipas</span></div><div class="lh-standings" data-lh-view="'+view+'"><div class="lh-view-switch" role="group" aria-label="Vista da classificação">'+[["compact","Essencial"],["full","Completa"]].map(([id,label])=>'<button type="button" data-lh-table-view="'+id+'" aria-pressed="'+(view===id)+'">'+label+'</button>').join("")+'</div>'+hubSearchToolbar("Pesquisar equipa…")+tables+'<p class="lh-table-note">'+(basketball?'V% = percentagem de vitórias.':'J = jogos · DG = diferença de golos · Pts = pontos.')+' — Dados da classificação atual.</p></div>';
}
function hubLeaders(payload,type){
 const data=payload?.data,rows=hubRows(data,type);
 const title=type==="goals"?"Melhores marcadores":"Mais assistências",unit=type==="goals"?"Golos":"Assistências";
 if(window.SBHub){const byTeam=new Map();for(const r of rows){const k=r.team.slug||r.team.name;if(!byTeam.has(k))byTeam.set(k,{team:r.team,players:[]});byTeam.get(k).players.push({slug:r.row.player_slug||r.player?.slug,name:r.playerName,logo:hubRead(r.row,["player_photo","player_logo","player_image","photo","image"],"")});}for(const {team,players} of byTeam.values())window.SBHub.indexPlayers(players,{...team,sport:"football"});}
 if(!rows.length)return hubEmpty(title+" não disponíveis","A fonte ainda não publicou estes indicadores para a competição.");
 const season=hubText(hubRead(data,["season_name","season","year"],""));
 return '<div class="lh-data-head"><h3>'+title+(season?' · '+esc(season):'')+'</h3><span>'+rows.length+' jogadores</span></div>'+hubSearchToolbar("Pesquisar jogador ou equipa…")+'<div class="lh-table-scroll"><table class="lh-table lh-leader-table"><thead><tr><th>#</th><th>Jogador</th><th>Equipa</th><th>'+unit+'</th></tr></thead><tbody>'+rows.map((r,i)=>{const pic=hubRead(r.row,["player_photo","player_logo","player_image","photo","image"],hubRead(r.player,["photo","image","logo","photo_url"],""));return '<tr><td><span class="lh-rank">'+esc(r.rank)+'</span></td><td><span class="lh-team"'+sbEntityPlayerAttrs({player_slug:r.row.player_slug||r.player?.slug},r.playerName,{sport:"football",home:r.team.name,homeSlug:r.team.slug,homeLogo:r.team.logo},"home")+'>'+sbTeamBadgeHtml(r.playerName,pic,"league")+'<b>'+esc(r.playerName)+'</b></span></td><td>'+(r.team.name===r.playerName?"—":lhClub(r.team,"football"))+'</td><td><strong class="lh-points">'+esc(r.stat)+'</strong></td></tr>';}).join("")+'</tbody></table></div>';
}
/* Competition centre — only the selected league's verified fixtures and provider standings. */
const leagueCalendarTabs=["fixtures","results"],leagueRemoteTabs=["table","goals","assists"];
function lhInt(value){if(typeof value!=="number"&&typeof value!=="string")return null;if(!/^\d+$/.test(String(value).trim()))return null;const n=Number(value);return Number.isSafeInteger(n)&&n>=0?n:null;}
function lhFixtureSide(g,side){
 const value=field(g,[side,side+"_name",side+"_team","team_"+side],null);
 const name=hubText(value),slug=hubText(field(g,[side+"_slug",side+"_team_slug"],hubRead(value,["slug"],"")));
 return {name,slug,logo:field(g,[side+"_logo",side+"_team_logo"],hubRead(value,["logo","image","badge"],""))};
}
function lhFixtureScore(g){return {home:lhInt(field(g,["home_score","score_home","home_goals","home_points"],null)),away:lhInt(field(g,["away_score","score_away","away_goals","away_points"],null))};}
function lhFinishedGames(games,now=Date.now()){
 return mergeFixtures(games||[]).filter(g=>{const s=lhFixtureScore(g),stamp=Date.parse(matchKickoff(g));return statusOf(g)==="finished"&&s.home!==null&&s.away!==null&&Number.isFinite(stamp)&&stamp<=now&&lhFixtureSide(g,"home").name&&lhFixtureSide(g,"away").name;}).sort((a,b)=>Date.parse(matchKickoff(b))-Date.parse(matchKickoff(a)));
}
function lhFormRows(games,now=Date.now()){
 const eligible=lhFinishedGames(games,now),teams=new Map(),aliases=new Map();
 // If an older result omits a slug, reconcile locally only when the name has a single known slug.
 for(const g of eligible)for(const side of ["home","away"]){const t=lhFixtureSide(g,side),n=normaliseLiveCompetition(t.name);if(t.slug){if(!aliases.has(n))aliases.set(n,new Set());aliases.get(n).add(t.slug.toLowerCase());}}
 for(const g of eligible){const score=lhFixtureScore(g);for(const side of ["home","away"]){
  const t=lhFixtureSide(g,side),name=normaliseLiveCompetition(t.name),known=aliases.get(name),id=t.slug?"s:"+t.slug.toLowerCase():known?.size===1?"s:"+[...known][0]:"n:"+name;
  if(!teams.has(id))teams.set(id,{...t,matches:[],wins:0,draws:0,losses:0,for:0,against:0});
  const r=teams.get(id);if(!r.slug&&t.slug)r.slug=t.slug;if(!r.logo&&t.logo)r.logo=t.logo;
  if(r.matches.length>=5)continue;const other=side==="home"?"away":"home",opponent=lhFixtureSide(g,other),own=score[side],opp=score[other],outcome=own>opp?"V":own<opp?"D":"E";
  r.matches.push({outcome,opponent:opponent.name,own,opp,date:fixtureDay(g),game:g});r.for+=own;r.against+=opp;if(outcome==="V")r.wins++;else if(outcome==="E")r.draws++;else r.losses++;
 }}
 return [...teams.values()].sort((a,b)=>a.name.localeCompare(b.name,"pt"));
}
function lhClub(team,modality){
 const attrs=sbEntityTeamAttrs(team.name,team.slug,team.logo,modality);
 return '<'+(attrs?'button type="button"':'span')+' class="lh-team lh-club"'+attrs+'>'+sbTeamBadgeHtml(team.name,team.logo,"league")+'<b>'+esc(team.name||"—")+'</b></'+(attrs?'button':'span')+'>';
}
function lhTabLink(tab,label){return '<button type="button" class="lh-jump" data-league-tab="'+tab+'">'+esc(label)+' <span aria-hidden="true">→</span></button>';}
function lhMatchRows(games,ctx){
 return games.length?games.map(g=>{const h=lhFixtureSide(g,"home"),a=lhFixtureSide(g,"away"),s=lhFixtureScore(g),state=statusOf(g),id=fixtureIdentity(g),when=fixtureDay(g);
 const canOpen=!!field(g,["id","match_id","fixture_id","slug","match_slug","url"],"");const tag=canOpen?'button':'div';
 return '<'+tag+(canOpen?' type="button" data-lh-match="'+esc(id)+'" aria-label="Ver jogo '+esc(h.name+' – '+a.name)+'"':'')+' class="lh-mini-match"><span class="lh-mini-kick">'+esc(when?new Date(when+"T12:00:00Z").toLocaleDateString("pt-PT",{day:"2-digit",month:"2-digit",timeZone:"Europe/Lisbon"}):"—")+'<small>'+esc(state==="finished"?"Final":state==="live"?"Direto":kickoffLabel(g))+'</small></span><span class="lh-mini-team">'+sbTeamBadgeHtml(h.name,h.logo,"league")+'<b>'+esc(h.name)+'</b></span><strong class="lh-mini-score">'+(state==="upcoming"?"VS":s.home!==null&&s.away!==null?esc(s.home+" : "+s.away):"—")+'</strong><span class="lh-mini-team away">'+sbTeamBadgeHtml(a.name,a.logo,"league")+'<b>'+esc(a.name)+'</b></span></'+tag+'>';
 }).join(""):'<p class="lh-quiet">Ainda não há jogos disponíveis nesta seleção.</p>';
}
function lhRankPreview(payload,ctx){
 const rows=hubRows(payload?.data,"table"),groups=new Map();
 for(const r of rows){const key=r.group||"";if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 // Do not mix independent groups or invent positions. The full table remains accessible.
 const show=[...groups].slice(0,2);
 return show.map(([group,items])=>'<div class="lh-rank-preview">'+(group?'<h4>'+esc(group)+'</h4>':'')+'<div class="lh-preview-label"><span>Equipa</span><span>J</span><span>'+(ctx.sport==="basketball"?"V%":"Pts")+'</span></div>'+lhOrderedRanks(items).slice(0,4).map(r=>'<div class="lh-preview-row"><span class="lh-rank">'+esc(r.rank)+'</span>'+lhClub(r.team,ctx.sport)+'<span>'+esc(r.played)+'</span><strong class="lh-points">'+esc(ctx.sport==="basketball"?lhBasketPercentage(r.row):r.stat)+'</strong></div>').join("")+'</div>').join("");
}
function lhOverview(ctx,table){
 const games=ctx.games||[],finished=lhFinishedGames(games),live=games.filter(g=>statusOf(g)==="live"),next=games.filter(g=>statusOf(g)==="upcoming"&&Number.isFinite(Date.parse(matchKickoff(g)))).sort((a,b)=>Date.parse(matchKickoff(a))-Date.parse(matchKickoff(b))),tableKey=leagueDataKey(ctx,"table"),preview=lhRankPreview(table,ctx);
 const panel=(name,action,body)=>'<section class="lh-overview-card"><div class="lh-card-head"><h3>'+esc(name)+'</h3>'+action+'</div>'+body+'</section>';
 const scored=finished.reduce((sum,g)=>{const s=lhFixtureScore(g);return sum+s.home+s.away;},0),avg=finished.length?(scored/finished.length).toLocaleString("pt-PT",{maximumFractionDigits:2}):"—";
 return '<div class="lh-overview"><div class="lh-overview-counts" aria-label="Jogos disponíveis nas datas consultadas">'+[[live.length,"Em direto","live"],[next.length,"Próximos","next"],[games.filter(g=>statusOf(g)==="finished").length,"Terminados","finished"]].map(([n,label,k])=>'<div class="lh-metric '+k+'"><strong>'+n+'</strong><span>'+label+'</span></div>').join("")+'</div><p class="lh-coverage-note">Jogos nas datas disponíveis, não o total da época.</p><div class="lh-overview-grid">'+
 panel("Em direto e próximos",lhTabLink("fixtures","Calendário"),lhMatchRows([...live,...next].slice(0,4),ctx))+
 panel("Últimos resultados",lhTabLink("results","Ver resultados"),lhMatchRows(finished.slice(0,4),ctx))+
 panel("Classificação",lhTabLink("table","Tabela completa"),preview||'<p class="lh-quiet">'+(leagueHubPending.has(tableKey)?"A consultar a classificação…":leagueHubErrors.has(tableKey)?"Classificação temporariamente indisponível.":"A classificação ainda não está disponível.")+'</p>')+
 panel("Estatísticas da competição",lhTabLink("form","Forma recente"),'<div class="lh-stat-summary"><div><strong>'+finished.length+'</strong><span>Resultados com marcador</span></div><div><strong>'+avg+'</strong><span>'+ (ctx.sport==="football"?"Golos":"Pontos")+' por jogo</span></div></div><p class="lh-quiet">Média calculada apenas com os resultados finais disponíveis.</p>'+(ctx.sport==="football"?'<div class="lh-quick-links">'+lhTabLink("goals","Marcadores")+lhTabLink("assists","Assistências")+'</div>':''))
 +'</div></div>';
}
function lhForm(ctx){
 const rows=lhFormRows(ctx.games),cal=leagueCalendarCache.get(calendarKey(ctx)),key=leagueDataKey(ctx,"calendar");
 if(!rows.length)return hubEmpty(leagueHubPending.has(key)?"A consultar resultados…":"Forma recente indisponível","São necessários resultados finais confirmados nesta competição.")+(leagueHubPending.has(key)?"":'<button type="button" class="lh-retry" data-league-extend>Consultar calendário</button>');
 const unit=ctx.sport==="football"?"Golos":"Pontos";
 return '<div class="lh-data-head"><h3>Forma recente</h3><span>'+rows.length+' equipas</span></div><p class="lh-coverage-note">Até cinco resultados finais disponíveis por equipa nesta competição. Mais recente à esquerda. '+(cal?.partial?"Cobertura parcial.":"Não representa necessariamente os últimos cinco jogos da época.")+'</p>'+hubSearchToolbar("Pesquisar equipa…")+'<div class="lh-table-scroll"><table class="lh-table lh-form-table"><thead><tr><th>Equipa</th><th>Forma</th><th>J</th><th>V</th><th>E</th><th>D</th><th title="'+unit+' marcados">'+(ctx.sport==="football"?"GM":"PF")+'</th><th title="'+unit+' sofridos">'+(ctx.sport==="football"?"GS":"PC")+'</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+lhClub(r,ctx.sport)+'</td><td><div class="lh-form-strip">'+r.matches.map(m=>'<span class="lh-form-chip '+m.outcome+'" title="'+esc(m.date+" · "+m.opponent+" · "+m.own+":"+m.opp)+'" aria-label="'+esc(({V:"Vitória",E:"Empate",D:"Derrota"})[m.outcome]+" contra "+m.opponent+" "+m.own+":"+m.opp)+'">'+m.outcome+'</span>').join("")+'</div></td>'+[r.matches.length,r.wins,r.draws,r.losses,r.for,r.against].map(n=>'<td>'+n+'</td>').join("")+'</tr>').join("")+'</tbody></table></div><p class="lh-form-legend"><span>V · Vitória</span><span>E · Empate</span><span>D · Derrota</span></p>';
}
function lhGameSignature(ctx){return (ctx.games||[]).map(g=>{const h=lhFixtureSide(g,"home"),a=lhFixtureSide(g,"away"),s=lhFixtureScore(g);return [fixtureIdentity(g),statusOf(g),matchKickoff(g),h.name,h.slug,h.logo,a.name,a.slug,a.logo,s.home,s.away].join("|");}).join(";");}

function lhCalendarNavigation(dates,selected,today){
 const valid=dates.filter(d=>d.day);
 if(!valid.length)return {previous:"",next:"",today:""};
 const at=valid.findIndex(d=>d.day===selected);
 return {previous:at>=0?valid[at-1]?.day||"":[...valid].reverse().find(d=>d.day<today)?.day||"",next:at>=0?valid[at+1]?.day||"":valid.find(d=>d.day>=today)?.day||"",today:valid.some(d=>d.day===today)?today:""};
}
function lhCalendarControls(dates,selected,today,results){
 if(!dates.length)return "";
 const nav=lhCalendarNavigation(dates,selected,today),count=dates.reduce((sum,d)=>sum+(results?d.finished:d.all),0);
 const move=(day,label,icon)=>'<button type="button" class="lh-date-move" data-league-pick-date="'+esc(day)+'" aria-label="'+label+'" '+(!day?'disabled':'')+'>'+icon+'</button>';
 return '<div class="lh-calendar-navigation"><div class="lh-calendar-heading"><strong>'+(results?"Resultados por data":"Calendário por data")+'</strong><span>'+count+' '+(count===1?'jogo':'jogos')+' · '+dates.length+' '+(dates.length===1?'data':'datas')+' disponíveis</span></div><div class="lh-calendar-pager">'+move(nav.previous,"Data anterior com jogos","‹")+'<label class="lh-date-select"><select data-league-date aria-label="Filtrar calendário por data"><option value="">Todas as datas</option>'+dates.map(d=>'<option value="'+esc(d.day)+'" '+(d.day===selected?'selected':'')+'>'+esc(fixtureDayName(d.day))+' · '+(results?d.finished:d.all)+'</option>').join("")+'</select></label>'+move(nav.next,"Próxima data com jogos","›")+'</div><div class="lh-calendar-shortcuts"><button type="button" data-league-pick-date="" aria-pressed="'+!selected+'">Todas</button>'+(nav.today?'<button type="button" data-league-pick-date="'+esc(nav.today)+'" aria-pressed="'+(selected===nav.today)+'">Hoje</button>':'')+'</div></div>';
}
function lhMergeCalendarPart(previous,chunk,sport,receivedCount,totalParts){
 const days=new Set(chunk.successfulDates||[]);
 const base=(previous?.matches||[]).filter(g=>{const d=fixtureDay(g);return d>=chunk.from&&d<=chunk.to&&(!days.has(d)||chunk.partial);});
 return {...chunk,matches:mergeFixtures(base,chunk.matches),sport,fetchedAt:Date.now(),partial:chunk.partial||receivedCount<totalParts,loadedParts:receivedCount,totalParts};
}
function lhPaintCalendarProgress(ctx){
 if(sport!==ctx.sport||!leagueUiReady||!(isEuropeanClub(ctx)||hubSelection?.key===ctx.key)||euroRenderQueued)return;
 euroRenderQueued=true;requestAnimationFrame(()=>{euroRenderQueued=false;sidebarPaintKey="";render({matches:lastMatches},lastSidebarMatches);});
}
async function requestLeagueData(ctx,section,force=false){
 const key=leagueDataKey(ctx,section);if(leagueHubPending.has(key))return;
 const previous=leagueCalendarCache.get(calendarKey(ctx));
 if(!force&&(section==="calendar"?previous&&previous.planVersion===6&&previous.loadedParts===previous.totalParts:leagueHubCache.has(key)))return;
 if(!force&&leagueHubErrors.has(key))return;
 leagueHubErrors.delete(key);leagueHubPending.add(key);paintLeagueHub();
 try{
  const query=new URLSearchParams({sport:ctx.sport,slug:ctx.slug,section});
  const get=async part=>{const q=new URLSearchParams(query);if(part!==undefined)q.set("part",String(part));const r=await fetch("/api/league?"+q,{cache:"no-store",signal:AbortSignal.timeout(28000)}),data=await r.json();if(!r.ok)throw Error(data.error||"Dados indisponíveis");return data;};
  if(section==="calendar"){
   let calendar=previous,hadPartial=false,part=0,loaded=0,successful=0,failures=[],totalParts=1;
   while(part<totalParts&&part<12){
    try{
     const data=await get(part),chunk=data.data;
     if(!Array.isArray(chunk?.matches)||chunk.planVersion!==6||chunk.part!==part||!Number.isSafeInteger(chunk.parts)||chunk.parts<1||chunk.parts>12)throw Error("Bloco de calendário inválido");
     totalParts=chunk.parts;
     const cleaned=chunk.matches.filter(g=>{const slug=field(g,["competition_slug","league_slug"],""),name=field(g,["competition_name","competition","league_name"],""),country=field(g,["country","country_name"],"");return slug?String(slug)===ctx.slug:(ctx.definition?matchMainLeague(ctx.definition,hubText(name),hubText(country)):normaliseLiveCompetition(hubText(name))===normaliseLiveCompetition(ctx.name));});
     loaded++;successful+=(chunk.successfulDates||[]).length;hadPartial=hadPartial||chunk.partial;failures.push(...(chunk.failedDates||[]));
     calendar={...lhMergeCalendarPart(calendar,{...chunk,matches:cleaned},ctx.sport,loaded,totalParts),partial:hadPartial||loaded<totalParts,failedDates:[...failures]};
     leagueCalendarCache.set(calendarKey(ctx),calendar);calendarRevision++;lhPaintCalendarProgress(ctx);
    }catch(error){hadPartial=true;if(!loaded&&part===0)throw error;}
    part++;
    // Finish any explicitly opened calendar, but don't multiply background work
    // after switching away from a non-European league.
    if(!isEuropeanClub(ctx)&&(sport!==ctx.sport||hubSelection?.key!==ctx.key))break;
   }
   if(!calendar||(!successful&&hadPartial))throw Error("Não foi possível ampliar o calendário.");
   calendar={...calendar,partial:hadPartial||loaded!==totalParts,loadedParts:loaded,totalParts,failedDates:failures};
   leagueCalendarCache.set(calendarKey(ctx),calendar);calendarRevision++;rememberPublicLeague("calendar",calendarKey(ctx),calendar,calendar.partial?60000:300000);if(isEuropeanClub(ctx))rememberEuroCalendar(ctx,calendar);
  }else{const data=await get();leagueHubCache.set(key,data);rememberPublicLeague("data",key,data,180000);}
 }catch(e){leagueHubErrors.set(key,String(e.message||"Dados indisponíveis"));}
 finally{leagueHubPending.delete(key);if(section==="calendar")lhPaintCalendarProgress(ctx);else if(hubSelection?.key===ctx.key&&sport===ctx.sport)paintLeagueHub();}
}
function paintLeagueHub(){
 const ctx=hubSelection;if(!hubEl||!hubContent)return;
 const calendarTab=leagueCalendarTabs.includes(leagueHubTab);
 hubEl.hidden=!ctx;hubContent.hidden=!ctx||calendarTab;box.hidden=!!ctx&&!calendarTab;
 if(!ctx){lastHubHeaderKey=lastHubTabsKey=lastHubToolsKey="";return;}
 const cal=leagueCalendarCache.get(calendarKey(ctx)),calKey=leagueDataKey(ctx,"calendar"),calLoading=leagueHubPending.has(calKey),calError=leagueHubErrors.get(calKey);
 let note=calLoading?(cal?.loadedParts?"Calendário · "+cal.loadedParts+"/"+cal.totalParts+" blocos consultados…":"A consultar calendário alargado…"):calError?"Datas disponíveis mantidas · não foi possível ampliar.":cal?(cal.partial?"Calendário alargado · cobertura parcial":"Calendário consultado · "+new Date(cal.from+"T12:00:00Z").toLocaleDateString("pt-PT",{day:"2-digit",month:"2-digit",timeZone:"Europe/Lisbon"})+" – "+new Date(cal.to+"T12:00:00Z").toLocaleDateString("pt-PT",{day:"2-digit",month:"2-digit",timeZone:"Europe/Lisbon"})):"Calendário e dados da competição";
 if(isEuropeanClub(ctx)&&ctx.slug==="uefa-europa-conference-league"&&fixtureDay({time:new Date().toISOString()})<"2027-01-15"&&!ctx.upcoming)note="Jogos por definir · sorteio a 15/01 · "+note;
 const tabs=[["overview","Resumo"],["fixtures","Calendário"],["results","Resultados"],["table","Classificação"],["form","Forma recente"],...(ctx.sport==="football"?[["goals","Marcadores"],["assists","Assistências"]]:[])];
 const hubSaved=window.SBLeagueFavorites?.isSaved(ctx.key)||false;
 const badge=competitionBadgeHtml(ctx.sample||{},ctx.name,ctx.country),headerKey=[ctx.sport,ctx.key,badge,note,hubSaved].join("|");
 if(lastHubHeaderKey!==headerKey){lastHubHeaderKey=headerKey;hubEl.querySelector(".lh-header").innerHTML='<div class="lh-heading">'+badge+'<div><small>'+esc(sbLeagueCountryName(ctx.country)||"Competição")+' · '+(ctx.sport==="football"?"Futebol":"Basquetebol")+'</small><h2>'+esc(ctx.name)+'</h2><p>'+esc(note)+'</p></div></div><div class="lh-header-actions">'+(window.SBLeagueFavorites?'<button type="button" class="sb-league-hub-favorite" data-sb-hub-favorite aria-pressed="'+hubSaved+'" aria-label="'+(hubSaved?'Deixar de seguir competição':'Seguir competição')+'">'+(hubSaved?'★ A seguir':'☆ Seguir')+'</button>':'')+'<button type="button" class="lh-back" data-league-back>← Todas as ligas</button></div>';}
 const tabKey=ctx.sport+"|"+leagueHubTab;
 if(lastHubTabsKey!==tabKey){lastHubTabsKey=tabKey;const nav=hubEl.querySelector(".lh-tabs");nav.innerHTML=tabs.map(([key,label])=>'<button type="button" class="lh-tab'+(key===leagueHubTab?' active':'')+'" data-league-tab="'+key+'" aria-pressed="'+(key===leagueHubTab)+'">'+label+'</button>').join("");}
 const tools=hubEl.querySelector(".lh-actions"),dates=(ctx.dates||[]).filter(x=>leagueHubTab!=="results"||x.finished>0);if(leagueDateFilter&&!dates.some(x=>x.day===leagueDateFilter))leagueDateFilter="";
 const dateSelect=calendarTab&&leagueBrowse?lhCalendarControls(dates,leagueDateFilter,lisbonDay(new Date()),leagueHubTab==="results"):"";
 const canExtend=calendarTab||leagueHubTab==="form"||leagueHubTab==="overview";
 const remote=leagueRemoteTabs.includes(leagueHubTab),key=leagueDataKey(ctx,leagueHubTab),payload=leagueHubCache.get(key),error=leagueHubErrors.get(key);
 const toolbar=dateSelect+(canExtend?'<button type="button" data-league-extend '+(calLoading?'disabled':'')+'>'+(calLoading?'A consultar…':calError||cal?.partial?'↻ Recarregar calendário':cal?'↻ Atualizar calendário':'Consultar mais datas')+'</button>':'')+(remote?'<button type="button" data-league-retry '+(leagueHubPending.has(key)?'disabled':'')+'>↻ Atualizar dados</button>':'')+'<span class="lh-source">Dados: <a href="https://sportscore.com/" target="_blank" rel="noopener">SportScore</a></span>';
 if(lastHubToolsKey!==toolbar){lastHubToolsKey=toolbar;tools.innerHTML=toolbar;}
 if(hubContent.hidden){lastHubContentKey="";return;}
 const tableKey=leagueDataKey(ctx,"table"),table=leagueHubCache.get(tableKey);
 const variant=(leagueHubTab==="overview"||leagueHubTab==="form")?[lhGameSignature(ctx),cal?.fetchedAt,calLoading,calError,table?.updatedAt,leagueHubPending.has(tableKey),leagueHubErrors.get(tableKey)].join("|"):leagueHubPending.has(key)?"pending":error?"error:"+error:payload?.updatedAt||"empty";
 const contentKey=key+"|"+variant;if(contentKey===lastHubContentKey)return;lastHubContentKey=contentKey;
 const focused=hubContent.contains(document.activeElement)&&document.activeElement?.matches("[data-hub-search]"),caret=focused?[document.activeElement.selectionStart,document.activeElement.selectionEnd]:null;
 hubContent.innerHTML=leagueHubTab==="overview"?lhOverview(ctx,table):leagueHubTab==="form"?lhForm(ctx):leagueHubPending.has(key)?hubEmpty("A carregar dados…","A consultar a fonte de dados desportivos."):error?hubEmpty("Dados temporariamente indisponíveis","Não foi possível obter esta secção.")+'<button type="button" class="lh-retry" data-league-retry>Tentar novamente</button>':payload?(leagueHubTab==="table"?hubTable(payload,ctx):hubLeaders(payload,leagueHubTab)):hubEmpty("A consultar dados…","A aguardar os dados da competição.");applyHubSearch();
 if(focused){const input=hubContent.querySelector("[data-hub-search]");if(input){input.focus({preventScroll:true});try{input.setSelectionRange(...caret);}catch{}}}
}
function syncLeagueHub(ctx){
 const previous=hubSelection;hubSelection=ctx;
 if(!ctx){leagueHubTab="fixtures";leagueDateFilter="";lastHubContentKey="";paintLeagueHub();return;}
 if(!previous||previous.key!==ctx.key||previous.sport!==ctx.sport){leagueHubTab=datePinned?"fixtures":"overview";leagueDateFilter="";lastHubContentKey="";}
 paintLeagueHub();
 if((isEuropeanClub(ctx)||(leagueBrowse&&ctx.savedCalendar&&!ctx.upcoming&&!ctx.finished))&&!leagueCalendarCache.has(calendarKey(ctx)))requestLeagueData(ctx,"calendar");
 if(leagueHubTab==="overview")requestLeagueData(ctx,"table");
 else if(leagueRemoteTabs.includes(leagueHubTab))requestLeagueData(ctx,leagueHubTab);
}
hubEl.addEventListener("click",e=>{
 const ctx=hubSelection;if(!ctx)return;
 if(e.target.closest("[data-sb-hub-favorite]")){sbToggleFavoriteLeague(ctx.key);return;}
 if(e.target.closest("[data-league-back]")){selectLeague("");return;}
 const match=e.target.closest("[data-lh-match]");if(match){const game=(ctx.games||[]).find(g=>fixtureIdentity(g)===match.dataset.lhMatch);if(game){const h=lhFixtureSide(game,"home"),a=lhFixtureSide(game,"away"),s=lhFixtureScore(game);window.SBOpenEntityMatch?.({...game,id:field(game,["id","match_id","fixture_id","event_id"],""),slug:field(game,["slug","match_slug"],""),home:h.name,away:a.name,home_logo:h.logo,away_logo:a.logo,home_slug:h.slug,away_slug:a.slug,home_score:s.home,away_score:s.away,competition:ctx.name,time:matchKickoff(game)},ctx.sport,match);}return;}
 const tab=e.target.closest("[data-league-tab]");if(tab){if(leagueHubTab!==tab.dataset.leagueTab)leagueDateFilter="";leagueHubTab=tab.dataset.leagueTab;leagueBrowse=leagueHubTab==="results"||!datePinned;render({matches:lastMatches},lastSidebarMatches);if(leagueHubTab==="results"||leagueHubTab==="form"||leagueHubTab==="fixtures"&&!datePinned)requestLeagueData(ctx,"calendar");else if(leagueHubTab==="overview")requestLeagueData(ctx,"table");else if(leagueRemoteTabs.includes(leagueHubTab))requestLeagueData(ctx,leagueHubTab);hubEl.querySelector('.lh-tab.active')?.focus({preventScroll:true});return;}
 const view=e.target.closest("[data-lh-table-view]");if(view){leagueTableView=view.dataset.lhTableView==="full"?"full":"compact";const table=hubContent.querySelector(".lh-standings");if(table){table.dataset.lhView=leagueTableView;table.querySelectorAll("[data-lh-table-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.lhTableView===leagueTableView)));}return;}
 const datePick=e.target.closest("[data-league-pick-date]");if(datePick&&!datePick.disabled){leagueDateFilter=datePick.dataset.leaguePickDate;render({matches:lastMatches},lastSidebarMatches);hubEl.querySelector("[data-league-date]")?.focus({preventScroll:true});return;}
 if(e.target.closest("[data-league-extend]")){if(leagueCalendarTabs.includes(leagueHubTab)&&!leagueBrowse){leagueBrowse=true;leagueDateFilter="";render({matches:lastMatches},lastSidebarMatches);}requestLeagueData(ctx,"calendar",true);return;}
 if(e.target.closest("[data-league-retry]")&&leagueRemoteTabs.includes(leagueHubTab))requestLeagueData(ctx,leagueHubTab,true);
 if(e.target.closest("[data-hub-clear]")){const field=hubContent.querySelector("[data-hub-search]");if(field){field.value="";hubSearchValues.set(leagueDataKey(ctx,leagueHubTab),"");applyHubSearch();field.focus();}}
});
hubEl.addEventListener("input",e=>{if(e.target.matches("[data-hub-search]")&&hubSelection){hubSearchValues.set(leagueDataKey(hubSelection,leagueHubTab),e.target.value);applyHubSearch();}});
hubEl.addEventListener("change",e=>{if(e.target.matches("[data-league-date]")){leagueDateFilter=e.target.value;render({matches:lastMatches},lastSidebarMatches);}});

function matchMainLeague(league,name,country){
 const n=normaliseLiveCompetition(name),c=normaliseLiveCompetition(country);
 const countryOk=!c||league.countries.includes(c);
 if(!countryOk)return false;
 return league.aliases.some(a=>n===a||league.countries.some(cc=>n===cc+" "+a||n===a+" "+cc));
}
function fixtureIdentity(g){const path=String(g.url||"");return String(g.id||g.match_id||g.fixture_id||(path.includes("/basketball/")&&matchKickoff(g)?[path,matchKickoff(g)].join("|"):g.url||g.slug||[field(g,["home","home_name"],""),field(g,["away","away_name"],""),matchKickoff(g)].join("|")));}

/* Live moments: compare successive public feed snapshots, never simulate attacks. */
const sbMomentScores=new Map(),sbMomentActive=new Map();
const SB_MOMENT_MS=35000;
let sbLivePulseBusy=false;
function sbMomentSnapshotTime(value){const t=typeof value==="number"?value:Date.parse(value||"");return Number.isFinite(t)?t:Date.now();}
function sbMomentScore(g){
 const h=String(field(g,["home_score","score_home","home_goals"],"")),a=String(field(g,["away_score","score_away","away_goals"],""));
 return /^\d{1,2}$/.test(h)&&/^\d{1,2}$/.test(a)?[Number(h),Number(a)]:null;
}
function sbMomentFor(g){
 if(sport!=="football")return null;
 const item=sbMomentActive.get(fixtureIdentity(g));
 return item&&item.until>Date.now()?item:null;
}
function sbMomentExpire(key,until){
 const item=sbMomentActive.get(key);if(!item||item.until!==until)return;
 sbMomentActive.delete(key);
 for(const card of box.querySelectorAll("button.sb-has-moment")){
  if(card.dataset.momentKey!==key||Number(card.dataset.momentUntil)!==until)continue;
  card.classList.remove("sb-has-moment");delete card.dataset.momentKind;delete card.dataset.momentSide;delete card.dataset.momentKey;delete card.dataset.momentUntil;card.querySelector(".sb-live-moment")?.remove();
 }
}
function sbMomentAnnounce(key,kind,side,team){
 const item={kind,side,team,until:Date.now()+SB_MOMENT_MS};
 sbMomentActive.set(key,item);setTimeout(()=>sbMomentExpire(key,item.until),SB_MOMENT_MS+50);
}
function sbObserveFixtureMoments(games,sourceAt){
 if(sport!=="football"||document.hidden||date()!==lisbonDay(new Date()))return;
 const now=Date.now();
 for(const g of games){
  const state=statusOf(g);if(!["upcoming","live","finished"].includes(state))continue;
  const score=sbMomentScore(g)||(state==="upcoming"?[0,0]:null);if(!score)continue;
  const key=fixtureIdentity(g),previous=sbMomentScores.get(key),observed=Number(g._sbObservedAt)||sourceAt;
  if(observed>now+30000||now-observed>90000||previous&&(observed<=previous.at||previous.state==="finished"&&state!=="finished"||previous.state==="live"&&state==="upcoming"))continue;
  sbMomentScores.set(key,{score,at:observed,state,g,seen:now});
  // First observation, a long gap, or stale data is a baseline rather than a new goal.
  if(state==="upcoming"||!previous||!["live","upcoming"].includes(previous.state)||now-previous.seen>105000||now-observed>90000||observed>now+30000)continue;
  const dh=score[0]-previous.score[0],da=score[1]-previous.score[1];
  if(dh<0||da<0){sbMomentAnnounce(key,"correction","","");window.SBHub?.scoreMoment(g,sport,"correction","");}
  else if(dh>0||da>0){
   const side=dh>0&&da>0?"both":dh>0?"home":"away";
   const team=side==="both"?"":field(g,side==="home"?["home","home_name","home_team","team_home"]:["away","away_name","away_team","team_away"],"");
   sbMomentAnnounce(key,"goal",side,String(team||""));window.SBHub?.scoreMoment(g,sport,"goal",hubText(team));
  }
 }
 for(const [key,value] of sbMomentScores)if(now-value.seen>600000)sbMomentScores.delete(key);
}
function sbPreferNewerLive(games,sourceAt){
 if(sport!=="football")return games;
 return games.map(g=>{const newer=sbMomentScores.get(fixtureIdentity(g));return newer&&newer.at>(Number(g._sbObservedAt)||sourceAt)&&Date.now()-newer.seen<90000&&["live","finished"].includes(newer.state)&&["upcoming","live"].includes(statusOf(g))?newer.g:g;});
}
function sbMomentMarkup(moment){
 if(!moment)return "";
 const goal=moment.kind==="goal",label=goal?"GOLO!":"Marcador corrigido";
 return '<span class="sb-live-moment"><span class="sb-moment-icon" aria-hidden="true">'+(goal?'⚽':'↺')+'</span><strong>'+label+'</strong>'+(moment.team?'<span class="sb-moment-team">'+esc(moment.team)+'</span>':'')+'</span>';
}
async function sbPulseLiveFixtures(){
 if(sbLivePulseBusy||document.hidden||navigator.onLine===false||status!=="all"||date()!==lisbonDay(new Date())||primaryLoadingKey||!lastMatches.some(g=>statusOf(g)==="live"||statusOf(g)==="upcoming"&&Math.abs(Date.parse(matchKickoff(g))-Date.now())<10*60000))return;
 const selectedDay=date(),key=activePrimaryKey,generation=loadGeneration,record=primaryFixtureCache.get(key);
 if(!record||record.restored)return;
 sbLivePulseBusy=true;
 try{
  const midnightHour=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",hourCycle:"h23"}).format(new Date(selectedDay+"T00:00:00Z"));
  const from=midnightHour==="01"?addDaysISO(selectedDay,-1):selectedDay;
  const response=await fetchMatchRange(sport,"live",from,selectedDay,"low");
  if(document.hidden||generation!==loadGeneration||activePrimaryKey!==key||key!==sbPrimarySelectionKey()||primaryFixtureCache.get(key)!==record)return;
  const matches=response.matches.filter(g=>fixtureDay(g)===selectedDay&&statusOf(g)==="live");
  if(!matches.length)return;
  const at=response.sourceAt,known=new Map(record.matches.map(g=>[fixtureIdentity(g),g])),eligible=matches.filter(g=>{
   if(sport==="basketball"){const prev=known.get(fixtureIdentity(g));return !prev||statusOf(prev)!=="finished"&&(Number(g._sbObservedAt)||at)>=(Number(prev._sbObservedAt)||0);}
   const prev=sbMomentScores.get(fixtureIdentity(g));return !prev||(Number(g._sbObservedAt)||at)>=prev.at&&prev.state!=="finished";
  });
  if(!eligible.length)return;
  sbObserveFixtureMoments(eligible,at);
  const oldByKey=new Map(record.matches.map(g=>[fixtureIdentity(g),g]));
  const signature=g=>[statusOf(g),field(g,["home_score","score_home","home_goals","home_points"]),field(g,["away_score","score_away","away_goals","away_points"]),field(g,["live_minute","minute","elapsed"],""),field(g,["status_text","status_label"],"")].join("|");
  const changed=eligible.filter(g=>{const old=oldByKey.get(fixtureIdentity(g));return !old||signature(old)!==signature(g);});
  if(!changed.length)return;
  record.baseMatches=mergeFixtures(record.baseMatches||record.matches,changed);sbMergeRecovered(record);
  // Only live matches were refreshed; preserve the full-day freshness and coverage labels.
  sbPaintPrimary(record);
 }catch{}finally{sbLivePulseBusy=false;}
}

function mergeFixtures(...sets){const map=new Map();for(const set of sets)for(const g of set||[])map.set(fixtureIdentity(g),g);return [...map.values()];}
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
const sbKickTime=new Intl.DateTimeFormat("pt-PT",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit"}),sbKickDateTime=new Intl.DateTimeFormat("pt-PT",{timeZone:"Europe/Lisbon",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}),sbFinishedDate=new Intl.DateTimeFormat("pt-PT",{timeZone:"Europe/Lisbon",day:"2-digit",month:"2-digit"});
function kickoffLabel(g,includeDate=false){const value=matchKickoff(g);if(!value||/^\d{4}-\d{2}-\d{2}$/.test(value))return "Hora por confirmar";const d=new Date(value);if(!Number.isFinite(d.getTime()))return "Hora por confirmar";return (includeDate?sbKickDateTime:sbKickTime).format(d);}
function statusOf(g){
 const raw=String(field(g,["status","status_type","state","fixture_status","status_text","status_label"],"")).toLowerCase().trim().replace(/[ -]+/g,"_");
 if(["live","inplay","in_play","in_progress","1h","2h","ht","halftime","half_time","extra_time","penalties","live_now"].includes(raw))return "live";
 if((sport==="basketball"||String(g.url||"").includes("/basketball/"))&&/^(?:[1-4](?:st|nd|rd|th)?_quarter|q[1-4]|[12](?:st|nd)?_half|ot\d*|overtime(?:_\d+)?|break)$/.test(raw))return "live";
 if(["finished","ft","ended","complete","completed","after_extra_time","after_penalties","aet","full_time"].includes(raw))return "finished";
 if(["upcoming","scheduled","not_started","notstarted","ns","timed","fixture","pending","to_start","pre_match"].includes(raw))return "upcoming";
 if(/cancel|postpon|suspend|abandon|adiad/.test(raw))return "other";
 const kickoff=matchKickoff(g),stamp=kickoff?new Date(kickoff).getTime():NaN;
 if(Number.isFinite(stamp)&&stamp>Date.now()-2*60*60*1000)return "upcoming";
 return raw;
}
function sbPaintMatchdaySpotlight(games,index){
 const root=document.getElementById("sbImpactSpotlight"),dateEl=document.getElementById("sbImpactDate"),summary=document.getElementById("sbImpactSummary");if(!root)return;
 if(dateEl){const d=new Date(date()+"T12:00:00Z");dateEl.textContent=(Number.isNaN(d.getTime())?"Calendário":d.toLocaleDateString("pt-PT",{weekday:"long",day:"numeric",month:"long",timeZone:"Europe/Lisbon"}));}
 const rank={live:0,upcoming:1,finished:2},list=games.filter(g=>Object.hasOwn(rank,statusOf(g)));
 let chosen=null;
 function compare(a,b){const sa=statusOf(a),sb=statusOf(b);if(rank[sa]!==rank[sb])return rank[sa]-rank[sb];const ai=sbCompetitionPriority(index.info(a).canonical),bi=sbCompetitionPriority(index.info(b).canonical);if(ai!==bi)return ai-bi;if(sa==="live"){const av=field(a,["coverage_mlive"],false),bv=field(b,["coverage_mlive"],false),ac=av===true||av===1||av==="true",bc=bv===true||bv===1||bv==="true";if(ac!==bc)return ac?-1:1;}const time=String(matchKickoff(a)).localeCompare(String(matchKickoff(b)));return sa==="finished"?-time:time;}
 for(const g of list)if(!chosen||compare(g,chosen)<0)chosen=g;
 if(!chosen){if(summary)summary.textContent="Sem jogos disponíveis";const empty='<div class="sb-impact-spotlight-empty"><strong>Sem jogos para destacar</strong><small>Altera os filtros para consultar outros encontros.</small></div>';if(root.innerHTML!==empty)root.innerHTML=empty;return;}
 const home=field(chosen,["home","home_name","home_team","team_home"],"Equipa casa"),away=field(chosen,["away","away_name","away_team","team_away"],"Equipa visitante");
 const h=field(chosen,["home_score","score_home","home_goals","home_points"]),a=field(chosen,["away_score","score_away","away_goals","away_points"]),state=statusOf(chosen),clock=liveClockInfo(chosen),score=state==="upcoming"?"VS":h!==""&&a!==""?String(h)+" : "+String(a):"—";
 if(summary){const label=String(home)+" "+score+" "+String(away);if(summary.textContent!==label)summary.textContent=label;}
 const comp=index.info(chosen).name||"Competição",{id,slug}=sbFixtureRef(chosen,sport);
 const hl=field(chosen,["home_logo","home_team_logo"]),al=field(chosen,["away_logo","away_team_logo"]);
 const dt=new Date(matchKickoff(chosen)),dateText=Number.isNaN(dt.getTime())?"A confirmar":dt.toLocaleString("pt-PT",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Lisbon"});
 const stateText=state==="live"?"EM DIRETO":state==="finished"?"TERMINADO":"PRÓXIMO JOGO",time=state==="live"?clock.label||"Em direto":state==="finished"?"Resultado final":dateText;
 const attrs=state==="live"&&clock.minute!==null&&!clock.paused?' data-live-clock="true" data-live-base="'+clock.minute+'" data-live-start="'+Date.now()+'"':"";
 const portrait=(name,logo)=>'<span class="sb-impact-team"><span class="sb-impact-crest">'+(logo?'<img src="'+esc(logo)+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">':'')+'<i>'+esc(String(name).slice(0,2).toUpperCase())+'</i></span><b>'+esc(name)+'</b></span>';
 const html='<button type="button" class="sb-impact-match match-open '+state+'"'+attrs+' data-match-id="'+esc(id)+'" data-match-slug="'+esc(slug)+'" data-match-sport="'+sport+'" data-match-time="'+esc(matchKickoff(chosen))+'" data-home="'+esc(home)+'" data-away="'+esc(away)+'" data-score="'+esc(score)+'" data-home-logo="'+esc(hl)+'" data-away-logo="'+esc(al)+'" data-competition="'+esc(comp)+'"'+(!id&&!slug?' disabled':'')+'><span class="sb-impact-match-meta"><span class="sb-impact-match-status"><i></i>'+stateText+'</span><span class="sb-impact-match-comp">'+esc(comp)+'</span></span><span class="sb-impact-scoreline">'+portrait(home,hl)+'<span class="sb-impact-result"><strong>'+esc(score)+'</strong><time class="sb-impact-clock fixture-card-time">'+esc(time)+'</time></span>'+portrait(away,al)+'</span><span class="sb-impact-match-foot">'+(id||slug?'Abrir centro do jogo <b>↗</b>':'Detalhes indisponíveis')+'</span></button>';
 const wasFocused=root.contains(document.activeElement)&&root.querySelector(".sb-impact-match")?.dataset.matchId===String(id);
 if(root.innerHTML!==html){root.innerHTML=html;if(wasFocused)root.querySelector(".sb-impact-match")?.focus({preventScroll:true});}
}
let sbFoldMinorCompetitions=true;
const sbFixtureGroupChoices=new Map(),sbFixtureDeferredGroups=new Map();
const sbFixtureFoldAll=document.getElementById("sbFixtureFoldAll");
function sbSetFixtureGroup(button,open){
 const list=button.parentElement.querySelector(".fixture-list");if(!list)return;
 if(open&&!list.firstElementChild){const make=sbFixtureDeferredGroups.get(button.dataset.foldKey);if(make)list.innerHTML=make();}
 button.setAttribute("aria-expanded",String(open));list.hidden=!open;if(!open&&list.firstElementChild)list.replaceChildren();
}
function sbSyncFixtureFoldButton(show){
 if(!sbFixtureFoldAll)return;
 sbFixtureFoldAll.hidden=!show;sbFixtureFoldAll.setAttribute("aria-pressed",String(sbFoldMinorCompetitions));
 sbFixtureFoldAll.textContent=sbFoldMinorCompetitions?"Expandir todas":"Recolher outras";
}
if(sbFixtureFoldAll)sbFixtureFoldAll.addEventListener("click",()=>{
 sbFoldMinorCompetitions=!sbFoldMinorCompetitions;sbFixtureGroupChoices.clear();
 for(const button of box.querySelectorAll(".sb-fixture-group-toggle"))sbSetFixtureGroup(button,!sbFoldMinorCompetitions||button.dataset.minor!=="true");
 sbSyncFixtureFoldButton(true);
});
// Keep unchanged competition DOM (including loaded crests and favorite buttons).
// Signatures use the original render model, not DOM modified by live clocks or
// the account/favorites scripts. Only changed groups need HTML parsing.
const sbFixtureNodeSignatures=new WeakMap();
let sbFixtureGroupNumber=0,sbFixtureGroupIds=new Map();
function sbFixtureMarkupSignature(markup){return markup.replace(/data-live-start="\d+"/g,'data-live-start=""');}
function sbFixtureElement(markup){const t=document.createElement("template");t.innerHTML=markup;return t.content.firstElementChild;}
function sbReorderFixtureNodes(parent,desired){
 const keep=new Set(desired);
 for(const child of [...parent.children])if(!keep.has(child))child.remove();
 let cursor=parent.firstElementChild;
 for(const child of desired){if(child===cursor)cursor=cursor.nextElementSibling;else parent.insertBefore(child,cursor);}
}
function sbPaintFixtureLayout(models){
 let layout=box.querySelector(".live-fixtures-layout");
 const active=layout?.contains(document.activeElement)?document.activeElement:null;
 const activeId=active?.dataset.matchId,activeSlug=active?.dataset.matchSlug,activeFav=active?.dataset.favoriteKey,activeFold=active?.dataset.foldKey;
 if(!layout){
  layout=sbFixtureElement('<div class="live-fixtures-layout"></div>');
  const panel=box.querySelector("#sbMatchFavorites");
  for(const node of [...box.children])if(node!==panel)node.remove();
  box.append(layout);
 }
 const oldSections=new Map([...layout.children].map(node=>[node.dataset.fixtureSection,node]));
 const desiredSections=[];
 for(const model of models){
  let section=oldSections.get(model.key);
  if(!section){section=sbFixtureElement('<section class="live-section"><div class="live-competition-grid"></div></section>');section.dataset.fixtureSection=model.key;}
  if(section.className!==model.className)section.className=model.className;
  let header=section.querySelector(".live-section-title"),grid=section.querySelector(".live-competition-grid");
  if(!header||sbFixtureNodeSignatures.get(header)!==model.header){
   const next=sbFixtureElement(model.header);sbFixtureNodeSignatures.set(next,model.header);
   if(header)header.replaceWith(next);else section.insertBefore(next,grid);
  }
  const oldGroups=new Map([...grid.children].map(node=>[node.querySelector(".sb-fixture-group-toggle")?.dataset.foldKey,node]));
  const desiredGroups=model.groups.map(group=>{
   const old=oldGroups.get(group.key);
   if(old&&sbFixtureNodeSignatures.get(old)===group.signature)return old;
   const node=sbFixtureElement(group.markup);sbFixtureNodeSignatures.set(node,group.signature);return node;
  });
  sbReorderFixtureNodes(grid,desiredGroups);
  desiredSections.push(section);
 }
 sbReorderFixtureNodes(layout,desiredSections);
 // Only re-focus when the focused control was actually replaced. Unchanged
 // rows retain their native focus, scroll anchoring, and image load state.
 if(active&&document.activeElement!==active){
  const find=()=>[...layout.querySelectorAll("button")].find(b=>activeId?b.dataset.matchId===activeId:activeSlug?b.dataset.matchSlug===activeSlug:activeFav?b.dataset.favoriteKey===activeFav:activeFold?b.dataset.foldKey===activeFold:false);
  const restore=layout.contains(active)?active:find();
  if(restore)restore.focus({preventScroll:true});
  // Favorite controls are mounted by the app observer on the next frame.
  else if(activeFav)queueMicrotask(()=>requestAnimationFrame(()=>{if(box.contains(layout)&&document.activeElement===document.body)find()?.focus({preventScroll:true});}));
 }
}
function sbFavoriteLeagueMeta(entry,index){
 const sample=index?.sampleByKey.get(entry.key)||{},name=entry.item.name,country=entry.item.country;
 const known=window.SBLeagueFavorites?.get(sport,entry.key);
 return {key:entry.key,name,country,aliases:entry.keys||[],slug:entry.league?leagueSlugs[entry.league.name]:String(field(sample,["competition_slug","league_slug"],"")||known?.slug||""),logo:competitionBadgeInfo(sample,name,country).logo||known?.logo||"",count:entry.item.count,live:entry.item.live};
}
function sbToggleFavoriteLeague(key){
 const index=fixtureIndexCache;if(!index)return;
 const entry=[...index.fixedLeagues,...index.otherLeagues].find(x=>x.key===key||x.keys?.includes(key));
 const item=entry?sbFavoriteLeagueMeta(entry,index):window.SBLeagueFavorites?.get(sport,key);
 if(!item||!window.SBLeagueFavorites)return;
 const result=window.SBLeagueFavorites.toggle(sport,item);
 if(result!==null){sidebarPaintKey="";render({matches:lastMatches},lastSidebarMatches);}
}
function render(data,sidebarMatches){
const selectedDay=date();
const listDate=document.getElementById("sbMatchListDate");if(listDate)listDate.textContent=leagueBrowse?(leagueDateFilter?fixtureDayName(leagueDateFilter):leagueHubTab==="results"?"Resultados da liga":"Calendário da liga"):new Date(selectedDay+"T12:00:00Z").toLocaleDateString("pt-PT",{timeZone:"Europe/Lisbon",day:"numeric",month:"short",weekday:"short"});
const incoming=Array.isArray(data.matches)?data.matches:[];
const allGames=incoming.every(g=>fixtureDay(g)===selectedDay)?incoming:incoming.filter(g=>fixtureDay(g)===selectedDay);
if(Array.isArray(sidebarMatches))lastSidebarMatches=sidebarMatches;
lastMatches=allGames;
const index=indexFixtures(allGames,lastSidebarMatches,sport);
const {sidebarGames,fixedLeagues,fixedKeys,otherLeagues,sampleByKey,definitions:fixedDefinitions}=index;
const options=index.primary.options,catalog=index.side.options;
const favoriteMarks=(()=>{try{const a=JSON.parse(localStorage.getItem("sb_favorite_leagues")||"[]");return new Set(Array.isArray(a)?a:[]);}catch{return new Set();}})();
const favoriteCandidates=[...fixedLeagues,...otherLeagues].filter(e=>favoriteMarks.has(e.key)||e.keys?.some(k=>favoriteMarks.has(k)));
const favoriteShortcuts=window.SBLeagueFavorites?.reconcile(sport,favoriteCandidates.map(e=>sbFavoriteLeagueMeta(e,index)))||[];
const absentFavorites=favoriteShortcuts.filter(e=>!e.available).map(e=>({key:e.key,item:{name:e.name,country:e.country,count:0,live:0,upcoming:0,finished:0,savedOnly:true,logo:e.logo},fixed:false}));
const sidebarOthers=[...otherLeagues,...absentFavorites];
window.SBLeagueFavorites?.paintGames(favoriteShortcuts,competitionFilter);
window.SBHub?.update(allGames,sidebarGames,[...fixedLeagues,...sidebarOthers].map(l=>({key:l.key,name:l.item.name,country:l.item.country})),sport,selectedDay,g=>sbCompetitionPriority(index.info(g).canonical));
const compName=g=>index.info(g).name,compCountry=g=>index.info(g).country,canonicalKey=g=>index.info(g).canonical;
const selectedLeague=fixedDefinitions.find(l=>l.key===competitionFilter);
const availableLeagueGames=competitionFilter?(index.side.byKey.get(competitionFilter)||[]):sidebarGames;
const currentLeagueGames=competitionFilter?(index.primary.byKey.get(competitionFilter)||[]):allGames;
const leagueSample=competitionFilter?sampleByKey.get(competitionFilter):null;
const currentName=selectedLeague?.name||competitionFilter.split("|")[0],currentCountry=selectedLeague?.country||competitionFilter.split("|")[1]||"";
const rememberedLeague=competitionFilter?window.SBLeagueFavorites?.get(sport,competitionFilter):null;
const currentSlug=selectedLeague?leagueSlugs[selectedLeague.name]:String(field(leagueSample||{},["competition_slug","league_slug"],"")||rememberedLeague?.slug||normaliseLiveCompetition(currentName).replace(/ /g,"-"));
syncLeagueHub(competitionFilter&&currentSlug?{key:competitionFilter,name:currentName,country:currentCountry,slug:currentSlug,sport,sample:leagueSample,definition:selectedLeague,savedCalendar:!!rememberedLeague?.slug,games:availableLeagueGames,dates:hubDateOptions(leagueBrowse?availableLeagueGames:currentLeagueGames),upcoming:availableLeagueGames.filter(g=>index.info(g).state==="upcoming").length,finished:availableLeagueGames.filter(g=>index.info(g).state==="finished").length}:null);
if(competitionSelect){
 const selected=competitionFilter;
 const selectRevision=index.revision+"|"+absentFavorites.map(e=>e.key).join(";");
 if(selectPaintRevision!==selectRevision){selectPaintRevision=selectRevision;
 competitionSelect.replaceChildren();
 const allOption=document.createElement("option");allOption.value="";allOption.textContent="Todas as competições";competitionSelect.append(allOption);
 [...fixedLeagues.map(x=>[x.key,x.item]),...[...catalog.entries()].filter(([key])=>!fixedKeys.has(key)),...absentFavorites.map(e=>[e.key,e.item])].sort((a,b)=>a[1].name.localeCompare(b[1].name,"pt")).forEach(([key,item])=>{const option=document.createElement("option");option.value=key;option.textContent=competitionFlag(item.country)+"  🏆  "+item.name+(item.country?" · "+item.country:"");competitionSelect.append(option);});
 }
 if(competitionSelect.value!==selected)competitionSelect.value=selected;
}
const rail=document.getElementById("liveCompetitionRail");
if(rail&&railPaintRevision!==index.revision){railPaintRevision=index.revision;
 const railPriority=entry=>sbCompetitionPriority(index.info(index.sampleByKey.get(entry[0])||{}).canonical);
 const ranked=[...options.entries()].sort((a,b)=>railPriority(a)-railPriority(b)||b[1].count-a[1].count||a[1].name.localeCompare(b[1].name,"pt"));
 const chips=[["","Todas",allGames.length],...ranked.slice(0,6).map(([key,item])=>[key,item.name,item.count])];
 rail.innerHTML='<span class="live-competition-caption">ACESSO RÁPIDO</span><div class="live-competition-chips">'+chips.map(([key,name,count])=>{const item=key?options.get(key):null;const flag=item?competitionFlag(item.country):"🌐";return '<button type="button" class="live-competition-chip'+(competitionFilter===key?' active':'')+'" data-comp-filter="'+esc(key)+'"><span class="chip-symbol">'+flag+'</span><span class="chip-name">'+esc(name)+'</span><b>'+String(count).padStart(2,"0")+'</b></button>';}).join("")+'</div>';
}
const sidebar=document.getElementById("liveLeagueSidebar");
const cachedMode=(()=>{try{return localStorage.getItem("sb_sidebar_mode")||"all";}catch(e){return "all";}})();
const savedString=(()=>{try{return localStorage.getItem("sb_favorite_leagues")||"[]";}catch(e){return "[]";}})();
const sidebarKey=index.revision+"|"+cachedMode+"|"+savedString;
if(sidebar&&sidebarPaintKey!==sidebarKey){sidebarPaintKey=sidebarKey;
 const fixed=fixedLeagues;
 const mainLeagues=fixed;
 const others=sidebarOthers;
 const display=[...fixed,...others];
 const total=sidebarGames.length;
 const allCount=document.getElementById("liveAllLeagueCount");
 const totalLabel=document.getElementById("liveLeagueTotal");
 if(allCount)allCount.textContent=String(total);
 if(totalLabel)totalLabel.textContent=String(display.length).padStart(2,"0");
 const getSavedLeagues=()=>{try{return new Set(JSON.parse(localStorage.getItem("sb_favorite_leagues")||"[]"));}catch(e){return new Set();}};
const savedLeagues=getSavedLeagues();
const leagueRow=({key,item,keys=[]})=>{
  const selected=competitionFilter===key||keys.includes(competitionFilter);
  const sample=sampleByKey.get(key)||(item.logo?{competition_logo:item.logo}:{});
  const badge=competitionBadgeHtml(sample,item.name,item.country);
  const live=item.live||0,total=item.count||0;
  const european=sport==="football"&&europeanLeagueNames.includes(item.name),cal=european?leagueCalendarCache.get(sport+"|"+leagueSlugs[item.name]):null;
  const upcoming=item.upcoming||0,drawPending=european&&item.name==="Liga Conferência"&&!upcoming&&fixtureDay({time:new Date().toISOString()})<"2027-01-15",unknown=european&&!drawPending&&!upcoming&&(!cal||cal.partial),number=european?upcoming:total;
  const countTitle=european?(drawPending?"0 jogos próximos confirmados · sorteio a 15/01":unknown?"Calendário por confirmar":(cal?.partial?"Pelo menos ":"")+upcoming+" jogos próximos · "+(item.finished||0)+" terminados"):"";
  const isSaved=savedLeagues.has(key);
  return '<div class="sbx-league-entry" data-search="'+esc(item.name+" "+item.country+" "+sbLeagueCountryName(item.country))+'"><button type="button" class="sbx-league-row'+(selected?' is-active':'')+'" data-league-filter="'+esc(key)+'">'+badge+'<span class="sbx-league-copy"><b>'+esc(item.name)+'</b><small>'+esc(item.country||"Competição")+'</small></span><span class="sbx-league-counts"'+(european?' title="'+esc(countTitle)+'" aria-label="'+esc(countTitle)+'"':'')+'>'+(live?'<i class="sbx-live-count">'+live+' ao vivo</i>':european?'<i>'+(drawPending?'sorteio':'próx.')+'</i>':'')+'<b>'+(item.savedOnly?'—':unknown?'…':(european&&cal?.partial&&!drawPending?'≥':'')+String(number).padStart(2,"0"))+'</b></span></button><button type="button" class="sbx-league-save'+(isSaved?' is-saved':'')+'" data-save-league="'+esc(key)+'" aria-pressed="'+(isSaved?'true':'false')+'" aria-label="'+(isSaved?'Remover dos favoritos':'Guardar nos favoritos')+'" title="'+(isSaved?'Remover dos favoritos':'Guardar nos favoritos')+'">'+(isSaved?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 2.8 5.7 6.3.9-4.55 4.45 1.08 6.28L12 17.15l-5.63 2.98 1.08-6.28L2.9 9.4l6.3-.9L12 2.8Z"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 2.8 5.7 6.3.9-4.55 4.45 1.08 6.28L12 17.15l-5.63 2.98 1.08-6.28L2.9 9.4l6.3-.9L12 2.8Z"/></svg>')+'</button></div>';
};
const mode=(()=>{try{return localStorage.getItem("sb_sidebar_mode")||"all";}catch(e){return "all";}})();
const inMode=x=>mode==="live"?(x.item.live||0)>0:mode==="upcoming"?(x.item.upcoming||0)>0:mode==="favorites"?savedLeagues.has(x.key):true;
const modeMain=mode==="favorites"?[]:mainLeagues.filter(inMode),modeOthers=mode==="favorites"?[]:others.filter(inMode),modeDisplay=display.filter(inMode);
const favorites=modeDisplay.filter(x=>savedLeagues.has(x.key));
const liveInSidebar=display.reduce((n,x)=>n+(x.item.live||0),0);
const upcomingInSidebar=display.reduce((n,x)=>n+(x.item.upcoming||0),0);
const favoriteCount=display.filter(x=>savedLeagues.has(x.key)).length;
const group=(key,label,icon,items,open=false,country=false)=>{
 if(!items.length)return "";
 const live=items.reduce((n,x)=>n+(x.item.live||0),0),groupKey=sport+"|"+key,expanded=sbLeagueGroupState.has(groupKey)?sbLeagueGroupState.get(groupKey):open||items.some(x=>x.key===competitionFilter||x.keys?.includes(competitionFilter));
 return '<div class="sbx-league-group'+(country?' sbx-country-group':'')+(expanded?' is-open':'')+'" data-group-key="'+esc(groupKey)+'" data-group-label="'+esc(label)+'" data-default-open="'+open+'"><button type="button" class="sbx-group-toggle" data-league-group="'+esc(groupKey)+'" aria-expanded="'+expanded+'"><span class="sbx-group-icon" aria-hidden="true">'+icon+'</span><span class="sbx-group-label">'+esc(label)+'</span>'+(live?'<span class="sbx-group-live" title="'+live+' jogos ao vivo">'+live+' <i></i></span>':'')+'<span class="sbx-group-count">'+items.length+'</span><svg class="sbx-group-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m5 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="sbx-group-body"'+(expanded?'':' hidden')+'>'+items.map(leagueRow).join("")+'</div></div>';
};
const port=modeMain.filter(x=>x.item.country==="Portugal"),euro=modeMain.filter(x=>x.item.country==="Europa"),major=modeMain.filter(x=>!["Portugal","Europa"].includes(x.item.country));
const countryGroups=new Map();
for(const x of modeOthers){const name=sbLeagueCountryName(x.item.country),key=sbLeagueSearchKey(name);if(!countryGroups.has(key))countryGroups.set(key,{name,raw:x.item.country,items:[]});countryGroups.get(key).items.push(x);}
const otherGroups=[...countryGroups.values()].sort((a,b)=>a.name.localeCompare(b.name,"pt")).map(g=>group("country:"+sbLeagueSearchKey(g.name),g.name,competitionFlag(g.raw),g.items,false,true)).join("");
const previousScroller=sidebar.querySelector(".sbx-league-groups"),previousScroll=sidebar.dataset.renderedMode===mode?previousScroller?.scrollTop||0:0;
const previousOptions=sidebar.querySelector(".sbx-league-options"),leagueScope=sbCurrentLeagueScope();
const optionsOpen=previousOptions?previousOptions.open:mode!=="all"||leagueScope!=="all";
const optionLabel=({all:"Todas",live:"Ao vivo",upcoming:"Próximas",favorites:"Favoritas"})[mode]||"Todas";
const scopeLabel=({all:"",portugal:"Portugal",europe:"Europa",major:"Top ligas",countries:"Países"})[leagueScope]||"";
sidebar.dataset.renderedMode=mode;
sidebar.innerHTML='<details class="sbx-league-options"'+(optionsOpen?' open':'')+'><summary><span>Filtrar ligas</span><small>'+esc([mode!=="all"?optionLabel:"",scopeLabel].filter(Boolean).join(" · ")||"Todas")+'</small><i aria-hidden="true">⌄</i></summary><div class="sbx-sidebar-modes" role="group" aria-label="Filtrar competições">'+
'<button type="button" data-sidebar-mode="all" class="'+(mode==="all"?'active':'')+'" aria-pressed="'+(mode==="all")+'"><span>Todas</span><b>'+display.length+'</b></button>'+
'<button type="button" data-sidebar-mode="live" class="'+(mode==="live"?'active':'')+'" aria-pressed="'+(mode==="live")+'"><i></i><span>Ao vivo</span><b>'+liveInSidebar+'</b></button>'+
'<button type="button" data-sidebar-mode="upcoming" class="'+(mode==="upcoming"?'active':'')+'" aria-pressed="'+(mode==="upcoming")+'"><span>Próximos</span><b>'+upcomingInSidebar+'</b></button>'+
'<button type="button" data-sidebar-mode="favorites" class="'+(mode==="favorites"?'active':'')+'" aria-pressed="'+(mode==="favorites")+'"><span>Favoritas</span><b>'+favoriteCount+'</b></button></div>'+
'<div class="sbx-scope-nav" role="group" aria-label="Navegar por categorias">'+[["all","Tudo","▤"],["portugal","Portugal","🇵🇹"],["europe","Europa","🏆"],["major","Top ligas","⚽"],["countries","Países","🌍"]].map(([key,title,icon])=>'<button type="button" data-league-scope="'+key+'" aria-pressed="false"><span aria-hidden="true">'+icon+'</span>'+title+'</button>').join("")+'</div></details><p class="sbx-browse-caption" hidden></p>'+
'<div class="sbx-league-groups" role="region" aria-label="Grupos de competições" tabindex="0">'+
group("favorites","Favoritas","★",favorites,true)+
group("portugal","Portugal","🇵🇹",port,true)+
group("europe","Competições europeias","🏆",euro,true)+
group("major","Grandes ligas","⚽",major,true)+
(otherGroups?'<details class="sbx-other-country-list"><summary><span>Outras ligas por país</span><b class="sbx-other-country-count">'+countryGroups.size+'</b><i aria-hidden="true">⌄</i></summary><div class="sbx-other-country-body">'+otherGroups+'</div></details>':"")+
(modeDisplay.length?'':'<div class="sbx-search-empty sbx-base-empty"><b>'+(mode==="favorites"?'Ainda não tens ligas favoritas':'Sem competições neste filtro')+'</b><span>'+(mode==="favorites"?'Guarda uma liga tocando na estrela ao lado do nome.':'Experimenta outra opção para ver mais jogos.')+'</span></div>')+'</div>';
sbApplyLeagueSearch(sidebar,document.getElementById("liveLeagueSearch")?.value||"");
sidebar.querySelector(".sbx-league-groups").scrollTop=previousScroll;
const liveTotal=index.side.live,upcomingTotal=index.side.upcoming;
const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=String(v).padStart(2,"0");};
set("sidebarLiveCount",liveTotal);set("sidebarUpcomingCount",upcomingTotal);set("topModeAllCount",display.length);set("topModeLiveCount",liveInSidebar);set("topModeUpcomingCount",upcomingInSidebar);set("topModeFavoritesCount",favoriteCount);const activeMode=(()=>{try{return localStorage.getItem("sb_sidebar_mode")||"all";}catch(e){return "all";}})();document.querySelectorAll("#liveModeTiles [data-mode]").forEach(b=>{const on=b.dataset.mode===activeMode;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));});set("liveOverviewTotal",allGames.length);set("liveOverviewNow",index.primary.live);set("liveOverviewLeagues",new Set(allGames.map(g=>index.info(g).canonical)).size);
}
const mobileToolsLabel=document.querySelector("#sbMobileToolsToggle b");if(mobileToolsLabel)mobileToolsLabel.textContent=searchTerm||competitionFilter?"Mais opções •":"Mais opções";
const mobileLeagueSelection=document.getElementById("sbMobileLeagueSelection");if(mobileLeagueSelection)mobileLeagueSelection.textContent=competitionFilter?currentName:"Todas as ligas";
const activeLeagueKey=competitionFilter||"";
const activeCanonical=selectedLeague?.key||index.info(leagueSample||{}).canonical;
for(const b of document.querySelectorAll("[data-league-filter]")){const key=b.dataset.leagueFilter||"",on=key===activeLeagueKey||(!!activeLeagueKey&&key===activeCanonical);b.classList.toggle("active",on);if(b.classList.contains("sbx-league-row")||b.classList.contains("sbx-all-leagues"))b.classList.toggle("is-active",on);}
if(rail)rail.querySelectorAll("[data-comp-filter]").forEach(b=>b.classList.toggle("active",b.dataset.compFilter===activeLeagueKey||!!activeLeagueKey&&index.info(sampleByKey.get(b.dataset.compFilter)||{}).canonical===activeCanonical));
if(competitionCount)competitionCount.textContent=String(options.size).padStart(2,"0");
const covered=index.covered??(index.covered=allGames.filter(g=>{const v=field(g,["coverage_mlive"],false);return v===true||v===1||String(v).toLowerCase()==="true";}).length);
if(coverageCount)coverageCount.textContent=String(covered).padStart(2,"0");
const selectedMode=(()=>{try{return localStorage.getItem("sb_sidebar_mode")||"all";}catch(e){return "all";}})();
const favoriteCompetitionKeys=(()=>{try{return new Set(JSON.parse(localStorage.getItem("sb_favorite_leagues")||"[]"));}catch(e){return new Set();}})();
const gamePool=competitionFilter?(leagueBrowse?availableLeagueGames:currentLeagueGames):allGames;
const games=gamePool.filter(g=>{
 const hay=searchTerm?[field(g,["home","home_name","home_team","team_home"],""),field(g,["away","away_name","away_team","team_away"],""),compName(g),compCountry(g)].join(" ").toLocaleLowerCase("pt"):"";
 const modeMatches=competitionFilter&&leagueBrowse?true:selectedMode==="live"?statusOf(g)==="live":selectedMode==="upcoming"?statusOf(g)==="upcoming":selectedMode==="favorites"?(favoriteCompetitionKeys.has(canonicalKey(g))||favoriteCompetitionKeys.has(compName(g)+"|"+compCountry(g))):true;
 return (!hubMine||window.SBHub?.isMineRaw(g,sport))&&(!searchTerm||hay.includes(searchTerm))&&modeMatches&&(leagueBrowse||status==="all"||statusOf(g)===status)&&(!competitionFilter||leagueHubTab!=="results"||statusOf(g)==="finished")&&(!competitionFilter||!leagueDateFilter||fixtureDay(g)===leagueDateFilter);
});
sbPaintMatchdaySpotlight(games,index);
const resultCount=document.getElementById("sbCleanVisibleCount");if(resultCount){resultCount.hidden=!!box.hidden;resultCount.textContent=games.length+" "+(games.length===1?"jogo":"jogos");}
for(const btn of document.querySelectorAll(".sb-clean-controls button[data-sport],.sb-clean-controls button[data-status],.sb-clean-controls button[data-day]")){const selected=btn.dataset.sport!==undefined?btn.dataset.sport===sport:btn.dataset.status!==undefined?btn.dataset.status===status:Number(btn.dataset.day)===sbCalendarDisplayOffset();btn.setAttribute("aria-pressed",String(selected));}

if(overviewPaintRevision!==index.revision){overviewPaintRevision=index.revision;if(totalGames)totalGames.textContent=String(allGames.length);renderLiveHeroSpotlight(allGames);renderLiveRadar(allGames);if(liveGames)liveGames.textContent=String(index.primary.live);}
const allowMinorFold=sport==="football"&&!competitionFilter&&!searchTerm&&selectedMode!=="favorites"&&!hubMine;
sbSyncFixtureFoldButton(false);
if(box.hidden)return;
box.classList.toggle("sb-large-fixtures",games.length>150);
box.classList.toggle("sb-league-schedule",!!competitionFilter&&leagueBrowse);
if(!games.length&&hubSelection&&leagueHubPending.has(leagueDataKey(hubSelection,"calendar"))){box.innerHTML='<div class="empty"><div class="empty-icon">◷</div><strong>A procurar jogos e resultados…</strong><p>A consultar as próximas jornadas e os últimos encontros desta competição.</p></div>';return;}
if(!games.length){box.innerHTML='<div class="empty"><div class="empty-icon">⌕</div><strong>'+(competitionFilter&&!searchTerm?'Sem jogos disponíveis nesta competição':searchTerm?'Nenhum jogo corresponde à pesquisa':hubMine?'Sem jogos dos favoritos nesta seleção':'Não há jogos para mostrar')+'</strong><p>'+(competitionFilter&&leagueBrowse?'A fonte ainda não devolveu encontros desta liga nas datas consultadas.':'Experimenta alterar a pesquisa, a competição, o estado ou a data selecionada.')+'</p></div>';return;}
const rankByCompetition=sport==="football"&&!competitionFilter&&!leagueBrowse;
// Partition, never concatenate duplicates: favorite games appear in exactly one section.
const showFavoriteFirst=!competitionFilter&&!searchTerm&&!hubMine;
const favoriteGames=showFavoriteFirst?games.filter(g=>favoriteCompetitionKeys.has(canonicalKey(g))||favoriteCompetitionKeys.has(compName(g)+"|"+compCountry(g))):[];
const favoriteSet=new Set(favoriteGames),remainingGames=games.filter(g=>!favoriteSet.has(g));
const otherSections=rankByCompetition?sbRankedFixtureSections(remainingGames,canonicalKey):(status==="all"||leagueBrowse)?[
{key:"live",title:"A decorrer",games:remainingGames.filter(g=>statusOf(g)==="live")},
{key:"upcoming",title:"A seguir",games:remainingGames.filter(g=>statusOf(g)==="upcoming")},
{key:"finished",title:"Terminados",games:remainingGames.filter(g=>statusOf(g)==="finished")}
].filter(x=>x.games.length):[{key:status,title:status==="live"?"A decorrer":status==="upcoming"?"A seguir":status==="finished"?"Resultados finais":"Jogos",games:remainingGames}].filter(x=>x.games.length);
const sections=[...(favoriteGames.length?[{key:"favorite",title:"Ligas favoritas",games:favoriteGames,ranked:true}]:[]),...otherSections];
const nextFixtureIds=new Map();sbFixtureDeferredGroups.clear();
const sectionModels=sections.map(section=>{
const groups=new Map();
section.games.forEach(g=>{
let c=field(g,["competition_name","competition","league_name","league"],"Outras competições");
if(typeof c==="object")c=field(c,["name","title"],"Outras competições");
const country=field(g,["country","country_name"],"");
const dateKey=competitionFilter&&leagueBrowse?fixtureDay(g):null;
const canonical=canonicalKey(g);
const groupKey=canonical+(dateKey!==null?"|"+dateKey:"");
if(!groups.has(groupKey)){const fixed=fixedDefinitions.find(l=>l.key===canonical);groups.set(groupKey,{name:fixed?.name||String(c),country:fixed?.country||String(country),items:[],date:dateKey,rawName:String(c),rawCountry:String(country)});}
groups.get(groupKey).items.push(g);
});
const orderedGroups=[...groups.values()].sort((a,b)=>{
if(a.date&&b.date&&a.date!==b.date)return section.key==="finished"?b.date.localeCompare(a.date):a.date.localeCompare(b.date);
if(a.date&&!b.date)return -1;if(b.date&&!a.date)return 1;
const priorityA=sbCompetitionPriority(index.info(a.items[0]).canonical),priorityB=sbCompetitionPriority(index.info(b.items[0]).canonical);
if(priorityA!==priorityB)return priorityA-priorityB;
return a.name.localeCompare(b.name,"pt")||a.country.localeCompare(b.country,"pt");
});
const groupModels=orderedGroups.map((group,groupIndex)=>{
const minor=allowMinorFold&&section.key!=="live"&&section.key!=="favorite"&&sbCompetitionPriority(index.info(group.items[0]).canonical)>=100&&!(sections[0]===section&&groupIndex===0);
const groupChoice=JSON.stringify([sport,section.key,group.name,group.country,group.date,allowMinorFold?"general":"filtered"]);
const groupId=sbFixtureGroupIds.get(groupChoice)||"sb-fixture-group-"+(++sbFixtureGroupNumber);nextFixtureIds.set(groupChoice,groupId);
const open=sbFixtureGroupChoices.has(groupChoice)?sbFixtureGroupChoices.get(groupChoice):!(allowMinorFold&&sbFoldMinorCompetitions&&minor);
const makeFixtures=()=>[...group.items].sort((a,b)=>{
const order={live:0,upcoming:1,finished:2};const sa=statusOf(a),sb=statusOf(b);
if((order[sa]??3)!==(order[sb]??3))return (order[sa]??3)-(order[sb]??3);
const timeOrder=String(matchKickoff(a)).localeCompare(String(matchKickoff(b)));return section.key==="finished"&&competitionFilter?-timeOrder:timeOrder;
}).map(g=>{
const home=field(g,["home","home_name","home_team","team_home"],"Equipa casa"),away=field(g,["away","away_name","away_team","team_away"],"Equipa visitante");
const hs=field(g,["home_score","score_home","home_goals","home_points"]),as=field(g,["away_score","score_away","away_goals","away_points"]);
const hasScore=hs!==""&&as!=="",score=hasScore?esc(hs)+" : "+esc(as):"—";
const kickoff=matchKickoff(g);
const clockInfo=liveClockInfo(g);
let timeLabel=clockInfo.label;
if(statusOf(g)==="upcoming")timeLabel=kickoffLabel(g,leagueBrowse);else if(!timeLabel&&kickoff)timeLabel=kickoffLabel(g);
const {id:matchId,slug:matchSlug}=sbFixtureRef(g,sport);
const homeLogo=field(g,["home_logo","home_team_logo"]),awayLogo=field(g,["away_logo","away_team_logo"]);
const liveNow=statusOf(g)==="live",finished=statusOf(g)==="finished";
const coverageValue=field(g,["coverage_mlive"],false);
const hasLiveCoverage=coverageValue===true||coverageValue===1||String(coverageValue).toLowerCase()==="true";
const metaClass=liveNow?"live-minute":finished?"finished-minute":"kickoff-time";
const stateLabel=liveNow?(timeLabel||"AO VIVO"):finished?(timeLabel||"FINAL"):(timeLabel||"POR COMEÇAR");const finishedDate=finished&&competitionFilter&&kickoff&&!Number.isNaN(new Date(kickoff).getTime())?sbFinishedDate.format(new Date(kickoff))+" · FT":"FT";
const clockAttrs=liveNow&&clockInfo.minute!==null&&!clockInfo.paused?' data-live-clock="true" data-live-base="'+clockInfo.minute+'" data-live-start="'+Date.now()+'"':"";
const liveMinute=clockInfo.minute!==null?String(clockInfo.minute)+"'":(timeLabel||"LIVE");
const livePaused=liveNow&&clockInfo.paused,moment=sbMomentFor(g);
const momentAttrs=moment?' data-moment-key="'+esc(fixtureIdentity(g))+'" data-moment-until="'+moment.until+'" data-moment-kind="'+moment.kind+'" data-moment-side="'+moment.side+'"':"";
return '<button type="button" class="match fixture-card match-open'+(liveNow?' is-live-match':finished?' is-finished-match':' is-upcoming-match')+(moment?' sb-has-moment':'')+'"'+momentAttrs+clockAttrs+' data-match-id="'+esc(matchId)+'" data-match-slug="'+esc(matchSlug)+'" data-match-sport="'+sport+'" data-match-time="'+esc(kickoff)+'" data-home="'+esc(home)+'" data-away="'+esc(away)+'" data-score="'+esc(score)+'" data-home-logo="'+esc(homeLogo)+'" data-away-logo="'+esc(awayLogo)+'" data-home-slug="'+esc(field(g,["home_slug","home_team_slug"]))+'" data-away-slug="'+esc(field(g,["away_slug","away_team_slug"]))+'" data-competition="'+esc(group.rawName)+'"><span class="fixture-card-head"><span class="fixture-state '+(liveNow?'state-live':finished?'state-finished':'state-upcoming')+'">'+(liveNow?'<i class="fixture-live-dot"></i>EM DIRETO':finished?'TERMINADO':'A SEGUIR')+'</span><span class="fixture-comp">'+esc(group.name)+'</span></span><span class="fixture-main"><span class="fixture-side home-side"'+sbEntityTeamAttrs(home,field(g,["home_slug","home_team_slug"]),homeLogo,sport)+'>'+sbTeamBadgeHtml(home,homeLogo)+'<b>'+esc(home)+'</b></span><strong class="fixture-score">'+(liveNow||finished?'<span class="sb-score-home">'+esc(hs===""?"–":hs)+'</span> <i>:</i> <span class="sb-score-away">'+esc(as===""?"–":as)+'</span>':'VS')+'</strong><span class="fixture-side away-side"'+sbEntityTeamAttrs(away,field(g,["away_slug","away_team_slug"]),awayLogo,sport)+'>'+sbTeamBadgeHtml(away,awayLogo)+'<b>'+esc(away)+'</b></span></span><span class="fixture-card-foot"><span class="fixture-card-time">'+(liveNow?esc(liveMinute)+(livePaused?'<span class="sb-interval-long"> · INTERVALO</span><span class="sb-interval-short" aria-label="Intervalo" title="Intervalo">INT.</span>':''):finished?esc(finishedDate):esc(stateLabel))+'</span><span class="fixture-card-open">VER CENTRO DO JOGO <b>↗</b></span></span>'+sbMomentMarkup(moment)+'</button>';
}).join("");
sbFixtureDeferredGroups.set(groupChoice,makeFixtures);
const markup='<div class="competition-block"><button type="button" class="group-title sb-fixture-group-toggle" data-fold-key="'+esc(groupChoice)+'" data-minor="'+minor+'" aria-expanded="'+open+'" aria-controls="'+groupId+'">'+competitionBadgeHtml(group.items[0],group.rawName,group.rawCountry)+'<span class="competition-heading-copy"><span class="competition-name">'+esc(group.date?fixtureDayName(group.date):group.name)+'</span>'+((group.date||group.country)?'<span class="competition-country">'+esc(group.date?group.name:sbLeagueCountryName(group.country))+'</span>':'')+'</span><span class="competition-count">'+group.items.length+' '+(group.items.length===1?'jogo':'jogos')+'</span><span class="sb-fixture-chevron" aria-hidden="true">⌄</span></button><div class="fixture-list" id="'+groupId+'"'+(open?'':' hidden')+'>'+(open?makeFixtures():"")+'</div></div>';
return {key:groupChoice,markup,signature:sbFixtureMarkupSignature(markup)};});
return {key:section.key,className:"live-section"+(section.ranked?" sb-rank-section sb-rank-"+section.key:""),header:'<div class="live-section-title"><span class="section-dot '+(section.key==="live"?"is-live":section.key==="finished"?"is-finished":"")+'"></span>'+esc(section.title)+'<b>'+section.games.length+'</b></div>',groups:groupModels};
});
sbFixtureGroupIds=nextFixtureIds;
sbPaintFixtureLayout(sectionModels);
sbSyncFixtureFoldButton(allowMinorFold&&!!box.querySelector('.sb-fixture-group-toggle[data-minor="true"]'));
}
function fetchMatchRange(modality,st,a,b,priority="auto",coverage="base",competition=""){
 const key=[modality,st,a,b,coverage,competition].join("|"),existing=fixtureRangePending.get(key);if(existing)return existing;
 const query="/api/live?sport="+modality+"&status="+st+"&date_from="+a+"&date_to="+b+(coverage==="base"?"":"&coverage="+coverage)+(competition?"&competition="+encodeURIComponent(competition):"");
 const promise=(async()=>{const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),coverage==="priority"?35000:15000);
 try{const early=coverage==="base"&&!competition?window.SBFirstFixtures?.take(query):null;const response=await (early||(window.SBLiveTransport?.fetch||fetch)(query,{cache:"no-store",priority,signal:controller.signal}));
 const data=await response.json();if(!response.ok||!Array.isArray(data.matches))throw new Error(data.error||"Resposta de jogos indisponível");window.SBNotifications?.observeFixtures(data.matches,modality,data.updatedAt,st==="all"&&a<=lisbonDay(new Date())&&b===lisbonDay(new Date())&&coverage==="base"&&!competition&&!data.partial,st==="live"&&b===lisbonDay(new Date())&&coverage==="base"&&!competition&&!data.partial);return {matches:data.matches,partial:!!data.partial,sourceLimited:!!data.sourceLimited,coverage:data.coverage||"base",sourceAt:sbMomentSnapshotTime(data.updatedAt)};}
 finally{clearTimeout(timeout);}})();
 fixtureRangePending.set(key,promise);promise.then(()=>fixtureRangePending.delete(key),()=>fixtureRangePending.delete(key));return promise;
}
function sbRetainFutureCatalogue(rows,now=Date.now()){
 return (rows||[]).filter(g=>statusOf(g)==="upcoming"&&Date.parse(matchKickoff(g))>now);
}
function loadDailyCatalogue(modality,today,force=false){
 const key=modality+"|"+today,now=Date.now(),cached=dailyCatalogueCache.get(key);
 if(cached?.pending||cached&&cached.expires>now&&(!force||!cached.partial||now-cached.started<45000))return cached.promise;
 const ranges=[[today,addDaysISO(today,6)],[addDaysISO(today,7),addDaysISO(today,13)]];
 const entry={expires:Infinity,pending:true,started:now,partial:true,parts:[],promise:null};
 entry.promise=Promise.all(ranges.map(async([from,to],i)=>{
  const previous=cached?.parts?.[i];
  if(previous&&!previous.partial&&now-previous.at<300000)return previous;
  try{
   const value=await fetchMatchRange(modality,"upcoming",from,to,"low");
   const retained=value.partial?sbRetainFutureCatalogue(previous?.matches):[];
   return {matches:mergeFixtures(retained,value.matches),partial:value.partial,at:Date.now()};
  }catch{return {matches:sbRetainFutureCatalogue(previous?.matches),partial:true,at:Date.now()};}
 })).then(parts=>{
  entry.parts=parts;entry.partial=parts.some(x=>x.partial);entry.pending=false;
  entry.expires=Date.now()+(entry.partial?60000:300000);
  return {matches:parts.flatMap(x=>x.matches),partial:entry.partial,modality,today};
 });
 dailyCatalogueCache.set(key,entry);while(dailyCatalogueCache.size>4)dailyCatalogueCache.delete(dailyCatalogueCache.keys().next().value);return entry.promise;
}
function sbCatalogueLabel(partial){
 const note=document.getElementById("sbCatalogueStatus");if(!note)return;
 const text=partial?"Próximos 14 dias · cobertura parcial":"";if(note.textContent!==text)note.textContent=text;note.hidden=!partial;note.title=partial?"Alguns encontros do calendário alargado ainda não foram recebidos. A lista da data selecionada tem um estado independente.":"";
}
// Short, per-tab snapshot of public fixtures only; always revalidate restored data.
const sbFixtureReturnKey="sb_public_fixtures_return_v1";
let sbFixtureSnapshotTimer=0;const sbFixtureSnapshotRecords=new Map();
function sbSaveReturnFixtures(record){
 if(record.restored||!activePrimaryKey||!Array.isArray(record.matches))return;
 sbFixtureSnapshotRecords.set(activePrimaryKey,record);
 if(sbFixtureSnapshotTimer)return;
 const flush=sbFlushFixtureSnapshots;
 sbFixtureSnapshotTimer=setTimeout(()=>{if("requestIdleCallback" in window)requestIdleCallback(flush,{timeout:1000});else flush();},180);
}
function sbFlushFixtureSnapshots(){
 sbFixtureSnapshotTimer=0;for(const [key,record] of sbFixtureSnapshotRecords){try{window.SBFixtureCache?.write(key,record);}catch{}}
 sbFixtureSnapshotRecords.clear();
}
window.addEventListener("pagehide",sbFlushFixtureSnapshots);
function sbRestoreReturnFixtures(key,now){
 try{const snap=window.SBFixtureCache?.read(key,90000)||JSON.parse(sessionStorage.getItem(sbFixtureReturnKey)||"null");
  if(snap?.key===key&&now-snap.at>=0&&now-snap.at<90000&&Array.isArray(snap.matches)){
   const record={matches:snap.matches,baseMatches:snap.matches,at:snap.at,partial:snap.partial,sourceLimited:snap.sourceLimited,restored:true};
   primaryFixtureCache.set(key,record);return record;
  }
 }catch{}return null;
}
function sbChoosePrimarySnapshot(modality,requestedStatus,selectedDay,now=Date.now()){
 const snapshotKey=[modality,requestedStatus,selectedDay].join("|");
 const exact=primaryFixtureCache.get(snapshotKey)||sbRestoreReturnFixtures(snapshotKey,now);
 const allKey=[modality,"all",selectedDay].join("|");
 const all=requestedStatus==="all"?null:primaryFixtureCache.get(allKey)||sbRestoreReturnFixtures(allKey,now);
 const candidate=all&&(!all.partial||!exact)&&(!exact||all.at>exact.at)?{matches:all.matches.filter(g=>statusOf(g)===requestedStatus),at:all.at,partial:!!all.partial,sourceLimited:!!all.sourceLimited,derived:true,restored:!!all.restored||!!all.partial}:exact;
 return candidate&&now-candidate.at<(selectedDay===lisbonDay(new Date())?120000:300000)?candidate:null;
}
function sbPrimaryIsFresh(snapshot,now=Date.now()){const today=date()===lisbonDay(new Date());return !!snapshot&&!snapshot.restored&&now-snapshot.at<(today?(snapshot.partial?5000:status==="live"?7000:15000):(snapshot.partial?30000:240000));}
function sbPrimaryLabel(record){
 if(record.refreshFailed){if(syncState)syncState.textContent="—";if(syncSub)syncSub.textContent="Ligação indisponível";label.textContent="Sem ligação · últimos dados disponíveis";label.title="Os dados do dia ainda não puderam ser atualizados.";return;}
 const partial=!!(record.sourceLimited||record.partial);
 if(syncState)syncState.textContent=partial?"PARCIAL":"OK";
 if(record.sourceLimited){if(syncSub)syncSub.textContent="Cobertura do dia parcial";label.textContent=record.priorityPending?"A consultar ligas principais…":record.priorityAdded?"Jogos recuperados · cobertura parcial":"Cobertura do dia parcial";}
 else if(record.partial){if(syncSub)syncSub.textContent="Dados do dia parciais";label.textContent=record.retainedCount?"Dados parciais · "+record.retainedCount+" jogos mantidos":"Dados do dia parciais · a atualizar";}
 else{if(syncSub)syncSub.textContent="Dados do dia recebidos";label.textContent="Atualizado às "+new Date(record.sourceAt||record.at).toLocaleTimeString("pt-PT",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit"});}
 label.title=record.retainedCount?"Algumas partidas confirmadas ou ainda programadas foram mantidas da última consulta. Os resultados em direto só usam dados recebidos.":partial?"O fornecedor não devolveu a cobertura completa desta data. A atualização continua automaticamente.":"Calendário da data selecionada recebido.";
}
function sbKeepPartialFixtures(current,cached,selectedDay,requestedStatus,now=Date.now()){
 const freshKeys=new Set(current.map(fixtureIdentity)),age=now-Number(cached?.at||0);
 if(!cached||age<0||age>120000||requestedStatus==="live")return {matches:current,retainedCount:0};
 // Never claim a missing live/started fixture is still live or retain any
 // fixture from another date/status. Preserve only scheduled future or final rows.
 const kept=(cached.matches||[]).filter(g=>{
  if(freshKeys.has(fixtureIdentity(g))||fixtureDay(g)!==selectedDay)return false;
  const state=statusOf(g);if(requestedStatus!=="all"&&state!==requestedStatus)return false;
  const observed=Number(g._sbObservedAt)||cached.sourceAt||cached.at;if(now-observed>120000||observed>now)return false;
  return state==="finished"||state==="upcoming"&&Date.parse(matchKickoff(g))>now;
 });
 return {matches:mergeFixtures(kept,current),retainedCount:kept.length};
}
function sbPaintPrimary(record){
 if(activePrimaryKey!==sbPrimarySelectionKey())return;
 const current=record.matches;leagueUiReady=true;
 const selectedDay=date(),today=lisbonDay(new Date());
 const catalogue=lastPaintedCatalogue?.modality===sport&&lastPaintedCatalogue.today===today?lastPaintedCatalogue:null;
 const all=status!=="all"?primaryFixtureCache.get([sport,"all",selectedDay].join("|")):null;
 const dayRows=all&&Date.now()-all.at<120000?all.matches:[];
 const wide=sbRetainFutureCatalogue(catalogue?.matches);
 const available=mergeFixtures(wide,dayRows,current);
 render({matches:current},available);sbSaveReturnFixtures(record);sbPrimaryLabel(record);
}
function sbMergeRecovered(record){
 const base=record.baseMatches||record.matches;
 record.matches=mergeFixtures(record.priorityMatches||[],...[...(record.leagueExtras||new Map()).values()],base);
 record.priorityAdded=Math.max(0,record.matches.length-base.length);
}
function sbRecoverLeagueDay(record=primaryFixtureCache.get(activePrimaryKey),generation=loadGeneration){
 if(!record?.sourceLimited||!datePinned||leagueBrowse||!competitionFilter||hubSelection?.key!==competitionFilter)return;
 const slug=hubSelection.slug,selectedDay=date(),requestedSport=sport,requestedStatus=status;
 if(!/^[a-z0-9][a-z0-9_-]{0,119}$/.test(slug||""))return;
 if(record.leagueExtras?.has(slug)||record.priorityDone&&record.priorityMatches?.some(g=>String(field(g,["competition_slug","league_slug"],""))===slug))return;
 const hour=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",hourCycle:"h23"}).format(new Date(selectedDay+"T00:00:00Z")),from=hour==="01"?addDaysISO(selectedDay,-1):selectedDay;
 fetchMatchRange(requestedSport,requestedStatus,from,selectedDay,"low","competition",slug).then(extra=>{
  if(generation!==loadGeneration||activePrimaryKey!==sbPrimarySelectionKey()||extra.coverage!=="competition")return;
  const matches=extra.matches.filter(g=>String(field(g,["competition_slug","league_slug"],""))===slug&&fixtureDay(g)===selectedDay&&(requestedStatus==="all"||statusOf(g)===requestedStatus));
  if(!record.leagueExtras)record.leagueExtras=new Map();if(extra.partial&&!matches.length)return;
  record.leagueExtras.set(slug,matches);sbMergeRecovered(record);sbPaintPrimary(record);sbPrimaryLabel(record);
 }).catch(()=>{});
}
function sbRefreshPriority(requestedSport,requestedStatus,from,selectedDay,generation,record){
 if(requestedSport!=="football"||!record.sourceLimited||record.priorityDone||record.priorityPending||record.priorityAt&&Date.now()-record.priorityAt<120000||detailSession||document.hidden)return;
 record.priorityPending=true;sbPrimaryLabel(record);
 setTimeout(async()=>{
  if(generation!==loadGeneration||activePrimaryKey!==sbPrimarySelectionKey()||document.hidden||detailSession){record.priorityPending=false;return;}
  try{
   const extra=await fetchMatchRange(requestedSport,requestedStatus,from,selectedDay,"low","priority");
   if(generation!==loadGeneration||activePrimaryKey!==sbPrimarySelectionKey()||extra.coverage!=="priority")return;
   const extraMatches=extra.matches.filter(g=>fixtureDay(g)===selectedDay&&(requestedStatus==="all"||statusOf(g)===requestedStatus));
   // Keep current base scores authoritative when the same fixture is returned twice.
   record.priorityMatches=extraMatches;sbMergeRecovered(record);
   record.priorityDone=!extra.partial;record.priorityAt=Date.now();sbPaintPrimary(record);
  }catch(e){}finally{record.priorityPending=false;if(generation===loadGeneration&&activePrimaryKey===sbPrimarySelectionKey())sbPrimaryLabel(record);}
 },0);
}
function sbRefreshCatalogue(requestedSport,today,generation,record,force=false){
 // Defer the wider calendar until the match list has painted. A later selection
 // invalidates this result, while the shared in-flight request remains reusable.
 setTimeout(async()=>{
  if(generation!==loadGeneration||activePrimaryKey!==sbPrimarySelectionKey()||document.hidden||detailSession)return;
  try{const catalogue=await loadDailyCatalogue(requestedSport,today,force);if(generation!==loadGeneration||activePrimaryKey!==sbPrimarySelectionKey())return;
   if(lastPaintedCatalogue!==catalogue){lastPaintedCatalogue=catalogue;sbPaintPrimary(record);}
   sbCatalogueLabel(catalogue.partial);sbPrimaryLabel(record);
  }catch(e){if(generation===loadGeneration&&activePrimaryKey===sbPrimarySelectionKey()){sbCatalogueLabel(true);sbPrimaryLabel(record);}}
 },1800);
}
async function load(force=false){
 const requestedSport=sport,requestedStatus=status,selectedDay=date(),today=lisbonDay(new Date());
 sbSyncCalendarControls();
 const key=[requestedSport,requestedStatus,selectedDay].join("|"),changed=key!==activePrimaryKey;
 // One active network load per selection; concurrent range requests are shared.
 if(!changed&&primaryLoadingKey===key)return;
 if(changed)primaryLoadingKey="";
 const generation=++loadGeneration;activePrimaryKey=key;lastPrimaryStarted=Date.now();
 title.textContent=sports[sport]+" · "+states[status];label.textContent="A atualizar…";label.title="";if(syncState)syncState.textContent="A LIGAR";if(syncSub)syncSub.textContent="A atualizar dados do dia";
 const cached=sbChoosePrimarySnapshot(requestedSport,requestedStatus,selectedDay);
 const midnightHour=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",hourCycle:"h23"}).format(new Date(selectedDay+"T00:00:00Z"));
 const from=midnightHour==="01"?addDaysISO(selectedDay,-1):selectedDay;
 if(changed){
  if(cached){sbPaintPrimary(cached);label.textContent=cached.restored?"Últimos dados · a atualizar…":"A atualizar jogos…";}
  else{lastMatches=[];window.SBLeagueFavorites?.paintGames(window.SBLeagueFavorites.reconcile(requestedSport,[]),competitionFilter);if(!box.hidden){box.innerHTML='<div class="empty"><div class="empty-icon">◷</div><strong>A carregar jogos…</strong></div>';}}
 }
 if(!force&&sbPrimaryIsFresh(cached)){
  if(!changed)sbPaintPrimary(cached);
  sbPrimaryLabel(cached);sbRecoverLeagueDay(cached,generation);sbRefreshPriority(requestedSport,requestedStatus,from,selectedDay,generation,cached);sbRefreshCatalogue(requestedSport,today,generation,cached,force);return;
 }
 primaryLoadingKey=key;
 try{
  const primary=await fetchMatchRange(requestedSport,requestedStatus,from,selectedDay,detailSession?"low":"high");
  if(generation!==loadGeneration||key!==sbPrimarySelectionKey())return;
  const rawCurrent=primary.matches.filter(g=>fixtureDay(g)===selectedDay);
  sbObserveFixtureMoments(rawCurrent,primary.sourceAt);
  const current=sbPreferNewerLive(rawCurrent,primary.sourceAt);
  const complete=primary.partial||primary.sourceLimited?sbKeepPartialFixtures(current,cached,selectedDay,requestedStatus):{matches:current,retainedCount:0};
  const record={matches:complete.matches,baseMatches:complete.matches,retainedCount:complete.retainedCount,at:Date.now(),sourceAt:primary.sourceAt,partial:primary.partial,sourceLimited:primary.sourceLimited};
  if(record.sourceLimited&&cached?.priorityMatches&&(selectedDay<today||requestedStatus!=="live"&&Date.now()-(cached.priorityAt||0)<120000)){record.priorityMatches=cached.priorityMatches;record.priorityAt=cached.priorityAt;record.priorityDone=!!cached.priorityDone;record.leagueExtras=cached.leagueExtras;sbMergeRecovered(record);}
  primaryFixtureCache.delete(key);primaryFixtureCache.set(key,record);while(primaryFixtureCache.size>12)primaryFixtureCache.delete(primaryFixtureCache.keys().next().value);
  sbPaintPrimary(record);sbPrimaryLabel(record);sbRecoverLeagueDay(record,generation);sbRefreshPriority(requestedSport,requestedStatus,from,selectedDay,generation,record);sbRefreshCatalogue(requestedSport,today,generation,record,force);
 }catch(e){if(generation!==loadGeneration||key!==sbPrimarySelectionKey())return;const previous=primaryFixtureCache.get(key);if(previous)previous.refreshFailed=true;if(syncState)syncState.textContent="—";if(syncSub)syncSub.textContent="Ligação indisponível";
  if(!lastMatches.length&&!cached){box.innerHTML='<div class="empty"><div class="empty-icon">⚠️</div><strong>Não foi possível carregar os jogos desta data</strong><p>'+esc(e.name==="AbortError"?"O servidor demorou a responder":"A fonte de resultados está temporariamente indisponível")+'</p><button type="button" class="sb-fixture-retry" data-sb-fixture-retry>Tentar novamente</button></div>';}
  label.textContent=lastMatches.length||cached?"Sem ligação · últimos dados disponíveis":"Sem ligação";
 }finally{if(generation===loadGeneration)primaryLoadingKey="";}
}
function prettyLabel(k){
const labels={home_logo:"Emblema da equipa da casa",away_logo:"Emblema da equipa visitante",status_text:"Estado",live_minute:"Minuto",home_ht_score:"Intervalo · casa",away_ht_score:"Intervalo · visitante",home_score:"Golos casa",away_score:"Golos visitante",competition:"Competição",country:"País",time:"Hora",events:"Ocorrências",incidents:"Ocorrências",timeline:"Cronologia",statistics:"Estatísticas",stats:"Estatísticas",lineups:"Alinhamentos",formations:"Formações",players:"Jogadores",odds:"Odds",venue:"Estádio",company:"Casa de apostas",minute:"Minuto",player:"Jogador",type:"Tipo",description:"Descrição",home:"Casa",away:"Visitante",draw:"Empate",yellow_cards:"Cartões amarelos",red_cards:"Cartões vermelhos",corners:"Cantos",shots:"Remates",shots_on_target:"Remates à baliza",possession:"Posse de bola",fouls:"Faltas",offsides:"Fora de jogo"};
return labels[String(k).toLowerCase()]||String(k).replace(/[_-]/g," ").replace(/(^|\s)(\p{L})/gu,(_,space,letter)=>space+letter.toUpperCase());
}
const hiddenDetailKeys=new Set(["home_logo","away_logo","competition_logo","country_logo","url","home_slug","away_slug","competition_slug","country_slug","competition_popular","coverage_mlive","id","match_id","fixture_id","event_id"]);
const normKey=k=>String(k??"").toLowerCase().replace(/[\s_-]/g,"");
const pick=(o,keys,def="")=>lineupRead(o,keys,def);
const scalar=(v,def="")=>v!==null&&typeof v==="object"?lineupRead(v,["name","label","value","title","full_name"],def):v===null||v===undefined||v===""?def:v;
const meaningful=v=>v!==null&&v!==undefined&&v!==""&&(typeof v!=="object"||Object.values(v).some(meaningful));
function mcStatName(label){const k=normKey(label).normalize("NFD").replace(/[\u0300-\u036f]/g,"");const names={ballpossession:"Posse de bola",possession:"Posse de bola",shotsontarget:"Remates à baliza",shotsofftarget:"Remates para fora",totalshots:"Total de remates",shots:"Remates",blockedshots:"Remates bloqueados",attacks:"Ataques",dangerousattacks:"Ataques perigosos",corners:"Cantos",yellowcards:"Cartões amarelos",redcards:"Cartões vermelhos",fouls:"Faltas",offsides:"Foras de jogo",saves:"Defesas",goalkeepersaves:"Defesas do guarda-redes",bigchances:"Grandes oportunidades",bigchancescreated:"Grandes oportunidades criadas",bigchancesmissed:"Grandes oportunidades falhadas",expectedgoals:"Golos esperados (xG)",xg:"Golos esperados (xG)",passes:"Passes",totalpasses:"Total de passes",accuratepasses:"Passes certos",passaccuracy:"Precisão de passe",tackles:"Desarmes",interceptions:"Interceções",rebounds:"Ressaltos",assists:"Assistências",turnovers:"Perdas de bola",points:"Pontos",steals:"Roubos de bola",blocks:"Desarmes de lançamento",fieldgoals:"Lançamentos de campo","3pointers":"Lançamentos de 3 pontos",freethrows:"Lances livres"};return names[k]||prettyLabel(label);}
function mcStatGroup(name){const k=normKey(name).normalize("NFD").replace(/[\u0300-\u036f]/g,"");if(/posse|possession|passes|passaccuracy|passprecision/.test(k))return "Posse e construção";if(/remate|shot|ataque|attack|golo|goal|chance|oportunidade|xg|canto|corner/.test(k))return "Ataque";if(/cartao|cartoes|card|falta|foul|fora.de.jogo|forasdejogo|offside/.test(k))return "Disciplina";if(/defesa|save|desarme|tackle|interce|intercept|block/.test(k))return "Defesa";return "Outros indicadores";}
function mcStatGroups(records){let groups=new Map();for(const r of records){const key=mcStatGroup(r.name);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}return ["Posse e construção","Ataque","Defesa","Disciplina","Outros indicadores"].filter(k=>groups.has(k)).map(k=>({name:k,records:groups.get(k)}));}
function statRecords(value){
 const result=[], seen=new Set();
 const walk=(v,name="",depth=0)=>{
 if(!v||typeof v!=="object"||depth>8)return;
 if(Array.isArray(v)){v.forEach(x=>walk(x,name,depth+1));return;}
 const h=pick(v,["home","home_value","value_home","team1","local","homeValue","value1"],null),a=pick(v,["away","away_value","value_away","team2","visitor","awayValue","value2"],null);
 const label=scalar(pick(v,["name","label","stat","type","title","key"],name),name);
 const add=(l,x,y)=>{const hh=scalar(x,"—"),aa=scalar(y,"—");if((hh==="—"&&aa==="—")||typeof hh==="object"||typeof aa==="object")return;const key=normKey(l)+"|"+hh+"|"+aa;if(seen.has(key))return;seen.add(key);const suffix=String(pick(v,["suffix"],""));const display=x=>suffix==="%"&&num(x)!==null&&!String(x).includes("%")?String(x)+"%":x;result.push({name:mcStatName(l||"Indicador"),home:display(hh),away:display(aa)});};
 if(h!==null||a!==null){
 if(h&&a&&typeof h==="object"&&typeof a==="object"&&!Array.isArray(h)&&!Array.isArray(a)&&!meaningful(scalar(h,""))&&!meaningful(scalar(a,""))){
 for(const k of new Set([...Object.keys(h),...Object.keys(a)]))add(k,h[k],a[k]);
 }else add(label,h,a);
 if(result.length&&label)return;
 }
 for(const [k,x] of Object.entries(v))if(x&&typeof x==="object"&&!["home","away","team1","team2"].includes(k.toLowerCase()))walk(x,k,depth+1);
 };walk(value);return result;
}

const num=v=>{if(typeof v==="number")return v;if(typeof v==="string"){const n=Number(v.replace("%","").replace(",","."));return Number.isFinite(n)?n:null;}return null;};
function genericRows(value,depth=0){
if(value===null||value===undefined)return '<span class="detail-muted">—</span>';
if(typeof value!=="object")return '<span>'+esc(value)+'</span>';
if(Array.isArray(value))return value.length?value.map((v,i)=>'<div class="data-record"><b>'+String(i+1).padStart(2,"0")+'</b><div>'+genericRows(v,depth+1)+'</div></div>').join(""):'<div class="detail-empty">Sem dados disponíveis.</div>';
const entries=Object.entries(value).filter(([k,v])=>!hiddenDetailKeys.has(k.toLowerCase())&&v!==null&&v!==undefined);
if(!entries.length)return '<div class="detail-empty">Sem informação adicional.</div>';
return '<div class="detail-data">'+entries.map(([k,v])=>'<div class="detail-row"><span>'+esc(prettyLabel(k))+'</span><span>'+genericRows(v,depth+1)+'</span></div>').join("")+'</div>';
}
function renderDetailData(value,depth=0){return genericRows(value,depth);}
function flattenRecords(v){
if(Array.isArray(v))return v;
if(!v||typeof v!=="object")return [];
for(const key of ["items","data","statistics","stats","values","events","incidents","players","lineup","starting_xi","substitutes","bookmakers","companies","markets"]){if(Array.isArray(v[key]))return v[key];}
return Object.entries(v).filter(([,x])=>x&&typeof x==="object").map(([name,x])=>Array.isArray(x)?{name,items:x}:({name,...x}));
}
function renderStats(v,home,away){
const records=statRecords(v);
const cards=records.map((item,i)=>{
if(!item||typeof item!=="object")return "";
const label=pick(item,["name","label","stat","type","title","key"],"Indicador "+(i+1));
const rawH=pick(item,["home","home_value","value_home","team1","local","homeValue","value1"],"—");
const rawA=pick(item,["away","away_value","value_away","team2","visitor","awayValue","value2"],"—");
const h=num(rawH),a=num(rawA);
if(h===null||a===null)return '<div class="sb-stat-row sb-stat-simple"><span>'+esc(label)+'</span><b>'+esc(rawH)+' <i>—</i> '+esc(rawA)+'</b></div>';
const total=Math.abs(h)+Math.abs(a),hp=total?Math.abs(h)/total*100:0,ap=total?100-hp:0;
return '<article class="sb-stat-row"><div class="sb-stat-values"><b>'+esc(rawH)+'</b><span>'+esc(label)+'</span><b>'+esc(rawA)+'</b></div><div class="sb-stat-bars"><div class="sb-stat-track sb-home-track"><i style="width:'+hp.toFixed(1)+'%"></i></div><div class="sb-stat-track sb-away-track"><i style="width:'+ap.toFixed(1)+'%"></i></div></div></article>';
}).filter(Boolean).join("");
return cards?'<div class="sb-stats"><div class="sb-stats-head"><span>'+esc(home)+'</span><small>COMPARAÇÃO</small><span>'+esc(away)+'</span></div>'+cards+'</div>':'<div class="detail-empty">A fonte ainda não disponibilizou estatísticas comparáveis.</div>';
}
function eventIcon(item){
const t=normKey(pick(item,["type","event_type","incident","name","label"],""));
if(t.includes("goal")||t.includes("score"))return "⚽";
if(t.includes("yellow"))return "🟨";
if(t.includes("red"))return "🟥";
if(t.includes("sub"))return "🔁";
if(t.includes("penalty"))return "⚽";
if(t.includes("var"))return "📺";
if(t.includes("corner"))return "🚩";
return "•";
}
function renderEvents(v){
const records=flattenRecords(v);
if(!records.length)return genericRows(v);
return '<div class="sb-events">'+records.map((item,i)=>{
if(!item||typeof item!=="object")return '<article class="sb-event-row"><time class="sb-event-time">'+(i+1)+'</time><span class="sb-event-icon">•</span><div class="sb-event-main"><b>'+esc(item)+'</b></div></article>';
const minute=pick(item,["minute","time","elapsed","clock","match_time"],"—");
const player=pick(item,["player","player_name","athlete","person"],"");
const type=pick(item,["type","event_type","incident","name","label","title"],"Ocorrência");
const detail=pick(item,["description","detail","assist","reason","outcome","comment"],"");
const team=pick(item,["team","team_name","side"],"");
const title=player||type;
return '<article class="sb-event-row"><time class="sb-event-time">'+esc(minute)+'</time><span class="sb-event-icon">'+eventIcon(item)+'</span><div class="sb-event-main"><div class="sb-event-title"><b>'+esc(title)+'</b><span>'+esc(type)+'</span></div>'+(team?'<small>'+esc(team)+'</small>':'')+(detail?'<p>'+esc(detail)+'</p>':'')+'</div></article>';
}).join("")+'</div>';
}
function lineupRead(o,keys,def=""){
if(!o||typeof o!=="object")return def;
for(const key of keys){
if(o[key]!==undefined&&o[key]!==null&&o[key]!=="")return o[key];
const found=Object.keys(o).find(k=>k.toLowerCase().replace(/[ _-]/g,"")===String(key).toLowerCase().replace(/[ _-]/g,""));
if(found&&o[found]!==undefined&&o[found]!==null&&o[found]!=="")return o[found];
}
return def;
}
function lineupList(value){
if(Array.isArray(value))return value.filter(Boolean);
if(value&&typeof value==="object")return Object.keys(value).sort((a,b)=>Number(a)-Number(b)).map(k=>value[k]).filter(x=>x&&typeof x==="object");
return [];
}
function lineupArray(team,keys){
for(const key of keys){const value=lineupRead(team,[key],null);const list=lineupList(value);if(list.length)return list;}
return [];
}
function lineupPlayer(p,i,ctx,side){
const obj=p&&typeof p==="object"?p:{name:p};
const name=lineupRead(obj,["name","player","player_name","full_name","short_name"],"Jogador "+(i+1));
const number=lineupRead(obj,["number","shirt_number","jersey","shirt"],"");
const rawPosition=String(lineupRead(obj,["position_name","position","role","pos"],"")).toUpperCase();
const position=({G:"GR",D:"DEF",M:"MED",F:"AV"})[rawPosition]||rawPosition;
const captain=lineupRead(obj,["captain","is_captain"],false);
const rating=lineupRead(obj,["rating","score"],"");
return '<div class="lineup-player-card"'+sbEntityPlayerAttrs(obj,name,ctx,side)+'><span class="lineup-shirt">'+(number?esc(number):"—")+'</span><span class="lineup-player-name">'+esc(name)+(captain?'<i>C</i>':'')+'</span><span class="lineup-position">'+esc(position||"—")+'</span>'+(rating!==""&&Number(rating)>0?'<b class="lineup-rating">'+esc(rating)+'</b>':'')+'</div>';
}
function lineupSide(team,teamName,side,formationValue,benchValue,ctx){
const obj=team&&typeof team==="object"&&!Array.isArray(team)?team:{players:team};
const starters=Array.isArray(team)?lineupList(team):lineupArray(obj,["starting_xi","startingXI","starters","starting","lineup","players","formation_players"]);
const bench=lineupList(benchValue).length?lineupList(benchValue):lineupArray(obj,["substitutes","bench","sub_players","reserve_players"]);
const coach=lineupRead(obj,["coach","manager","trainer"],"");
const formation=formationValue||lineupRead(obj,["formation","system","tactic"],"");
const positionOf=p=>String(lineupRead(p,["position_name","position","role","pos","line"],"")).toUpperCase();
const groups=[["F","AVANÇADOS"],["M","MÉDIOS"],["D","DEFESAS"],["G","GUARDA-REDES"]];
let buckets=groups.map(([code])=>starters.filter(p=>{
const pos=positionOf(p);
if(code==="G")return ["G","GK","GR"].includes(pos)||pos.includes("GOALKEEP")||pos.includes("KEEPER")||pos.includes("GUARDA");
if(code==="D")return ["D","DF","DEF","CB","LB","RB"].includes(pos)||pos.includes("DEFEN");
if(code==="M")return ["M","MF","MED","CM","DM","AM","LM","RM"].includes(pos)||pos.includes("MIDFIEL");
return ["F","FW","AV","ST","LW","RW","CF"].includes(pos)||pos.includes("FORWARD")||pos.includes("ATTACK");
}));
const unassigned=starters.filter(p=>!buckets.some(group=>group.includes(p)));
const rows=groups.map(([code,label],i)=>{
const players=buckets[i]||[];
return players.length?'<div class="tactic-row" data-role="'+code+'"><small>'+label+'</small><div>'+players.map((p,j)=>{
const n=lineupRead(p,["number","shirt_number","jersey","shirt"],"—");
const name=lineupRead(p,["name","player","player_name","full_name","short_name"],"Jogador");
const captain=lineupRead(p,["captain","is_captain"],false);
return '<div class="tactic-player"'+sbEntityPlayerAttrs(p,name,ctx,side)+'><span class="tactic-shirt">'+esc(n)+'</span><b>'+esc(name)+'</b>'+(captain?'<i>C</i>':'')+'</div>';
}).join("")+'</div></div>':'';
}).join("")+(unassigned.length?'<div class="lineup-bench"><div class="lineup-subhead"><b>POSIÇÃO NÃO DISPONÍVEL</b></div>'+unassigned.map((p,i)=>lineupPlayer(p,i,ctx,side)).join("")+'</div>':'');
return '<section class="lineup-side '+side+'"><header class="lineup-side-head"><div><small>'+(side==="home"?"EQUIPA DA CASA":"EQUIPA VISITANTE")+'</small><b>'+esc(teamName)+'</b></div><span class="formation-chip">'+esc(formation||"—")+'</span></header><div class="tactic-pitch"><div class="tactic-pitch-markings"><i></i><b></b><em></em></div><div class="tactic-pitch-title"><span>FORMAÇÃO TÁTICA</span><strong>'+esc(formation||"ONZE INICIAL")+'</strong></div><div class="tactic-rows">'+(rows||'<div class="lineup-no-bench">Jogadores ainda não disponibilizados.</div>')+'</div><div class="tactic-goal"><span></span></div></div><div class="lineup-bench"><div class="lineup-subhead"><b>SUPLENTES</b><span>'+bench.length+' jogadores</span></div>'+(bench.length?bench.map((p,i)=>lineupPlayer(p,i,ctx,side)).join(""):'<div class="lineup-no-bench">Sem suplentes disponíveis.</div>')+'</div>'+(coach?'<div class="lineup-coach"><small>TREINADOR</small><b>'+esc(typeof coach==="object"?lineupRead(coach,["name","full_name"],"—"):coach)+'</b></div>':'')+'</section>';
}
function renderLineups(v,home,away,ctx){
if(!v||typeof v!=="object")return genericRows(v);
const homeXi=lineupRead(v,["Home Xi","home_xi","homeXi","home_starting_xi"],null);
const awayXi=lineupRead(v,["Away Xi","away_xi","awayXi","away_starting_xi"],null);
const homeSubs=lineupRead(v,["Home Subs","home_subs","homeSubs"],[]);
const awaySubs=lineupRead(v,["Away Subs","away_subs","awaySubs"],[]);
const homeFormation=lineupRead(v,["Home Formation","home_formation","homeFormation"],"");
const awayFormation=lineupRead(v,["Away Formation","away_formation","awayFormation"],"");
const h=lineupList(homeXi),a=lineupList(awayXi);
if(h.length||a.length){
return '<div class="lineups-premium"><div class="lineups-intro"><div><b>ALINHAMENTOS</b><small>'+((lineupRead(v,["Confirmed","confirmed"],false))?'Equipas confirmadas':'Onze inicial, suplentes e organização das equipas')+'</small></div><span>SUPER BETS</span></div><div class="lineups-grid">'+(h.length?lineupSide(h,home,"home",homeFormation,homeSubs,ctx):'<section class="lineup-side"><div class="detail-empty">Alinhamento da equipa da casa indisponível.</div></section>')+(a.length?lineupSide(a,away,"away",awayFormation,awaySubs,ctx):'<section class="lineup-side"><div class="detail-empty">Alinhamento da equipa visitante indisponível.</div></section>')+'</div></div>';
}
const homeData=lineupRead(v,["home","home_team","home_lineup","local","team1","home_players"],null);
const awayData=lineupRead(v,["away","away_team","away_lineup","visitor","team2","away_players"],null);
if(!homeData&&!awayData)return '<div class="detail-empty">A fonte ainda não disponibilizou os jogadores do onze inicial.</div>';
return '<div class="lineups-premium"><div class="lineups-grid">'+lineupSide(homeData,home,"home",null,null,ctx)+lineupSide(awayData,away,"away",null,null,ctx)+'</div></div>';
}
function renderOdds(v){
const records=flattenRecords(v);
if(!records.length)return '<div class="odds-empty"><span>↗</span><b>Odds não disponíveis</b><small>A fonte ainda não publicou mercados para este encontro.</small></div>';
const skip=new Set(["name","market","label","type","title","company","bookmaker","provider","id","url","slug","updated","updated_at","source","sport","status"]);
const isOddKey=k=>/(odd|odds|price|decimal|value|coefficient|cotacao)/i.test(k);
const isMetaKey=k=>/(name|label|title|selection|outcome|participant|team|home|away|draw|market|bookmaker|company|provider)/i.test(k);
const renderPicks=item=>{
const picks=[];
const walk=(node,path=[],depth=0)=>{
if(depth>5||node===null||node===undefined)return;
if(Array.isArray(node)){node.forEach((x,i)=>walk(x,path.concat(String(i+1)),depth+1));return;}
if(typeof node!=="object")return;
const entries=Object.entries(node);
const oddEntry=entries.find(([k,val])=>isOddKey(k)&&val!==null&&val!==""&&typeof val!=="object");
if(oddEntry){
const label=pick(node,["selection","outcome","name","label","title","participant","team"],path[path.length-1]||"Seleção");
const price=oddEntry[1];
picks.push({label:String(label),price:String(price)});
return;
}
const scalar=entries.filter(([k,val])=>!skip.has(k.toLowerCase())&&val!==null&&val!==""&&typeof val!=="object");
const numeric=scalar.filter(([k,val])=>isOddKey(k)||((typeof val==="number"||/^\d+[.,]?\d*$/.test(String(val)))&&!isMetaKey(k)));
if(numeric.length){
numeric.forEach(([k,val])=>picks.push({label:prettyLabel(k),price:String(val)}));
}
entries.filter(([,val])=>val&&typeof val==="object").forEach(([k,val])=>walk(val,path.concat(prettyLabel(k)),depth+1));
};
walk(item);
return picks;
};
const cards=records.map((item,i)=>{
if(!item||typeof item!=="object")return '<article class="odds-market"><header><b>'+esc(String(item))+'</b></header></article>';
const name=pick(item,["market","name","label","type","title"],"Mercado "+(i+1));
const bookmaker=pick(item,["bookmaker","company","provider","source"],"");
const picks=renderPicks(item);
const unique=picks.filter((p,j)=>p.price&&p.label&&picks.findIndex(x=>x.label===p.label&&x.price===p.price)===j);
const values=Object.entries(item).filter(([k,val])=>!skip.has(k.toLowerCase())&&val!==null&&typeof val!=="object"&&!isOddKey(k));
const nested=Object.entries(item).filter(([k,val])=>val&&typeof val==="object"&&!["items","outcomes","selections","values","odds"].includes(k.toLowerCase()));
const pickHtml=unique.length?'<div class="odds-picks">'+unique.map(p=>'<div class="odds-pick"><small>'+esc(p.label)+'</small><strong>'+esc(p.price)+'</strong></div>').join("")+'</div>':(nested.length?'<div class="odds-nested">'+nested.map(([k,val])=>'<div class="odds-submarket"><small>'+esc(prettyLabel(k))+'</small>'+genericRows(val)+'</div>').join("")+'</div>':(values.length?'<div class="odds-picks">'+values.map(([k,val])=>'<div class="odds-pick"><small>'+esc(prettyLabel(k))+'</small><strong>'+esc(val)+'</strong></div>').join("")+'</div>':'<div class="odds-no-picks">Seleções ainda não disponibilizadas.</div>'));
return '<article class="odds-market"><header><div><b>'+esc(name)+'</b><small>'+(bookmaker?esc(bookmaker):'MERCADO DISPONÍVEL')+'</small></div><span class="odds-market-tag">ODDS</span></header>'+pickHtml+'</article>';
}).join("");
return '<div class="odds-premium"><div class="odds-intro"><span class="odds-intro-icon">↗</span><div><b>Mercados e cotações</b><small>Consulta as odds disponibilizadas para este encontro.</small></div><span class="odds-live-tag">DADOS DA FONTE</span></div><div class="odds-grid">'+cards+'</div><p class="odds-disclaimer">As cotações são informativas e podem mudar. Confirma sempre os valores junto da casa de apostas.</p></div>';
}
function renderDetailSection(group,found,home,away,ctx){
if(!found.length)return '<div class="detail-empty"><span class="empty-symbol">⌁</span><b>Dados ainda não disponíveis</b><p>A fonte ainda não disponibilizou informação para esta secção deste encontro.</p></div>';
return found.map(([k,v])=>{
let content=group.title==="Ocorrências"?renderEvents(v):group.title==="Estatísticas"?renderStats(v,home,away):group.title==="Alinhamentos"?renderLineups(v,home,away,ctx):renderOdds(v);
return '<section class="detail-section"><div class="detail-section-top"><h3>'+esc(group.title.toUpperCase())+'</h3><span>'+esc(prettyLabel(k))+'</span></div>'+content+'</section>';
}).join("");
}

const mcTeamCache=new Map();
const mcText=v=>hubText(v,"");
function mcValue(o,keys,def=""){return mcText(pick(o,keys,def))||def;}
function mcEventKind(e){const t=normKey(mcValue(e,["type","event_type","incident","name","label"]));if(/var|disallow|cancel|annul|missed|savedpenalty|goalcheck|goalreview|videoreview|videoassistant/.test(t))return "other";return e.is_goal===true||e.is_goal===1||t.includes("goal")||t.includes("score")?"goals":e.is_card||t.includes("card")||t.includes("yellow")||t.includes("red")?"cards":e.is_sub||t.includes("substitution")?"subs":"other";}
function mcEventLabel(e){const t=normKey(mcValue(e,["type","event_type","incident","name","label"]));if(/disallow|cancel|annul/.test(t)&&t.includes("goal"))return "Golo anulado";if(mcVarEvent(e))return "VAR · revisão";if(/missedpenalty|penaltymissed/.test(t))return "Penálti falhado";if(t.includes("yellow")&&t.includes("red"))return "Segundo amarelo";if(t.includes("yellow"))return "Cartão amarelo";if(t.includes("red"))return "Cartão vermelho";if(mcEventKind(e)==="goals")return t.includes("own")?"Autogolo":t.includes("penalty")?"Golo de penálti":"Golo";if(mcEventKind(e)==="subs")return "Substituição";if(t.includes("var"))return "VAR";if(t.includes("penalty"))return "Penálti";return mcValue(e,["type","event_type","incident","name","label"],"Ocorrência");}
function mcVarEvent(e){return /var|goalcheck|goalreview|videoreview|videoassistant/.test(normKey(mcValue(e,["type","event_type","incident","name","label"])));}
function mcEventMatches(e,filter){if(filter==="all")return true;if(filter==="var")return mcVarEvent(e);if(filter==="other")return mcEventKind(e)==="other"&&!mcVarEvent(e);return mcEventKind(e)===filter;}
function mcEventMinute(e){const m=mcValue(e,["minute","time","elapsed","clock","match_time"]);return /^\d+(\+\d+)?$/.test(String(m))?m+"'":m||"—";}
function mcMinuteInfo(e){const raw=String(mcValue(e,["minute","time","elapsed","clock","match_time"],"")).trim();const m=raw.match(/^(\d{1,3})(?:\s*\+\s*(\d{1,2}))?\s*['’]?$/);return m?{minute:Number(m[1]),extra:Number(m[2]||0)}:null;}
function mcEvents(v){return flattenRecords(v).filter(x=>x&&typeof x==="object").map((event,index)=>({event,index,minute:mcMinuteInfo(event)})).sort((a,b)=>a.minute&&b.minute?a.minute.minute-b.minute.minute||a.minute.extra-b.minute.extra||a.index-b.index:a.minute?-1:b.minute?1:a.index-b.index).map(x=>x.event);}
function mcPeriod(e,sport){if(sport!=="football")return "";const m=mcMinuteInfo(e);return !m?"Minuto não indicado":m.minute<=45?"Primeira parte":m.minute<=90?"Segunda parte":"Prolongamento / tempo adicional";}
function mcSide(e,home,away){const side=mcValue(e,["side","team_side","team","team_name"]);return /^(home|local|1)$/i.test(side)?"home":/^(away|visitor|2)$/i.test(side)?"away":normKey(side)===normKey(home)?"home":normKey(side)===normKey(away)?"away":"neutral";}
function mcEventSymbol(e){
const kind=mcEventKind(e),t=normKey(mcValue(e,["type","event_type","incident","name","label"]));
if(mcEventLabel(e)==="Golo anulado")return '<span class="mc-event-visual mc-cancel-icon" aria-hidden="true">×</span>';
if(mcVarEvent(e))return '<span class="mc-event-visual mc-var-icon" aria-hidden="true">VAR</span>';
if(kind==="goals")return '<span class="mc-event-visual ball" aria-hidden="true">⚽</span>';
if(kind==="cards")return '<span class="mc-event-visual card '+(t.includes("red")&&t.includes("yellow")?"second-yellow":t.includes("red")?"red":"yellow")+'" aria-hidden="true">▮</span>';
if(kind==="subs")return '<span class="mc-event-visual substitution" aria-hidden="true">⇄</span>';
return '<span class="mc-event-visual other" aria-hidden="true">'+eventIcon(e)+'</span>';
}
function mcEventParts(e,home,away){const side=mcSide(e,home,away),kind=mcEventKind(e),player=mcValue(e,["player","player_name","athlete","person"]),enter=mcValue(e,["player_in","in_player","sub_in"]),exit=mcValue(e,["player_out","out_player","sub_out"]),assist=mcValue(e,["assist","assist_player","description"]),h=pick(e,["home_score"],null),a=pick(e,["away_score"],null),label=mcEventLabel(e);const team=side==="home"?home:side==="away"?away:mcValue(e,["team","team_name"],"");const goalScore=kind==="goals"&&h!==null&&a!==null?'<strong class="mc-event-score">'+esc(h)+' : '+esc(a)+'</strong>':"";const body=kind==="subs"&&(enter||exit)?'<div class="mc-event-subpair">'+(enter?'<span class="mc-event-subline"><b class="mc-in-icon">↑</b><span><small>Entra</small><strong>'+esc(enter)+'</strong></span></span>':'')+(exit?'<span class="mc-event-subline"><b class="mc-out-icon">↓</b><span><small>Sai</small><strong>'+esc(exit)+'</strong></span></span>':'')+'</div>':'<b class="mc-event-person">'+esc(player||label)+'</b>'+(assist?'<small class="mc-event-assist">'+esc(assist)+'</small>':'');return {side,kind,team,label,body,goalScore,player,enter,exit,assist};}
function mcTimeline(v,home,away,filter="all",preview=false,ctx=null,order="oldest"){
const all=mcEvents(v);let items=all.filter(e=>mcEventMatches(e,filter));
if(preview){items=items.slice(-3).reverse();return items.length?'<div class="mc-timeline">'+items.map(e=>{const p=mcEventParts(e,home,away);return '<article class="mc-event '+p.side+' '+p.kind+'"><time>'+esc(mcEventMinute(e))+'</time><span class="mc-event-symbol">'+eventIcon(e)+'</span><div class="mc-event-copy"><small>'+esc(p.team)+' · '+esc(p.label)+'</small>'+p.body+'</div>'+p.goalScore+'</article>';}).join("")+'</div>':'<div class="mc-empty">Sem ocorrências registadas.</div>';}
const filters=[["all","Todas"],["goals","Golos"],["cards","Cartões"],["subs","Substituições"],["var","VAR"],...(all.some(x=>mcEventMatches(x,"other"))||filter==="other"?[["other","Outras"]]:[])];
const counts=Object.fromEntries(filters.map(([key])=>[key,key==="all"?all.length:all.filter(x=>mcEventMatches(x,key)).length]));
const controls='<div class="mc-timeline-toolbar"><div class="mc-event-filter" role="group" aria-label="Filtrar ocorrências">'+filters.map(([key,title])=>'<button type="button" class="'+(filter===key?"active":"")+'" data-mc-event-filter="'+key+'" aria-pressed="'+(filter===key)+'">'+title+' <b>'+counts[key]+'</b></button>').join("")+'</div><button type="button" class="mc-order-toggle" data-mc-event-order title="Alterar ordem cronológica" aria-label="'+(order==="newest"?"Mais recentes primeiro. Alterar para ordem cronológica.":"Do início ao fim. Alterar para mais recentes primeiro.")+'">'+(order==="newest"?"↓ Mais recentes primeiro":"↑ Do início ao fim")+'</button></div>';
const intro='<div class="mc-context-title mc-context-intro"><div><h2>Cronologia do encontro</h2><p>Ocorrências publicadas pela fonte.</p></div><span class="mc-ranking-total">'+items.length+' '+(items.length===1?"ocorrência":"ocorrências")+'</span></div>';
if(order==="newest"){const timed=items.filter(mcMinuteInfo).reverse(),undated=items.filter(e=>!mcMinuteInfo(e));items=[...timed,...undated];}
if(!items.length)return intro+controls+'<div class="mc-empty">'+(all.length?"Sem ocorrências neste filtro.":"A fonte ainda não publicou ocorrências para esta partida.")+'</div>';
const identity=(name,logo,side)=>'<span class="mc-timeline-team '+side+'">'+(hubImage(logo)||'<span class="mc-timeline-initial">'+esc(name.slice(0,2).toUpperCase())+'</span>')+'<span class="mc-timeline-team-copy"><small>'+(side==="home"?"Casa":"Fora")+'</small><b>'+esc(name)+'</b></span></span>';
let lastPeriod=null;
return intro+controls+'<section class="mc-panel mc-timeline-panel"><div class="mc-timeline-teams">'+identity(home,ctx?.homeLogo,"home")+'<span>MINUTO</span>'+identity(away,ctx?.awayLogo,"away")+'</div><div class="mc-dual-timeline">'+items.map(e=>{
const p=mcEventParts(e,home,away),period=mcPeriod(e,ctx?.sport),divider=period&&period!==lastPeriod?'<div class="sb-mc-period"><span>'+esc(period)+'</span></div>':"";lastPeriod=period;
const visual=p.label==="Golo anulado"?"cancelled":mcVarEvent(e)?"review":p.kind==="other"?"other":p.kind;
return divider+'<div class="mc-dual-event '+p.side+' '+p.kind+'" data-event-visual="'+visual+'"><div class="mc-dual-minute"><time>'+esc(mcEventMinute(e))+'</time></div><article class="mc-dual-card">'+mcEventSymbol(e)+'<div class="mc-dual-copy"><span class="mc-dual-label">'+esc(p.label)+'<small>'+esc(p.team||(p.side==="neutral"?"Equipa não identificada":""))+'</small></span>'+p.body+'</div>'+p.goalScore+'</article></div>';
}).join("")+'</div></section>';
}
function mcStatsTeam(name,logo){return '<span class="mc-stats-team">'+(hubImage(logo)||'<span class="mc-timeline-initial">'+esc(name.slice(0,2).toUpperCase())+'</span>')+'<b>'+esc(name)+'</b></span>';}
function mcNumericStat(v){if(typeof v==="number")return Number.isFinite(v)&&v>=0?v:null;if(typeof v!=="string"||!/^\s*\d+(?:[.,]\d+)?%?\s*$/.test(v))return null;const n=Number(v.trim().replace("%","").replace(",","."));return Number.isFinite(n)&&n>=0?n:null;}
function mcComparisonRows(records,home,away,ctx,grouped=false){
const row=item=>{const rawH=item.home??"—",rawA=item.away??"—",h=mcNumericStat(rawH),a=mcNumericStat(rawA),valid=h!==null&&a!==null,total=valid?h+a:0,hp=valid&&total?h/total*100:0,ap=valid&&total?a/total*100:0;return '<article class="mc-compare-row"><div class="mc-compare-values"><strong class="'+(valid&&h>a?"is-leading":"")+'">'+esc(rawH)+'</strong><span>'+esc(item.name)+'</span><strong class="'+(valid&&a>h?"is-leading":"")+'">'+esc(rawA)+'</strong></div>'+(valid&&total>0?'<div class="sb-mc-stat-track" aria-hidden="true"><i class="home" style="width:'+hp.toFixed(1)+'%"></i><i class="away" style="width:'+ap.toFixed(1)+'%"></i></div>':'')+'</article>';};
const head='<div class="mc-comparison-head">'+mcStatsTeam(home,ctx?.homeLogo)+'<span>COMPARAÇÃO</span>'+mcStatsTeam(away,ctx?.awayLogo)+'</div>';
return '<div class="mc-comparison">'+head+(grouped?mcStatGroups(records).map(group=>'<section class="sb-mc-stat-group"><h4>'+esc(group.name)+'</h4>'+group.records.map(row).join("")+'</section>').join(""):records.map(row).join(""))+'</div>';
}
function mcEventStats(v,home,away,ctx){const items=mcEvents(v);if(!items.length)return "";const labels=[["goals",ctx?.sport==="basketball"?"Ocorrências de pontuação":"Golos"],["cards","Cartões"],["yellow","Cartões amarelos"],["red","Cartões vermelhos"],["subs","Substituições"]];const typ=e=>normKey(mcValue(e,["type","event_type","incident","name","label"]));const matches=(e,key)=>key==="yellow"?typ(e).includes("yellow"):key==="red"?typ(e).includes("red"):mcEventKind(e)===key;const rows=labels.filter(([k])=>ctx?.sport!=="basketball"||!["cards","yellow","red"].includes(k)).map(([key,name])=>({name,home:items.filter(e=>matches(e,key)&&mcSide(e,home,away)==="home").length,away:items.filter(e=>matches(e,key)&&mcSide(e,home,away)==="away").length}));return '<section class="mc-panel mc-stat-panel"><header><div><h3>Ocorrências registadas</h3><p>Contagem calculada a partir da cronologia publicada, não das estatísticas oficiais.</p></div><span class="mc-count-pill">'+items.length+' ocorrências</span></header>'+mcComparisonRows(rows,home,away,ctx)+'</section>';}
function mcStatsHtml(v,events,home,away,ctx){const records=statRecords(v);const intro='<div class="mc-context-title mc-context-intro"><div><h2>Estatísticas do encontro</h2><p>Indicadores e comparação entre as duas equipas.</p></div><span class="mc-ranking-total">'+records.length+' '+(records.length===1?"indicador":"indicadores")+'</span></div>';const main=records.length?'<section class="mc-panel mc-stat-panel"><header><div><h3>Estatísticas da partida</h3><p>Valores publicados pela fonte.</p></div><span class="mc-count-pill">Dados disponíveis</span></header>'+mcComparisonRows(records,home,away,ctx,true)+'</section>':'<div class="mc-stats-unavailable"><span aria-hidden="true">▥</span><div><b>Estatísticas detalhadas ainda não disponíveis</b><p>A fonte ainda não publicou os indicadores desta modalidade para este encontro.</p></div></div>';return intro+main+mcEventStats(events,home,away,ctx);}
function sbMcEventMap(events,ctx){
 if(ctx.sport!=="football")return "";
 const rows=mcEvents(events).map(e=>{const minute=mcMinuteInfo(e),side=mcSide(e,ctx.home,ctx.away),kind=mcEventKind(e),raw=normKey(mcValue(e,["type","event_type","incident","name","label"]));return {minute,side,kind:kind==="other"&&/bigchance|greatopportunity|clearcutchance|grand[e]?oportunidade/.test(raw)?"chance":kind,event:e};});
 const kinds=["goals","cards","subs","chance"],known=rows.filter(x=>x.minute&&x.minute.minute>=0&&x.minute.minute<=130&&["home","away"].includes(x.side)&&kinds.includes(x.kind));
 if(!known.length)return "";
 const ext=known.some(x=>x.minute.minute>90),ranges=[{from:0,to:15,label:"0–15′"},{from:16,to:30,label:"16–30′"},{from:31,to:45,label:"31–45′"},{from:46,to:60,label:"46–60′"},{from:61,to:75,label:"61–75′"},{from:76,to:90,label:"76–90′"},...(ext?[{from:91,to:130,label:"91′+"}]:[])];
 const labels={goals:"Golos",cards:"Cartões",subs:"Substituições",chance:"Grandes oportunidades"},symbols={goals:"G",cards:"C",subs:"S",chance:"!"},kindClass={goals:"goal",cards:"card",subs:"sub",chance:"chance"};
 const row=(side,name,logo)=>'<div class="mc-event-map-team">'+(hubImage(logo)||'<span class="mc-map-initial">'+esc(String(name).slice(0,2).toUpperCase())+'</span>')+'<b>'+esc(name)+'</b></div><div class="mc-event-map-cells">'+ranges.map(range=>{const entries=known.filter(x=>x.side===side&&x.minute.minute>=range.from&&x.minute.minute<=range.to);const counts=kinds.map(k=>[k,entries.filter(x=>x.kind===k).length]).filter(([,n])=>n);return '<div class="mc-event-map-cell" title="'+esc(range.label+" · "+name+": "+(counts.length?counts.map(([k,n])=>n+" "+labels[k].toLowerCase()).join(", "):"Sem ocorrências registadas"))+'">'+(counts.length?counts.map(([k,n])=>'<span class="mc-map-marker '+kindClass[k]+'" aria-label="'+esc(n+" "+labels[k])+'">'+symbols[k]+(n>1?'<b>'+n+'</b>':"")+'</span>').join(""):'<span class="mc-map-empty" aria-hidden="true">·</span>')+'</div>';}).join("")+'</div>';
 const legend=kinds.filter(k=>known.some(e=>e.kind===k)).map(k=>'<span><i class="mc-map-marker '+kindClass[k]+'">'+symbols[k]+'</i>'+labels[k]+'</span>').join("");
 return '<section class="mc-event-map" style="--mc-periods:'+ranges.length+'"><div class="mc-map-head"><div><h3>Mapa de ocorrências</h3><p>Eventos registados por período da partida.</p></div><button type="button" data-jump-tab="tab0">Cronologia <span aria-hidden="true">›</span></button></div><div class="mc-event-map-grid">'+row("home",ctx.home,ctx.homeLogo)+'<div class="mc-map-axis-label">Minuto</div><div class="mc-map-axis">'+ranges.map(r=>'<span>'+r.label+'</span>').join("")+'</div>'+row("away",ctx.away,ctx.awayLogo)+'</div><div class="mc-map-legend">'+legend+'</div><p class="mc-map-note">Somente eventos com minuto e equipa identificados. Não representa pressão ofensiva.</p></section>';
}
function mcOverview(root,ctx,events,stats,meta){
const {home,away,homeLogo,awayLogo,sport}=ctx;
const all=mcEvents(events).map((e,i)=>({e,i,parts:mcEventParts(e,home,away),minute:mcEventMinute(e)}));
const minuteValue=t=>{const m=String(t).match(/^(\d+)(?:\+(\d+))?['’]?$/);return m?Number(m[1])+Number(m[2]||0)/100:null;};
if(all.length&&all.every(x=>minuteValue(x.minute)!==null))all.sort((a,b)=>minuteValue(a.minute)-minuteValue(b.minute)||a.i-b.i);
const team=(name,logo)=>'<span class="mc-overview-team">'+(hubImage(logo)||'<span class="mc-overview-initial">'+esc(name.slice(0,2).toUpperCase())+'</span>')+'<b>'+esc(name)+'</b></span>';
const section=(title,action,tab,body,extra="")=>'<section class="mc-overview-panel '+extra+'"><div class="mc-overview-head"><h3>'+esc(title)+'</h3>'+(tab?'<button type="button" data-jump-tab="'+tab+'">'+esc(action)+' <span aria-hidden="true">↗</span></button>':'')+'</div>'+body+'</section>';
const empty=message=>'<div class="mc-overview-empty">'+esc(message)+'</div>';
const goals=all.filter(x=>x.parts.kind==="goals");
const goalRows=side=>goals.filter(x=>x.parts.side===side).map(({e,parts,minute})=>'<div class="mc-overview-goal"><time>'+esc(minute)+'</time><span aria-hidden="true">⚽</span><div><b>'+esc(parts.player||parts.label)+'</b>'+(parts.label!=="Golo"?'<small>'+esc(parts.label)+'</small>':'')+'</div>'+parts.goalScore+'</div>').join("");
const neutral=goalRows("neutral");
const goalPanel=sport==="football"&&goals.length?section("Marcadores","Cronologia","tab0",'<div class="mc-overview-scorers"><div><div class="mc-overview-teamhead">'+team(home,homeLogo)+'</div>'+(goalRows("home")||empty("Sem golos atribuídos"))+'</div><div><div class="mc-overview-teamhead">'+team(away,awayLogo)+'</div>'+(goalRows("away")||empty("Sem golos atribuídos"))+'</div></div>'+(neutral?'<div class="mc-overview-neutral"><small>Equipa não identificada</small>'+neutral+'</div>':''),"mc-overview-goals"):"";
const recent=all.slice(-4).reverse().map(({e,parts,minute})=>'<article class="mc-overview-event '+parts.kind+'"><time>'+esc(minute)+'</time>'+mcEventSymbol(e)+'<div class="mc-overview-eventcopy"><small>'+esc([parts.team,parts.label].filter(Boolean).join(" · "))+'</small>'+parts.body+'</div>'+parts.goalScore+'</article>').join("");
const eventsPanel=section("Últimas ocorrências","Ver todas","tab0",recent?'<div class="mc-overview-events">'+recent+'</div>':empty("Ainda não foram disponibilizadas ocorrências."));
const official=statRecords(stats),priority=[/posse|possession/,/rematesa?baliza|shotsontarget|ontarget/,/remates|shots/,/cantos|corners/,/faltas|fouls/,/passes|pass/,/rebounds|ressaltos/,/assist/];
const rank=r=>{const n=normKey(r.name).normalize("NFD").replace(/[\u0300-\u036f]/g,"");const p=priority.findIndex(x=>x.test(n));return p<0?99:p;};
const selected=official.filter(r=>r.home!=="—"&&r.away!=="—").sort((a,b)=>rank(a)-rank(b)).slice(0,4);
const sideKnown=all.filter(x=>x.parts.side==="home"||x.parts.side==="away");
const derived=(sport==="football"?[["goals","Golos"],["cards","Cartões"],["subs","Substituições"]]:[["goals","Ocorrências de pontuação"],["subs","Substituições"]]).filter(([k])=>sideKnown.some(x=>x.parts.kind===k)).map(([k,name])=>({name,home:sideKnown.filter(x=>x.parts.kind===k&&x.parts.side==="home").length,away:sideKnown.filter(x=>x.parts.kind===k&&x.parts.side==="away").length}));
const visibleStats=selected.length?selected:derived;
const statsPanel=section("Indicadores em destaque","Estatísticas","tab1",visibleStats.length?'<p class="mc-overview-source">'+(selected.length?"Dados publicados pela fonte.":"Contagem das ocorrências registadas; não são estatísticas oficiais.")+'</p>'+mcComparisonRows(visibleStats,home,away,ctx):empty("A fonte ainda não disponibilizou indicadores comparáveis."),"mc-overview-performance");
const details=[["Data e hora",meta.date],["Intervalo",meta.halftime],[sport==="basketball"?"Pavilhão":"Estádio",meta.venue],["Árbitro",meta.referee],["Jornada / fase",meta.round],["Época",mcValue(root,["season"])],["Assistência",mcValue(root,["attendance"])],["Meteorologia",mcValue(root,["weather"])]].filter(([,v])=>v!==null&&v!==undefined&&v!==""&&v!=="—");
const info=section("Informação da partida","","",details.length?'<div class="mc-overview-details">'+details.map(([label,value])=>'<div><small>'+esc(label)+'</small><b>'+esc(value)+'</b></div>').join("")+'</div>':empty("Informação adicional ainda indisponível."),"mc-overview-details-panel");
const upcoming=statusOf(root)==="upcoming",hasEvents=all.length>0&&sport==="football",hasStats=visibleStats.length>0;
const highlights=(hasEvents?eventsPanel:"")+(hasStats?statsPanel:"");
const fallback=!highlights?'<div class="mc-overview-empty mc-coverage-note">'+(upcoming?'As ocorrências e estatísticas serão apresentadas quando a fonte as publicar.':'Ainda não há ocorrências ou estatísticas disponíveis para este encontro.')+'</div>':"";
return '<div class="mc-overview-v7">'+(upcoming?info:"")+goalPanel+(highlights?'<div class="mc-overview-grid mc-focus-grid '+(hasEvents&&hasStats?'':'single')+'">'+highlights+'</div>':fallback)+sbMcEventMap(events,ctx)+(upcoming?"":info)+'<section class="mc-related-quick"><div><h3>Mais sobre este encontro</h3><p>Prognósticos públicos e notícias dos clubes.</p></div><button type="button" data-jump-tab="related">Explorar <span aria-hidden="true">›</span></button></section></div>';
}
function mcRole(p){const v=String(pick(p,["position_name","position","role","pos"],"")).toUpperCase();if(/^(G|GK|GR)$|GOALKEEP|GUARDA/.test(v))return "G";if(/^(D|DF|DEF|CB|LB|RB|LWB|RWB)$|DEFEN/.test(v))return "D";if(/^(M|MF|MED|CM|DM|AM|LM|RM)$|MIDFIEL/.test(v))return "M";if(/^(F|FW|AV|ST|LW|RW|CF)$|FORWARD|ATTACK/.test(v))return "F";return "";}
function mcLineupFace(p,name,extra=""){
const photo=mcValue(p,["logo","photo","image","photo_url","image_url"]),initials=name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase()||"—";
return '<span class="mc-lineup-face '+extra+'" aria-hidden="true"><em>'+esc(initials)+'</em>'+(photo?'<img loading="lazy" decoding="async" src="'+esc(photo)+'" alt="" onerror="this.remove()">':'')+'</span>';
}
function mcLineupCaption(p){return mcValue(p,["name","player","player_name","full_name","short_name"],"Jogador");}
function mcLineupCaptain(p){const v=pick(p,["captain","is_captain"],false);return v===true||v===1||String(v).toLowerCase()==="true"||v==="1";}
function sbEntityTeamAttrs(name,slug,logo,sport){
 if(!/^[a-z0-9][a-z0-9_-]{0,159}$/i.test(String(slug||"")))return "";
 return ' data-sb-team="'+esc(slug)+'" data-sb-name="'+esc(name)+'" data-sb-logo="'+esc(logo||"")+'" data-sb-sport="'+esc(sport||"football")+'" title="Ver ficha de '+esc(name)+'"';
}
function sbEntityPlayerAttrs(p,name,ctx,side){
 const slug=p?.player_slug||p?.slug||p?.player?.slug||"",teamSlug=ctx?.[side+"Slug"]||"",teamName=ctx?.[side]||"",teamLogo=ctx?.[side+"Logo"]||"";
 if(!slug&&!teamSlug)return "";
 return ' data-sb-player="'+esc(slug)+'" data-sb-name="'+esc(name)+'" data-sb-team-slug="'+esc(teamSlug)+'" data-sb-team-name="'+esc(teamName)+'" data-sb-team-logo="'+esc(teamLogo)+'" data-sb-sport="'+esc(ctx?.sport||"football")+'" role="button" tabindex="0" title="Ver ficha de '+esc(name)+'"';
}
function mcLineupRosterPlayer(p,i,ctx,side){
const obj=p&&typeof p==="object"?p:{name:p},name=mcLineupCaption(obj),n=mcValue(obj,["number","shirt_number","jersey","shirt"],"—"),role=mcRole(obj),pos=({G:"GR",D:"DEF",M:"MED",F:"AV"})[role]||mcValue(obj,["position_name","position","role","pos"],"—"),r=sbMcRating(obj),cap=mcLineupCaptain(obj);
return '<div class="lineup-player-card mc-roster-player"'+sbEntityPlayerAttrs(obj,name,ctx,side)+'><span class="lineup-shirt">'+esc(n)+'</span>'+mcLineupFace(obj,name)+'<span class="lineup-player-name">'+esc(name)+(cap?'<i class="mc-captain" title="Capitão">C</i>':'')+'</span><span class="lineup-position">'+esc(pos)+'</span>'+(r!==null?'<b class="lineup-rating" title="Avaliação">'+r.toFixed(1)+'</b>':'')+'</div>';
}
function sbMcRating(p){const v=pick(p,["rating","match_rating","player_rating"],null);if(v===null||v===""||typeof v==="boolean")return null;const n=Number(String(v).replace(",","."));return Number.isFinite(n)&&n>0&&n<=10?n:null;}
function sbMcPlayerHighlights(v,events,ctx){
const players=[];for(const side of ["home","away"]){for(const p of [...lineupList(pick(v,[side+"_xi",side==="home"?"Home Xi":"Away Xi",side+"_starting_xi"],[])),...lineupList(pick(v,[side+"_subs",side+" Subs"],[]))]){if(!p||typeof p!=="object")continue;players.push({p,side,name:mcLineupCaption(p),rating:sbMcRating(p)});}}
const rated=players.filter(x=>x.rating!==null).sort((a,b)=>b.rating-a.rating);
const scored=new Map();const add=(n,side,kind)=>{if(!n||side==="neutral")return;const key=side+"|"+normKey(n),r=scored.get(key)||{name:n,side,goals:0,assists:0};r[kind]++;scored.set(key,r);};
for(const e of mcEvents(events)){if(mcEventKind(e)!=="goals")continue;const side=mcSide(e,ctx.home,ctx.away),type=normKey(mcValue(e,["type","event_type","incident","name","label"]));if(type.includes("own"))continue;add(mcValue(e,["player","player_name","athlete","person"]),side,"goals");add(mcValue(e,["assist","assist_player"]),side,"assists");}
const actual=[...scored.values()].sort((a,b)=>b.goals-a.goals||b.assists-a.assists||a.name.localeCompare(b.name));
const find=x=>players.find(p=>p.side===x.side&&normKey(p.name)===normKey(x.name));
const row=(x,index,metric)=>{const team=x.side==="home"?ctx.home:ctx.away,player=x.p||find(x)?.p||{name:x.name};return '<div class="sb-mc-player-row"'+sbEntityPlayerAttrs(player,x.name,ctx,x.side)+'><span class="sb-mc-player-rank">'+(index+1)+'</span><span class="sb-mc-player-face">'+mcLineupFace(player,x.name)+'</span><span class="sb-mc-player-copy"><b>'+esc(x.name)+'</b><small>'+esc(team)+'</small></span>'+metric+'</div>';};
const ratingRows=rated.map((x,i)=>row(x,i,'<strong class="sb-mc-player-rating">'+x.rating.toFixed(1)+'</strong>')).join("");
const eventRows=actual.map((x,i)=>row(x,i,'<span class="sb-mc-player-impact">'+(x.goals?'<b>⚽ '+x.goals+' '+(x.goals===1?'golo':'golos')+'</b>':'')+(x.assists?'<b>'+x.assists+' '+(x.assists===1?'assistência':'assistências')+'</b>':'')+'</span>')).join("");
return '<div class="mc-context-title mc-context-intro"><div><h2>Jogadores da partida</h2><p>Avaliações e contributos registados pela fonte.</p></div></div><section class="mc-panel sb-mc-player-panel"><header><h3>Melhores avaliações</h3>'+(rated.length?'<span class="mc-count-pill">'+rated.length+' avaliados</span>':'')+'</header>'+(ratingRows||'<div class="mc-empty">A fonte ainda não publicou avaliações dos jogadores nesta partida.</div>')+'</section><section class="mc-panel sb-mc-player-panel"><header><h3>Golos e assistências</h3></header>'+(eventRows||'<div class="mc-empty">Sem golos ou assistências atribuídos nas ocorrências disponíveis.</div>')+'</section>';
}
function mcLineupPitch(v,home,away,homeLogo,awayLogo,ctx){
if(!v||typeof v!=="object")return "";
const h=lineupList(pick(v,["home_xi","Home Xi","home_starting_xi"],[])),a=lineupList(pick(v,["away_xi","Away Xi","away_starting_xi"],[]));
if(!h.length||!a.length||[...h,...a].some(x=>!mcRole(x)))return "";
const cell=(p,side)=>{const name=mcLineupCaption(p),parts=name.trim().split(/\s+/),short=parts.length>1?parts[0].slice(0,1)+". "+parts[parts.length-1]:name,n=mcValue(p,["number","shirt_number","jersey"],"—"),cap=mcLineupCaptain(p),rating=sbMcRating(p);return '<div class="mc-pitch-player '+side+'"'+sbEntityPlayerAttrs(p,name,ctx,side)+'><div class="mc-player-disc">'+mcLineupFace(p,name)+'<span class="mc-pitch-number">'+esc(n)+'</span>'+(cap?'<i class="mc-pitch-captain" aria-label="Capitão">C</i>':'')+(rating!==null?'<span class="sb-mc-pitch-rating" title="Avaliação da partida">'+rating.toFixed(1)+'</span>':'')+'</div><b>'+esc(short)+'</b></div>';};
const half=(players,roles,side)=>'<div class="mc-pitch-half '+side+'">'+roles.map(role=>'<div class="mc-pitch-row">'+players.filter(p=>mcRole(p)===role).map(p=>cell(p,side)).join("")+'</div>').join("")+'</div>';
const label=(name,logo,side)=>'<div class="mc-formation-label '+side+'"><b>'+(logo?'<img src="'+esc(logo)+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">':'')+'<span><small>'+(side==="home"?"CASA":"FORA")+'</small>'+esc(name)+'</span></b><strong>'+esc(mcValue(v,[side+"_formation"],"—"))+'</strong></div>';
const confirmed=pick(v,["confirmed"],false),isConfirmed=confirmed===true||confirmed===1||String(confirmed).toLowerCase()==="true";
return '<section class="mc-panel mc-lineup-panel"><header><h3>Onze inicial</h3><span>'+(isConfirmed?"Confirmado":"Não confirmado")+'</span></header><div class="mc-formation-bar">'+label(home,homeLogo,"home")+label(away,awayLogo,"away")+'</div><div class="mc-pitch mc-pitch-premium"><div class="mc-field-lines"><i></i><b></b><em></em><s></s></div>'+half(h,["G","D","M","F"],"home")+half(a,["F","M","D","G"],"away")+'</div><p class="mc-note mc-pitch-note">Disposição indicativa por função, não por coordenadas táticas exatas.</p></section>';
}
function sbBasketballPeriods(root,ctx){
 const rows=sbBasketPeriodRows(root);
 if(!rows.length)return '<div class="mc-overview-empty mc-coverage-note">A pontuação por período ainda não foi disponibilizada.</div>';
 const val=v=>esc(sbBasketNum(v)===null?"—":v);
 return '<section class="mc-overview-panel sb-basket-periods"><div class="mc-overview-head"><h3>Parciais por período</h3></div><div class="sb-basket-scroll"><table class="sb-basket-table"><thead><tr><th scope="col">Equipa</th>'+rows.map(p=>'<th scope="col">'+esc(p.label)+'</th>').join("")+'<th scope="col">Total</th></tr></thead><tbody>'+["home","away"].map(side=>'<tr><th scope="row">'+mcStatsTeam(ctx[side],ctx[side+"Logo"])+'</th>'+rows.map(p=>'<td>'+val(p[side])+'</td>').join("")+'<td><strong>'+val(field(root,[side+"_score","score_"+side,side+"_points"],""))+'</strong></td></tr>').join("")+'</tbody></table></div></section>';
}
function sbBasketNum(v){if(typeof v==="number")return Number.isFinite(v)&&v>=0?v:null;if(typeof v!=="string"||!/^\s*\d+(?:[.,]\d+)?\s*$/.test(v))return null;const n=Number(v.trim().replace(",","."));return Number.isFinite(n)&&n>=0?n:null;}
function sbBasketPeriodRows(root){
 const label=p=>String(p.label).replace(/^([1-4])(?:st|nd|rd|th) quarter$/i,"Q$1").replace(/^overtime(?:\s*(\d+))?$/i,(_,n)=>"OT"+(n||"")).replace(/^([12])(?:st|nd) half$/i,"H$1").toUpperCase();
 return Array.isArray(root?.periods)?root.periods.filter(p=>p&&p.label&&[p.home,p.away].some(v=>sbBasketNum(v)!==null)).map(p=>({...p,label:label(p)})):[];
}
function sbBasketPeriodName(p){return /^Q[1-4]$/.test(p)?p[1]+".º quarto":/^H[12]$/.test(p)?p[1]+".ª parte":/^OT\d*$/.test(p)?"Prolongamento"+(p.slice(2)?" "+p.slice(2):""):p;}
function sbBasketHeading(title,description=""){return '<div class="mc-context-title mc-context-intro sb-basket-heading"><div><h2>'+esc(title)+'</h2>'+(description?'<p>'+esc(description)+'</p>':'')+'</div></div>';}
function sbBasketPanel(title,body,tab="",action=""){return '<section class="mc-overview-panel sb-basket-panel"><div class="mc-overview-head"><h3>'+esc(title)+'</h3>'+(tab?'<button type="button" data-jump-tab="'+tab+'">'+esc(action)+' <span aria-hidden="true">›</span></button>':'')+'</div>'+body+'</section>';}
function sbBasketTeamLegend(ctx){return '<div class="sb-basket-legend"><span>'+mcStatsTeam(ctx.home,ctx.homeLogo)+'<i class="home" aria-hidden="true"></i></span><span><i class="away" aria-hidden="true"></i>'+mcStatsTeam(ctx.away,ctx.awayLogo)+'</span></div>';}
function sbBasketballPeriodDetail(root,ctx,compact=false){
 const rows=sbBasketPeriodRows(root);
 if(!rows.length)return "";
 const max=Math.max(1,...rows.flatMap(p=>[sbBasketNum(p.home)||0,sbBasketNum(p.away)||0]));
 const val=v=>sbBasketNum(v)===null?"—":String(v);
 const current=mcStatus(root,"basketball"),live=statusOf(root)==="live";
 const chart='<div class="sb-basket-period-chart">'+rows.map(p=>{const h=sbBasketNum(p.home),a=sbBasketNum(p.away),known=h!==null&&a!==null,d=known?h-a:null,active=live&&(p.label===current||p.label==="H1"&&current==="1.ª parte"||p.label==="H2"&&current==="2.ª parte"||p.label.startsWith("OT")&&current==="Prolongamento"&&p===rows.at(-1));return '<article class="sb-basket-quarter'+(active?' current':'')+'"><div class="sb-basket-quarter-head"><b>'+esc(sbBasketPeriodName(p.label))+'</b>'+(active?'<span>Em curso</span>':'')+'</div><div class="sb-basket-quarter-score"><strong>'+esc(val(p.home))+'</strong><span>–</span><strong>'+esc(val(p.away))+'</strong></div><div class="sb-basket-quarter-bars" aria-hidden="true"><div><i class="home" style="width:'+((h||0)/max*100).toFixed(1)+'%"></i></div><div><i class="away" style="width:'+((a||0)/max*100).toFixed(1)+'%"></i></div></div><small>'+esc(!known?"Parcial incompleto":d===0?"Igualdade":(d>0?ctx.home:ctx.away)+" +"+Math.abs(d))+'</small></article>';}).join("")+'</div>';
 let h=0,a=0,progress=[];let prefix=true;for(const p of rows){const x=sbBasketNum(p.home),y=sbBasketNum(p.away);if(x===null||y===null)prefix=false;if(!prefix)break;h+=x;a+=y;progress.push({label:p.label,h,a});}
 const finalH=sbBasketNum(field(root,["home_score","score_home","home_points"],"")),finalA=sbBasketNum(field(root,["away_score","score_away","away_points"],""));
 // Cumulative totals require complete, consecutive periods and reconciliation with the published score.
 const consecutive=(labels)=>labels.every((p,i)=>i===0?/^[QH]1$/.test(p):/^OT\d*$/.test(p)?(labels[i-1]==="Q4"||labels[i-1]==="H2"||/^OT\d*$/.test(labels[i-1])):p[0]===labels[0][0]&&Number(p.slice(1))===Number(labels[i-1].slice(1))+1);
 const reconciled=progress.length===rows.length&&consecutive(progress.map(p=>p.label))&&h===finalH&&a===finalA;
 const cumulative=reconciled?'<div class="sb-basket-progress">'+progress.map(p=>{const diff=p.h-p.a;return '<div><b>'+esc(p.label)+'</b><strong>'+p.h+' : '+p.a+'</strong><small>'+esc(diff===0?"Igualdade":(diff>0?ctx.home:ctx.away)+" +"+Math.abs(diff))+'</small></div>';}).join("")+'</div>':'';
 return sbBasketPanel("Pontos por período",sbBasketTeamLegend(ctx)+chart,compact?"tab0":"",compact?"Ver períodos":"")+(compact||!cumulative?"":sbBasketPanel("Evolução do marcador",'<p class="sb-basket-note">Totais acumulados no fim de cada período publicado, ou até ao momento no período em curso.</p>'+cumulative));
}
function sbBasketProfileAttrs(p,ctx,side){const attrs=sbEntityPlayerAttrs(p,p.name,ctx,side);return attrs?attrs+' data-sb-logo="'+esc(p.logo||p.photo||"")+'" data-sb-number="'+esc(p.number??"")+'" aria-label="Ver ficha de '+esc(p.name)+'"':"";}
function sbBasketPlayerRows(root,side){const score=root?.box_score||root?.boxScore;return Array.isArray(score?.[side])?score[side].filter(p=>p&&typeof p.name==="string"&&p.name.trim()):[];}
function sbBasketPhoto(p){const initials=p.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase();const url=String(p.logo||p.photo||"");return '<span class="sb-basket-avatar" aria-hidden="true"><i>'+esc(initials)+'</i>'+(/^https:\/\//i.test(url)?'<img src="'+esc(url)+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">':'')+'</span>';}
function sbBasketPlayerMinutes(v){if(typeof v==="string"&&/^\d+:\d{2}$/.test(v)){const [m,s]=v.split(":").map(Number);return s<60?m+s/60:null;}return sbBasketNum(v);}
function sbBasketPlayerLeaders(root,ctx){
 const metrics=[["pts","Pontos"],["reb","Ressaltos"],["ast","Assistências"],["stl","Roubos"],["blk","Desarmes"]];
 const records=metrics.map(([key,label])=>{const leaders=["home","away"].map(side=>{const rows=sbBasketPlayerRows(root,side).filter(p=>sbBasketNum(p[key])!==null).sort((a,b)=>sbBasketNum(b[key])-sbBasketNum(a[key])||a.name.localeCompare(b.name));return rows.length&&sbBasketNum(rows[0][key])>0?{players:rows.filter(p=>sbBasketNum(p[key])===sbBasketNum(rows[0][key])),value:rows[0][key]}:null;});return {key,label,leaders};}).filter(r=>r.leaders.some(Boolean));
 if(!records.length)return "";
 const player=(entry,side)=>entry?'<div class="sb-basket-leader-person '+side+'"'+sbBasketProfileAttrs(entry.players[0],ctx,side)+'>'+sbBasketPhoto(entry.players[0])+'<div><b>'+esc(entry.players[0].name)+'</b>'+(entry.players.length>1?'<small title="'+esc(entry.players.map(p=>p.name).join(", "))+'">+'+(entry.players.length-1)+' com o mesmo valor</small>':'')+'</div><strong>'+esc(entry.value)+'</strong></div>':'<div class="sb-basket-leader-person '+side+'"><small>—</small></div>';
 return sbBasketPanel("Destaques individuais",sbBasketTeamLegend(ctx)+'<div class="sb-basket-leaders">'+records.map(r=>'<article><h4>'+esc(r.label)+'</h4><div>'+player(r.leaders[0],"home")+player(r.leaders[1],"away")+'</div></article>').join("")+'</div>',"tab2","Todos os jogadores");
}
function sbBasketRatio(v){const m=String(v??"").match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/);if(!m)return null;const made=Number(m[1]),attempts=Number(m[2]);return Number.isSafeInteger(made)&&Number.isSafeInteger(attempts)&&made<=attempts?{made,attempts}:null;}
function sbBasketRate(r){return r&&r.attempts>0?Math.round(r.made/r.attempts*1000)/10:null;}
function sbBasketPct(v){return v===null?"—":v.toLocaleString("pt-PT",{maximumFractionDigits:1})+"%";}
function sbBasketShots(records){
 const find=key=>{const r=records.find(r=>r.name===key);return ["home","away"].map(side=>sbBasketRatio(r?.[side]));};
 const fg=find("Lançamentos de campo"),three=find("Lançamentos de 3 pontos"),ft=find("Lances livres");
 const two=fg.map((r,i)=>{const t=three[i];if(!r||!t)return null;const made=r.made-t.made,attempts=r.attempts-t.attempts;return made>=0&&attempts>=made?{made,attempts}:null;});
 return [{label:"Lançamentos de campo",values:fg},{label:"Lançamentos de 2 pontos",values:two},{label:"Lançamentos de 3 pontos",values:three},{label:"Lances livres",values:ft}].filter(r=>r.values.some(Boolean));
}
function sbBasketShooting(root,ctx,stats){
 const records=statRecords(stats||root?.stats),shots=sbBasketShots(records);
 if(!shots.length)return "";
 const side=(r,s)=>{const rate=sbBasketRate(r);return '<div class="sb-basket-shoot-side '+s+'"><div><strong>'+esc(sbBasketPct(rate))+'</strong><small>'+esc(r?r.made+"/"+r.attempts:"—")+'</small></div><div class="sb-basket-shoot-track" aria-hidden="true"><i style="width:'+(rate??0)+'%"></i></div></div>';};
 return sbBasketPanel("Eficácia de lançamento",sbBasketTeamLegend(ctx)+'<div class="sb-basket-shooting">'+shots.map(r=>'<article><h4>'+esc(r.label)+'</h4><div>'+side(r.values[0],"home")+side(r.values[1],"away")+'</div></article>').join("")+'</div><p class="sb-basket-note">Convertidos / tentados. A percentagem é calculada a partir dos lançamentos publicados; 2 pontos = campo menos triplos.</p>');
}
function sbBasketballStats(root,ctx,stats){
 const rows=statRecords(stats||root?.stats),shooting=sbBasketShooting(root,ctx,stats);
 const shotNames=new Set(["Lançamentos de campo","Lançamentos de 2 pontos","Lançamentos de 3 pontos","Lances livres"]);
 const raw=rows.filter(r=>!shotNames.has(r.name)||!sbBasketRatio(r.home)&&!sbBasketRatio(r.away));
 const classes=[["Ataque e organização",/pontos|assist|points|passes/],["Ressaltos e defesa",/ressalto|roubo|desarme|block|steal|rebound/],["Posse e disciplina",/perda|falta|turnover|foul/]];
 const groups=classes.map(([name,pattern])=>({name,records:raw.filter(r=>pattern.test(normKey(r.name)))}));groups.push({name:"Outros indicadores",records:raw.filter(r=>!groups.some(g=>g.records.includes(r)))});
 return sbBasketHeading("Estatísticas da partida","Comparação das equipas e eficácia de lançamento.")+shooting+groups.filter(g=>g.records.length).map(g=>sbBasketPanel(g.name,mcComparisonRows(g.records,ctx.home,ctx.away,ctx))).join("")+(!rows.length?'<div class="mc-overview-empty mc-coverage-note">A fonte ainda não publicou estatísticas desta partida.</div>':'');
}
function sbBasketballOverview(root,ctx,stats,meta){
 const played=statusOf(root)!=="upcoming",periods=played&&sbBasketPeriodRows(root).length?sbBasketballPeriods(root,ctx):"",leaders=sbBasketPlayerLeaders(root,ctx),shooting=sbBasketShooting(root,ctx,stats);
 const h=sbBasketNum(field(root,["home_score","score_home","home_points"],"")),a=sbBasketNum(field(root,["away_score","score_away","away_points"],""));
 const score=played&&h!==null&&a!==null?'<section class="sb-basket-game-pulse"><div><small>Pontos totais</small><strong>'+(h+a)+'</strong></div><div><small>Diferença</small><strong>'+Math.abs(h-a)+'</strong></div><div><small>'+(statusOf(root)==="finished"?"Resultado":"Na frente")+'</small><b>'+esc(h===a?"Igualdade":h>a?ctx.home:ctx.away)+'</b></div></section>':"";
 const rows=statRecords(stats||root?.stats).filter(r=>["Pontos","Ressaltos","Assistências","Roubos de bola","Desarmes de lançamento","Perdas de bola"].includes(r.name));
 const info=[["Data e hora",meta.date],["Pavilhão",meta.venue],["Cidade",root?.venue_city],["Árbitro",meta.referee],["Fase",meta.round]].filter(([,v])=>v!==undefined&&v!==null&&v!==""&&v!=="—");
 return '<div class="sb-basket-overview">'+score+periods+sbBasketballPeriodDetail(root,ctx,true)+leaders+shooting+(rows.length?sbBasketPanel("Comparação das equipas",mcComparisonRows(rows,ctx.home,ctx.away,ctx),"tab1","Estatísticas"):!played?'<div class="mc-overview-empty mc-coverage-note">Os dados da partida aparecem quando a fonte os disponibilizar.</div>':"")+sbBasketPanel("Informação da partida",info.length?'<div class="mc-overview-details">'+info.map(([k,v])=>'<div><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>').join("")+'</div>':'<div class="mc-empty">Sem informação adicional.</div>')+'<section class="mc-related-quick"><div><h3>Histórico das equipas</h3><p>Últimos jogos e confrontos diretos.</p></div><button type="button" data-jump-tab="form">Forma / H2H ›</button></section></div>';
}
function sbBasketballPlayers(root,ctx,session){
 const home=sbBasketPlayerRows(root,"home"),away=sbBasketPlayerRows(root,"away");
 if(!home.length&&!away.length)return '<div class="mc-overview-empty mc-coverage-note">As estatísticas individuais ainda não foram disponibilizadas.</div>';
 const views={general:[["min","MIN","Minutos"],["pts","PTS","Pontos"],["reb","RES","Ressaltos"],["ast","AST","Assistências"],["stl","RB","Roubos de bola"],["blk","DL","Desarmes de lançamento"],["to","PB","Perdas de bola"],["pf","F","Faltas"]],shots:[["fg","LC","Lançamentos de campo"],["fgpct","LC%","Eficácia de campo"],["three","3P","Triplos"],["threepct","3P%","Eficácia de triplos"],["ft","LL","Lances livres"],["ftpct","LL%","Eficácia de lances livres"]],defense:[["reb","RES","Ressaltos"],["oreb","RO","Ressaltos ofensivos"],["dreb","RD","Ressaltos defensivos"],["stl","RB","Roubos de bola"],["blk","DL","Desarmes de lançamento"],["to","PB","Perdas de bola"],["pf","F","Faltas"]]};
 const view=Object.hasOwn(views,session?.basketPlayerView)?session.basketPlayerView:"general",team=["home","away"].includes(session?.basketPlayerTeam)?session.basketPlayerTeam:"all",cols=views[view];
 const sort=cols.some(([k])=>k===session?.basketPlayerSort)?session.basketPlayerSort:cols[0][0]==="min"?"pts":cols[0][0],desc=session?.basketPlayerDesc!==false;
 const ratio=(p,k)=>{const keys={fg:["fgm","fga"],three:["tpm","tpa"],ft:["ftm","fta"]}[k];if(!keys)return null;const m=sbBasketNum(p[keys[0]]),a=sbBasketNum(p[keys[1]]);return m===null||a===null?null:sbBasketRatio(m+"/"+a);};
 const format=(p,k)=>{if(/pct$/.test(k))return sbBasketPct(sbBasketRate(ratio(p,k.slice(0,-3))));if(["fg","three","ft"].includes(k)){const r=ratio(p,k);return r?r.made+"/"+r.attempts:"—";}return (k==="min"?sbBasketPlayerMinutes(p[k]):sbBasketNum(p[k]))===null?"—":String(p[k]);};
 const key=(p,k)=>/pct$/.test(k)?sbBasketRate(ratio(p,k.slice(0,-3))):["fg","three","ft"].includes(k)?ratio(p,k)?.made??null:k==="min"?sbBasketPlayerMinutes(p[k]):sbBasketNum(p[k]);
 const controls=(attr,options,active)=>'<div class="sb-basket-selector" role="group" aria-label="'+(attr==="team"?"Equipas":"Tipo de estatísticas")+'">'+options.map(([k,label])=>'<button type="button" data-basket-'+attr+'="'+k+'" aria-pressed="'+(k===active)+'">'+esc(label)+'</button>').join("")+'</div>';
 const table=(side,rows)=>'<section class="mc-overview-panel sb-basket-players"><div class="mc-overview-head"><h3>'+mcStatsTeam(ctx[side],ctx[side+"Logo"])+'</h3><small>'+rows.length+' jogadores</small></div>'+(rows.length?'<div class="sb-basket-scroll"><table class="sb-basket-table sb-basket-player-table"><thead><tr><th scope="col">Jogador</th>'+cols.map(([k,label,title])=>'<th scope="col" '+(k===sort?'aria-sort="'+(desc?"descending":"ascending")+'"':'')+'><button type="button" title="'+esc(title)+'" aria-label="Ordenar por '+esc(title)+'" data-basket-sort="'+k+'">'+label+(k===sort?' <span aria-hidden="true">'+(desc?"↓":"↑")+'</span>':'')+'</button></th>').join("")+'</tr></thead><tbody>'+rows.slice().sort((a,b)=>{const x=key(a,sort),y=key(b,sort);return x===null?y===null?a.name.localeCompare(b.name):1:y===null?-1:(desc?y-x:x-y)||a.name.localeCompare(b.name);}).map(p=>'<tr><th scope="row"><span class="sb-basket-player-name"'+sbBasketProfileAttrs(p,ctx,side)+'>'+sbBasketPhoto(p)+'<span><b>'+esc(p.name)+'</b>'+(p.number!==undefined&&p.number!==null&&p.number!==""?'<small>#'+esc(p.number)+'</small>':'')+'</span></span></th>'+cols.map(([k])=>'<td>'+esc(format(p,k))+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>':'<div class="mc-overview-empty">Sem dados individuais.</div>')+'</section>';
 return sbBasketHeading("Jogadores da partida","Estatísticas individuais · toca numa coluna para ordenar.")+controls("team",[["all","Ambas"],["home",ctx.home],["away",ctx.away]],team)+controls("view",[["general","Geral"],["shots","Lançamentos"],["defense","Defesa"]],view)+'<div class="mc-overview-v7">'+(team==="all"||team==="home"?table("home",home):"")+(team==="all"||team==="away"?table("away",away):"")+'<small class="sb-basket-note">'+cols.map(([,label,title])=>esc(label+": "+title)).join(" · ")+'. — = não disponibilizado.</small></div>';
}
function mcStatus(root,sport="football"){
 const state=statusOf(root);if(state==="finished")return "Terminado";if(state==="upcoming")return "Por começar";
 const raw=String(field(root,["status_text","status_label","status"],"Por confirmar"));
 if(state==="live"){
  const phase=[root.status,root.status_text,root.status_label].map(x=>String(x||"")).join(" ");
  if(/half[ _-]?time|\bht\b|intervalo|break/i.test(phase))return "Intervalo";
  if(sport==="football"){
   const time=String(field(root,["live_minute","minute","elapsed"],"")).trim(),m=time.match(/^(\d{1,3})(?:\s*\+\s*(\d{1,2}))?\s*['’′]?$/);
   return m?m[1]+(m[2]?"+"+m[2]:"")+"′":"Em direto";
  }
  if(sport==="basketball"){
   const quarter=raw.match(/^(?:([1-4])(?:st|nd|rd|th)?[ _-]*quarter|quarter[ _-]*([1-4]))$/i);
   if(quarter)return "Q"+(quarter[1]||quarter[2]);
   const ended=raw.match(/^end of ([1-4])(?:st|nd|rd|th) quarter$/i);if(ended)return "Fim do "+ended[1]+".º quarto";
   if(/^q[1-4]$/i.test(raw))return raw.toUpperCase();
   if(/overtime|^ot(?:\d+)?$/i.test(raw))return "Prolongamento";
   if(/(?:1st|first)[ _-]*half/i.test(raw))return "1.ª parte";
   if(/(?:2nd|second)[ _-]*half/i.test(raw))return "2.ª parte";
  }
  return /^(live|in[_ ]?play|in[_ ]?progress)$/i.test(raw)?"Em direto":raw;
 }
 return ({postponed:"Adiado",cancelled:"Cancelado",canceled:"Cancelado",suspended:"Suspenso",abandoned:"Abandonado"})[raw.toLowerCase()]||raw;
}
function mcHalftime(root,sport){if(sport!=="football")return "";const state=statusOf(root),phase=[root.status,root.status_text,root.status_label].map(x=>String(x||"")).join(" "),minute=String(field(root,["live_minute","minute","elapsed"],"")).match(/^(\d{1,3})/);if(state!=="finished"&&!(state==="live"&&(/half[ _-]?time|\bht\b|intervalo|\b2h\b|second|segunda|extra.?time|penalties/i.test(phase)||minute&&Number(minute[1])>45)))return "";const h=field(root,["home_ht_score"],""),a=field(root,["away_ht_score"],"");return h!==""&&a!==""?h+" : "+a:field(root,["halftime_score","ht_score"],"");}
function mcScoreCrest(name,logo){const initials=String(name).trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"—";const image=hubImage(logo);return '<span class="mc-score-crest" aria-hidden="true"><i>'+esc(initials)+'</i>'+(image?image.replace(' alt=""',' alt="" onerror="this.remove()"'):'')+'</span>';}
function mcScheduleRows(payload){const out=[];const walk=(v,depth=0)=>{if(!v||typeof v!=="object"||depth>7)return;if(Array.isArray(v)){v.forEach(x=>walk(x,depth+1));return;}const home=mcValue(v,["home","home_name","home_team","team_home"]),away=mcValue(v,["away","away_name","away_team","team_away"]);if(home&&away&&matchKickoff(v)){out.push(v);return;}for(const x of Object.values(v))if(x&&typeof x==="object")walk(x,depth+1);};walk(payload);return out;}
function mcIdentity(g,side){const raw=pick(g,[side+"_slug",side+"_team_slug"],"");return raw?String(raw).toLowerCase():normKey(mcValue(g,[side,side+"_name",side+"_team","team_"+side]));}
function mcIsTeam(g,side,slug,name){const raw=pick(g,[side+"_slug",side+"_team_slug"],""),s=String(slug||"").toLowerCase();if(raw&&s)return String(raw).toLowerCase()===s;const a=normKey(mcValue(g,[side,side+"_name",side+"_team","team_"+side])),b=normKey(name);return !!a&&!!b&&a===b;}
function mcPastMatches(data,ctx){const target=Date.parse(ctx.time),cutoff=Math.min(Date.now(),target);if(!Number.isFinite(cutoff))return [];const score=v=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0||typeof v==="string"&&/^\d+$/.test(v.trim())&&Number.isSafeInteger(Number(v));return mergeFixtures(data).filter(g=>statusOf(g)==="finished"&&Number.isFinite(Date.parse(matchKickoff(g)))&&Date.parse(matchKickoff(g))<cutoff&&(!ctx.id||fixtureIdentity(g)!==String(ctx.id))&&score(pick(g,["home_score","score_home"],null))&&score(pick(g,["away_score","score_away"],null))).sort((a,b)=>Date.parse(matchKickoff(b))-Date.parse(matchKickoff(a)));}
function mcHistory(ctx,session,limit=5){const settled=session?.extra?.form;const local=[...(sport===ctx.sport?[...lastMatches,...lastSidebarMatches]:[]),...[...leagueCalendarCache.values()].filter(c=>c.sport===ctx.sport).flatMap(c=>c.matches||[])];const all=mcPastMatches(mergeFixtures(local,mcScheduleRows(settled?.home),mcScheduleRows(settled?.away),mcScheduleRows(session?.extra?.matchForm)),ctx);const teamMatches=(slug,name)=>all.filter(g=>mcIsTeam(g,"home",slug,name)||mcIsTeam(g,"away",slug,name)).slice(0,limit);const home=teamMatches(ctx.homeSlug,ctx.home),away=teamMatches(ctx.awaySlug,ctx.away);const h2h=all.filter(g=>(mcIsTeam(g,"home",ctx.homeSlug,ctx.home)&&mcIsTeam(g,"away",ctx.awaySlug,ctx.away))||(mcIsTeam(g,"away",ctx.homeSlug,ctx.home)&&mcIsTeam(g,"home",ctx.awaySlug,ctx.away))).slice(0,limit);return {home,away,h2h,settled};}
const mcSeriesCache=new Map();
function mcSeriesId(g){const path=String(g?.url||"").split("/").filter(Boolean),id=String(pick(g,["id","match_id","fixture_id","event_id"],path.at(-1)||""));return /^[a-zA-Z0-9_-]{1,100}$/.test(id)?id:"";}
function mcSeriesScore(g){const read=window.SBMatchSeries?.integer;if(!read)return {home:null,away:null};const states=["status","status_type","state","fixture_status","status_text"].map(k=>String(pick(g,[k],"")).toLowerCase().replace(/[ -]+/g,"_"));if(states.some(state=>["after_penalties","penalty_shootout","penalties","ap","pen"].includes(state)))return {home:null,away:null};return {home:read(pick(g,["home_score","score_home"],null)),away:read(pick(g,["away_score","score_away"],null))};}
function mcSeriesDetails(g,payload){
 const read=window.SBMatchSeries.integer,score=mcSeriesScore(g);
 const root=payload?.match||payload?.fixture||payload?.data?.match||payload?.data||payload||g;
 const find=keys=>{for(const obj of [root,payload,payload?.data]){const v=pick(obj,keys,null);if(v&&typeof v==="object")return v;}return null;};
 const stat=statRecords(find(["statistics","stats","team_statistics","match_statistics"]));
 const key=s=>normKey(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 const pair=names=>{const values=stat.filter(r=>names.includes(key(r.name))).map(r=>[read(r.home),read(r.away)]).filter(a=>a.every(v=>v!==null));if(!values.length||values.some(a=>a[0]!==values[0][0]||a[1]!==values[0][1]))return null;return values[0][0]+values[0][1];};
 let cards=pair(["cartoes","totaldecartoes","totalcartoes","totalcards","cards"]),corners=pair(["cantos","totaldecantos","totalcantos","corners","totalcorners","cornerkicks"]);
 const yellows=pair(["cartoesamarelos","yellowcards"]),reds=pair(["cartoesvermelhos","redcards"]);
 if(cards===null&&yellows!==null&&reds!==null)cards=yellows+reds;
 const timeline=mcEvents(find(["events","incidents","timeline","match_events","match_incidents"]));
 const homeName=mcValue(g,["home","home_name","home_team","team_home"]),awayName=mcValue(g,["away","away_name","away_team","team_away"]);
 if(cards===null){
  // Fallback counts only identifiable published card incidents, not an official match total.
  const seen=new Set();
  for(const e of timeline){
   const label=mcEventLabel(e),kind=mcEventKind(e),side=mcSide(e,homeName,awayName),minute=mcMinuteInfo(e);
   if(kind!=="cards"||!["Cartão amarelo","Cartão vermelho","Segundo amarelo"].includes(label)||!minute||!["home","away"].includes(side))continue;
   const player=mcValue(e,["player","player_name","athlete","person"]),id=mcValue(e,["id","event_id","incident_id"]);
   if(!player&&!id)continue;
   seen.add(id?"id:"+id:[side,minute.minute,minute.extra,normKey(player),label].join("|"));
  }
  if(seen.size)cards=seen.size;
 }
 // The goal sequence must reconcile with the published final score.
 let first=null;
 if(score.home===0&&score.away===0)first="none";
 else if(score.home!==null&&score.away!==null){
  const home=mcValue(g,["home","home_name","home_team","team_home"]),away=mcValue(g,["away","away_name","away_team","team_away"]);
  const goals=timeline.filter(e=>mcEventKind(e)==="goals").map(e=>({side:mcSide(e,home,away),minute:mcMinuteInfo(e),h:read(pick(e,["home_score","score_home"],null)),a:read(pick(e,["away_score","score_away"],null))}));
  // Own goals can be attributed differently by providers. Use the actual 1:0 or 0:1 score when present.
  if(goals.length===score.home+score.away&&goals.every(e=>e.minute&&["home","away"].includes(e.side))){
    const firstScore=goals.filter(e=>(e.h===1&&e.a===0)||(e.h===0&&e.a===1));
    if(firstScore.length===1&&firstScore[0].minute.minute===goals[0].minute.minute&&firstScore[0].minute.extra===goals[0].minute.extra)first=firstScore[0].h===1?"home":"away";
    else if(goals.filter(e=>e.side==="home").length===score.home&&goals.filter(e=>e.side==="away").length===score.away&&(!goals[1]||goals[1].minute.minute!==goals[0].minute.minute||goals[1].minute.extra!==goals[0].minute.extra))first=goals[0].side;
  }
 }
 return {first,cards,corners};
}
function mcSeriesRecord(g,ctx,session,side){
 const key=mcSeriesId(g),hit=key?mcSeriesCache.get(key):null,cached=key?session?.seriesData?.get(key)||(hit&&Date.now()-hit.at<1800000?hit.data:null):null,direct=mcSeriesDetails(g,null);
 const detail={first:cached?.first??direct.first,cards:cached?.cards??direct.cards,corners:cached?.corners??direct.corners};
 return {...mcSeriesScore(g),...detail,side:mcIsTeam(g,"home",ctx[side+"Slug"],ctx[side])?"home":"away"};
}
function mcSeriesPayload(ctx,session,limit){
 const list=mcHistory(ctx,session,limit);
 return {home:list.home.map(g=>mcSeriesRecord(g,ctx,session,"home")),away:list.away.map(g=>mcSeriesRecord(g,ctx,session,"away")),h2h:list.h2h.map(g=>mcSeriesRecord(g,ctx,session,"home"))};
}
function mcSeriesCandidates(ctx,session){
 const history=mcHistory(ctx,session,5),all=new Map();
 for(const g of [...history.home,...history.away]){const id=mcSeriesId(g);if(!id)continue;const cached=mcSeriesCache.get(id);if(cached&&Date.now()-cached.at>1800000)mcSeriesCache.delete(id);const direct=mcSeriesDetails(g,null);if(!session.seriesData?.has(id)&&!mcSeriesCache.has(id)&&[direct.first,direct.cards,direct.corners].some(x=>x===null))all.set(id,g);}
 return [...all.entries()].slice(0,10);
}
function mcSeriesMatchMatches(g,payload){
 const root=payload?.match||payload?.fixture||payload?.data?.match||payload?.data||payload;
 if(!root||typeof root!=="object"||statusOf(root)!=="finished")return false;
 const id=String(pick(root,["id","match_id","fixture_id"],""));if(id&&id!==mcSeriesId(g))return false;
 if(!["home","away"].every(side=>mcIsTeam(root,side,mcValue(g,[side+"_slug",side+"_team_slug"]),mcValue(g,[side,side+"_name",side+"_team","team_"+side]))))return false;
 const a=mcSeriesScore(g),b=mcSeriesScore(root);if(a.home===null||a.away===null||a.home!==b.home||a.away!==b.away)return false;
 const dt=matchKickoff(root),gt=matchKickoff(g);return !!id||!!dt&&!!gt&&Date.parse(dt)===Date.parse(gt);
}
async function mcLoadSeriesDetails(ctx,session){
 if(!session||session.seriesProgress?.loading||session.pending.has("form"))return;
 const entries=mcSeriesCandidates(ctx,session);if(!entries.length)return;
 const progress={loading:true,started:true,total:entries.length,done:0,failed:0};session.seriesProgress=progress;session.seriesData??=new Map();
 const redraw=()=>{if(detailSession===session)session.renderContext?.();};redraw();
 let next=0;const signal=session.contextController.signal;
 await Promise.all(Array.from({length:Math.min(2,entries.length)},async()=>{
  while(next<entries.length&&!signal.aborted){
   const [id,g]=entries[next++];
   try{
    const response=await fetch("/api/live-detail?"+new URLSearchParams({sport:"football",id}),{signal});
    if(!response.ok)throw Error("Detalhes indisponíveis");
    const payload=await response.json();if(!mcSeriesMatchMatches(g,payload))throw Error("Identidade ou marcador não coincidente");
    const data=mcSeriesDetails(g,payload);session.seriesData.set(id,data);mcSeriesCache.set(id,{data,at:Date.now()});if(mcSeriesCache.size>100)mcSeriesCache.delete(mcSeriesCache.keys().next().value);
   }catch(e){if(!signal.aborted)progress.failed++;}
   finally{progress.done++;redraw();}
  }
 }));
 progress.loading=false;redraw();
}
function mcHistoryTeam(g,side){
const name=mcValue(g,[side,side+"_name",side+"_team","team_"+side],"Equipa"),obj=pick(g,[side,side+"_team","team_"+side],null);
const logo=mcValue(g,[side+"_logo",side+"_team_logo",side+"_image"],hubText(hubRead(obj,["logo","image","badge"],"")));
return '<span class="mc-history-team">'+(hubImage(logo)||'<span class="mc-history-initial" aria-hidden="true">'+esc(name.split(/\s+/).slice(0,2).map(p=>p[0]||"").join("").toUpperCase())+'</span>')+'<span>'+esc(name)+'</span></span>';
}
function mcMatchRow(g,result=""){
const h=mcValue(g,["home","home_name","home_team"]),a=mcValue(g,["away","away_name","away_team"]),hs=pick(g,["home_score","score_home"],"—"),as=pick(g,["away_score","score_away"],"—");
const date=new Date(matchKickoff(g)).toLocaleDateString("pt-PT",{day:"2-digit",month:"2-digit"});
const label=({V:"Vitória",E:"Empate",D:"Derrota"})[result]||"";
return '<div class="mc-history-row" title="'+esc(mcMatchRowTitle(g))+'"><time datetime="'+esc(matchKickoff(g))+'">'+esc(date)+'</time><div class="mc-history-home">'+mcHistoryTeam(g,"home")+'</div><strong class="mc-match-result">'+esc(hs)+'<i>:</i>'+esc(as)+'</strong><div class="mc-history-away">'+mcHistoryTeam(g,"away")+'</div>'+(result?'<span class="mc-row-outcome '+esc(result)+'" title="'+esc(label)+'" aria-label="'+esc(label)+'">'+esc(result)+'</span>':'')+'</div>';
}
function mcFormCard(matches,name,slug,logo,limit=5,modality="football"){
const result=g=>{const home=mcIsTeam(g,"home",slug,name),h=Number(pick(g,["home_score","score_home"],NaN)),a=Number(pick(g,["away_score","score_away"],NaN));if(!Number.isFinite(h)||!Number.isFinite(a))return "—";return h===a?"E":(home?h>a:a>h)?"V":"D";};
const counts={V:0,E:0,D:0};let scored=0,conceded=0;
for(const g of matches){const v=result(g);if(v in counts)counts[v]++;const isHome=mcIsTeam(g,"home",slug,name);const h=Number(pick(g,["home_score","score_home"],NaN)),a=Number(pick(g,["away_score","score_away"],NaN));if(Number.isFinite(h)&&Number.isFinite(a)){scored+=isHome?h:a;conceded+=isHome?a:h;}}
return '<section class="mc-panel mc-form-card"><header class="mc-form-head"><div class="mc-form-team">'+(hubImage(logo)||'<span class="mc-form-fallback">'+esc(name.slice(0,2).toUpperCase())+'</span>')+'<div><h3>'+esc(name)+'</h3><span>'+matches.length+' de '+limit+' jogos disponíveis</span></div></div><div class="mc-form-tally"><strong>'+counts.V+'</strong><small>'+ (counts.V===1?'vitória':'vitórias')+'</small></div></header><div class="mc-form-overview"><div class="mc-form-strip-wrap"><small>Últimos resultados</small><div class="mc-form-strip">'+Array.from({length:limit},(_,i)=>matches[i]?'<span class="mc-form-result '+result(matches[i])+'" title="'+esc(mcMatchRowTitle(matches[i]))+'">'+result(matches[i])+'</span>':'<span class="mc-form-result">—</span>').join("")+'</div></div><div class="mc-goal-metric"><span>'+(modality==="basketball"?"Pontos / jogo":"Golos")+'</span><strong>'+(matches.length?(modality==="basketball"?(scored/matches.length).toLocaleString("pt-PT",{maximumFractionDigits:1}):scored):'—')+'<i> / </i>'+(matches.length?(modality==="basketball"?(conceded/matches.length).toLocaleString("pt-PT",{maximumFractionDigits:1}):conceded):'—')+'</strong><small>marcados / sofridos</small></div></div><div class="mc-form-records"><div class="mc-records-head"><span>DATA</span><span>CASA</span><span>RESULTADO</span><span>FORA</span><span title="Resultado da equipa">F</span></div>'+(matches.length?matches.map(g=>mcMatchRow(g,result(g))).join(""):'<div class="mc-empty">Histórico ainda não disponibilizado.</div>')+'</div><div class="mc-team-foot"><span><i class="mc-dot V"></i>'+counts.V+(counts.V===1?' vitória':' vitórias')+'</span>'+(modality==="football"||counts.E?'<span><i class="mc-dot E"></i>'+counts.E+(counts.E===1?' empate':' empates')+'</span>':'')+'<span><i class="mc-dot D"></i>'+counts.D+(counts.D===1?' derrota':' derrotas')+'</span></div></section>';
}
function mcMatchRowTitle(g){return mcValue(g,["home","home_name","home_team"])+" "+pick(g,["home_score","score_home"],"—")+" : "+pick(g,["away_score","score_away"],"—")+" "+mcValue(g,["away","away_name","away_team"]);}
function mcFormHtml(ctx,session){
const football=ctx.sport==="football"&&!!window.SBMatchSeries,basketball=ctx.sport==="basketball",limit=(football||basketball)&&session?.seriesLimit===10?10:5,view=football&&session?.seriesView==="series"?"series":"games";
const {home,away,h2h,settled}=mcHistory(ctx,session,limit);
const head='<div class="mc-context-title mc-context-intro"><div><h2>Forma e confrontos diretos</h2><p>Histórico anterior a este encontro.</p></div>'+(view==="games"?'<div class="mc-history-legend"><span><i class="mc-dot V"></i>Vitória</span><span><i class="mc-dot E"></i>Empate</span><span><i class="mc-dot D"></i>Derrota</span></div>':"")+'</div>';
const info=session?.pending?.has("form")?'<div class="mc-inline-state" role="status">A consultar histórico das equipas…</div>':settled?.error?'<div class="mc-inline-state">Cobertura parcial · <button data-mc-retry="form">Tentar novamente</button></div>':"";
const control=(key,label,value,active)=>'<button type="button" class="'+(active?"active":"")+'" aria-pressed="'+active+'" data-mc-series-'+key+'="'+value+'">'+label+'</button>';
const tabs=football?'<div class="sb-series-controls"><div class="sb-series-tabs" role="group" aria-label="Tipo de histórico">'+control("view","Séries","series",view==="series")+control("view","Jogos","games",view==="games")+'</div><div class="sb-series-limit" role="group" aria-label="Número de jogos">'+control("limit","5 jogos","5",limit===5)+control("limit","10 jogos","10",limit===10)+'</div></div>':basketball?'<div class="sb-series-controls"><div class="sb-series-limit" role="group" aria-label="Número de jogos">'+control("limit","5 jogos","5",limit===5)+control("limit","10 jogos","10",limit===10)+'</div></div>':"";
if(football&&view==="series"){const history=mcSeriesPayload(ctx,session,limit),detailHistory=limit===5?history:mcSeriesPayload(ctx,session,5),progress={...session?.seriesProgress,eligible:mcSeriesCandidates(ctx,session).length};return head+tabs+info+window.SBMatchSeries.render({history,detailHistory,limit,pending:session?.pending?.has("form")||!settled,progress,teams:[{name:ctx.home,logo:ctx.homeLogo},{name:ctx.away,logo:ctx.awayLogo}]});}
return head+tabs+info+'<div class="mc-form-grid">'+mcFormCard(home,ctx.home,ctx.homeSlug,ctx.homeLogo,limit,ctx.sport)+mcFormCard(away,ctx.away,ctx.awaySlug,ctx.awayLogo,limit,ctx.sport)+'</div><section class="mc-panel mc-h2h-card"><header><div><h3>Confrontos diretos</h3><p>Encontros anteriores entre estas equipas</p></div><span class="mc-count-pill">'+h2h.length+' '+(h2h.length===1?"encontro":"encontros")+'</span></header>'+(h2h.length?'<div class="mc-form-records mc-h2h-records">'+h2h.map(g=>mcMatchRow(g)).join("")+'</div>':'<div class="mc-h2h-empty"><span class="mc-h2h-mark" aria-hidden="true">VS</span><div><b>Nenhum confronto encontrado</b><p>A fonte não devolveu encontros anteriores no histórico disponível.</p></div></div>')+'</section><p class="mc-note mc-form-note">Mais recente primeiro · Resultados e histórico fornecidos pela SportScore.</p>';
}
function mcRankedGroups(rows){const groups=new Map();for(const r of rows){const key=r.group||"";if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}return [...groups].map(([group,items])=>({group,items:items.map((r,i)=>({...r,shownRank:r.rank==="—"?i+1:r.rank}))}));}
function mcPlayerPhoto(r){return hubRead(r.row,["player_photo","player_logo","player_image","photo","image"],hubRead(r.player,["photo","image","logo","photo_url"],""));}
function mcLeaderAvatar(name,logo,player=false){return '<span class="mc-leader-avatar '+(player?"player":"club")+'">'+(hubImage(logo)||'<span>'+esc(String(name||"—").split(/\s+/).slice(0,2).map(p=>p[0]||"").join("").toUpperCase())+'</span>')+'</span>';}
function mcGoalDiff(r){let gd=hubStat(r.row,["goal_difference","goals_diff","gd","diff","difference"]);const gf=hubStat(r.row,["goals_for","goals_scored","gf","for"]),ga=hubStat(r.row,["goals_against","goals_conceded","ga","against"]);if(gd==="—"&&gf!=="—"&&ga!=="—"&&Number.isFinite(Number(gf))&&Number.isFinite(Number(ga)))gd=Number(gf)-Number(ga);return {gf,ga,gd:gd!=="—"&&Number(gd)>0?"+"+Number(gd):gd};}
function mcApplyLeaderFilters(session,type){const pane=detailContent.querySelector("#detailPane");if(!pane)return;const state=session?.leaderFilters?.[type]||{query:"",mine:false};const q=normaliseLiveCompetition(state.query||"");let count=0;pane.querySelectorAll("[data-mc-leader-row]").forEach(row=>{const show=(!q||row.dataset.mcLeaderRow.includes(q))&&(!state.mine||row.dataset.mine==="1");row.hidden=!show;if(show)count++;});pane.querySelectorAll("[data-mc-leader-group]").forEach(group=>group.hidden=!group.querySelector("[data-mc-leader-row]:not([hidden])"));const label=pane.querySelector("[data-mc-result-count]");if(label)label.textContent=count+" "+(type==="table"?(count===1?"equipa":"equipas"):(count===1?"jogador":"jogadores"));const empty=pane.querySelector("[data-mc-search-empty]");if(empty)empty.hidden=count!==0;}

function sbBasketWinPct(row){
 const raw=hubStat(row,["win_pct","win_percentage","winning_percentage","win_rate"]);
 if(raw!=="—"){const n=Number(String(raw).replace("%","").replace(",","."));if(Number.isFinite(n)&&n>=0&&n<=100){const pct=String(raw).includes("%")||n>1?n:n*100;return pct.toLocaleString("pt-PT",{maximumFractionDigits:1})+"%";}}
 const wins=sbBasketNum(hubStat(row,["wins","win","won","w"])),losses=sbBasketNum(hubStat(row,["losses","loss","lost","l"])),played=sbBasketNum(hubStat(row,["played","matches","games","games_played","matches_played","p","mp"]));
 const total=played!==null&&played>0?played:wins!==null&&losses!==null?wins+losses:null;
 return wins!==null&&total!==null&&total>0&&wins<=total?sbBasketPct(wins/total*100):"—";
}
function sbBasketStandings(ctx,session,payload,rows){
 const groups=mcRankedGroups(rows),flat=groups.flatMap(g=>g.items),own=r=>[ctx.home,ctx.away].some(n=>normKey(n)===normKey(r.team.name)),state=session?.leaderFilters?.table||{query:"",mine:false};
 const nba=/national.basketball.association|^nba$/i.test(ctx.slug||ctx.competition||""),showGB=rows.some(r=>hubStat(r.row,["games_back","gb"])!=="—"),showPts=!nba&&rows.some(r=>sbBasketNum(r.stat)>0);
 const games=r=>[r.played,hubStat(r.row,["wins","win","won","w"]),hubStat(r.row,["losses","loss","lost","l"]),sbBasketWinPct(r.row),...(showGB?[hubStat(r.row,["games_back","gb"])]:[]),...(showPts?[r.stat]:[])];
 const context='<div class="mc-rank-summary">'+["home","away"].map(side=>{const name=ctx[side],r=flat.find(x=>normKey(x.team.name)===normKey(name));return '<article class="mc-rank-card"><div class="mc-rank-club">'+mcLeaderAvatar(name,r?.team.logo||ctx[side+"Logo"])+'<div><b>'+esc(name)+'</b><small>'+esc(r?.group||"Classificação atual")+'</small></div></div>'+(r?'<div class="mc-rank-metrics"><span><small>Posição</small><strong>'+esc(r.shownRank)+'º</strong></span><span><small>Vitórias</small><strong>'+esc(games(r)[1])+'</strong></span><span><small>% vitórias</small><strong>'+esc(sbBasketWinPct(r.row))+'</strong></span></div>':'<div class="mc-rank-missing">Equipa não encontrada na tabela recebida.</div>')+'</article>';}).join("")+'</div>';
 const toolbar='<div class="mc-ranking-toolbar"><label class="mc-ranking-search"><span aria-hidden="true">⌕</span><input type="search" data-mc-leader-search="table" placeholder="Pesquisar equipa…" aria-label="Pesquisar equipa" value="'+esc(state.query||"")+'"></label><button type="button" class="mc-mine-toggle'+(state.mine?" active":"")+'" data-mc-mine="table" aria-pressed="'+!!state.mine+'" '+(!flat.some(own)?"disabled":"")+'>'+(state.mine?"Equipas do jogo ✓":"Equipas do jogo")+'</button><span data-mc-result-count>'+rows.length+' equipas</span></div>';
 const cols=[["J","Jogos"],["V","Vitórias"],["D","Derrotas"],["V%","Percentagem de vitórias"],...(showGB?[["GB","Jogos atrás do líder"]]:[]),...(showPts?[["Pts","Pontos na classificação"]]:[])];
 return sbBasketHeading("Classificação",ctx.competition)+context+'<section class="mc-panel mc-ranking-panel">'+toolbar+groups.map(({group,items})=>'<div data-mc-leader-group>'+(group?'<h4 class="mc-ranking-group-title">'+esc(group.replace("Eastern Conference","Conferência Este").replace("Western Conference","Conferência Oeste"))+'</h4>':'')+'<div class="mc-table-scroll"><table class="mc-table mc-ranking-table standings"><thead><tr><th scope="col">#</th><th scope="col">Equipa</th>'+cols.map(([l,t])=>'<th scope="col" title="'+esc(t)+'">'+esc(l)+'</th>').join("")+'</tr></thead><tbody>'+items.map(r=>'<tr data-mc-leader-row="'+esc(normaliseLiveCompetition(r.team.name))+'" data-mine="'+(own(r)?"1":"0")+'" class="'+(own(r)?"mc-current-team":"")+'"><td><span class="mc-position-pill">'+esc(r.shownRank)+'</span></td><td><span class="mc-ranking-player"'+sbEntityTeamAttrs(r.team.name,r.team.slug,r.team.logo,ctx.sport)+'>'+mcLeaderAvatar(r.team.name,r.team.logo)+'<b>'+esc(r.team.name)+'</b></span></td>'+games(r).map(v=>'<td class="mc-stat-cell">'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div></div>').join("")+'<div class="mc-empty" data-mc-search-empty hidden>Nenhuma equipa encontrada.</div><p class="mc-note">Classificação atual fornecida pela SportScore. V% = percentagem de vitórias'+(showGB?"; GB = jogos atrás do líder":"")+'.</p></section>';
}
function mcTableHtml(ctx,session,type){
const payload=session?.extra?.[type],title=type==="table"?"Classificação da competição":"Melhores marcadores";
if(session?.pending?.has(type))return '<div class="mc-inline-state">A carregar '+esc(title.toLowerCase())+'…</div>';
if(!payload||payload.error)return '<div class="mc-empty">'+esc(payload?.error||"Dados ainda não disponíveis.")+' <button data-mc-retry="'+type+'">Tentar novamente</button></div>';
const rows=hubRows(payload.data,type);if(!rows.length)return '<div class="mc-empty">A fonte ainda não disponibilizou '+esc(title.toLowerCase())+'.</div>';
if(type==="table"&&ctx.sport==="basketball")return sbBasketStandings(ctx,session,payload,rows);
const table=type==="table",football=ctx.sport==="football",isMine=r=>[ctx.home,ctx.away].some(n=>normKey(n)===normKey(r.team.name)),groups=mcRankedGroups(rows),flat=groups.flatMap(g=>g.items),own=flat.filter(isMine),season=hubText(hubRead(payload.data,["season_name","season","year"],"")),state=session?.leaderFilters?.[type]||{query:"",mine:false};
const titleHtml='<div class="mc-context-title mc-context-intro mc-ranking-title"><div><h2>'+title+'</h2><p>'+esc(ctx.competition)+(season?' · '+esc(season):'')+'</p></div><span class="mc-ranking-total">'+rows.length+' '+(table?"equipas":"jogadores")+'</span></div>';
const context=table?'<div class="mc-rank-summary">'+[["home",ctx.home,ctx.homeLogo],["away",ctx.away,ctx.awayLogo]].map(([side,name,logo])=>{const r=flat.find(x=>normKey(x.team.name)===normKey(name));return '<article class="mc-rank-card"><div class="mc-rank-club">'+mcLeaderAvatar(name,r?.team.logo||logo)+'<div><b>'+esc(name)+'</b><small>'+esc(r?.group||"Classificação atual")+'</small></div></div>'+(r?'<div class="mc-rank-metrics"><span><small>Posição</small><strong>'+esc(r.shownRank)+'º</strong></span><span><small>Pontos</small><strong>'+esc(r.stat)+'</strong></span><span><small>Jogos</small><strong>'+esc(r.played)+'</strong></span></div>':'<div class="mc-rank-missing">Equipa não encontrada na tabela recebida.</div>')+'</article>';}).join("")+'</div>':'<div class="mc-scorer-podium">'+flat.slice(0,3).map((r,i)=>'<article class="mc-scorer-card '+(i===0?"is-first":"")+'"><span class="mc-scorer-place">'+esc(r.shownRank)+'º</span>'+mcLeaderAvatar(r.playerName,mcPlayerPhoto(r),true)+'<div class="mc-scorer-name"><b>'+esc(r.playerName)+'</b><small>'+hubImage(r.team.logo)+esc(r.team.name===r.playerName?"":r.team.name)+'</small></div><div class="mc-scorer-goals"><strong>'+esc(r.stat)+'</strong><small>golos</small></div></article>').join("")+'</div>';
const search='<div class="mc-ranking-toolbar"><label class="mc-ranking-search"><span aria-hidden="true">⌕</span><input type="search" data-mc-leader-search="'+type+'" placeholder="'+(table?"Pesquisar equipa…":"Pesquisar jogador ou equipa…")+'" aria-label="'+(table?"Pesquisar equipa":"Pesquisar jogador ou equipa")+'" value="'+esc(state.query||"")+'"></label><button type="button" class="mc-mine-toggle'+(state.mine?" active":"")+'" data-mc-mine="'+type+'" aria-pressed="'+!!state.mine+'" '+(!own.length?"disabled":"")+'>'+ (state.mine?"Equipas do jogo ✓":"Equipas do jogo")+'</button><span data-mc-result-count>'+rows.length+' '+(table?"equipas":"jogadores")+'</span></div>';
const header=table?'<th scope="col" class="mc-rank-col">#</th><th scope="col">Equipa</th><th scope="col" title="Jogos">J</th><th scope="col" title="Vitórias">V</th><th scope="col" title="Empates">E</th><th scope="col" title="Derrotas">D</th>'+(football?'<th scope="col" title="Golos marcados">GM</th><th scope="col" title="Golos sofridos">GS</th><th scope="col" title="Diferença de golos">DG</th>':'')+'<th scope="col" class="mc-points-col">Pts</th>':'<th scope="col" class="mc-rank-col">#</th><th scope="col">Jogador</th><th scope="col">Equipa</th><th scope="col" class="mc-points-col">Golos</th>';
const renderRow=r=>{const mine=isMine(r),rank=r.shownRank,gd=mcGoalDiff(r),v=hubStat(r.row,["wins","win","won","w"]),e=hubStat(r.row,["draws","draw","drawn","d"]),d=hubStat(r.row,["losses","loss","lost","l"]);const name=table?r.team.name:r.playerName;const cells=table?[r.played,v,e,d,...(football?[gd.gf,gd.ga,gd.gd]:[])].map((x,i)=>'<td class="mc-stat-cell'+(football&&i===6?(Number(x)>0?' positive':Number(x)<0?' negative':''):'')+'">'+esc(x)+'</td>').join(""):'<td><span class="mc-ranking-team">'+hubImage(r.team.logo)+esc(r.team.name===r.playerName?"—":r.team.name||"—")+'</span></td>';return '<tr data-mc-leader-row="'+esc(normaliseLiveCompetition(name+" "+r.team.name))+'" data-mine="'+(mine?"1":"0")+'" class="'+(mine?"mc-current-team":"")+'"><td><span class="mc-position-pill '+(Number(rank)===1?"first":"")+'">'+esc(rank)+'</span></td><td><span class="mc-ranking-player"'+(table?sbEntityTeamAttrs(name,r.team.slug,r.team.logo,ctx.sport):sbEntityPlayerAttrs({player_slug:r.row.player_slug||r.player?.slug},name,{sport:ctx.sport,home:r.team.name,homeSlug:r.team.slug,homeLogo:r.team.logo},"home"))+'>'+mcLeaderAvatar(name,table?r.team.logo:mcPlayerPhoto(r),!table)+'<b>'+esc(name)+'</b>'+(mine?'<span class="mc-game-team" title="Equipa deste encontro">Jogo</span>':'')+'</span></td>'+cells+'<td><strong class="mc-points-pill">'+esc(r.stat)+'</strong></td></tr>';};
const tables=groups.map(({group,items})=>'<div data-mc-leader-group>'+(group?'<h4 class="mc-ranking-group-title">'+esc(group)+'</h4>':'')+'<div class="mc-table-scroll"><table class="mc-table mc-ranking-table '+(table?"standings":"scorers")+'"><thead><tr>'+header+'</tr></thead><tbody>'+items.map(renderRow).join("")+'</tbody></table></div></div>').join("");
return titleHtml+context+'<section class="mc-panel mc-ranking-panel">'+search+tables+'<div class="mc-empty" data-mc-search-empty hidden>Nenhum resultado encontrado.</div><p class="mc-note">Dados atuais da competição fornecidos pela SportScore; não representam necessariamente a classificação na data histórica do encontro.</p></section>';
}
async function mcFetchContext(ctx,session,type,force=false){if(!session||session.pending.has(type)||(!force&&session.extra[type]))return;session.pending.add(type);session.renderContext?.();try{const get=async(path,key)=>{const hit=mcTeamCache.get(key);if(hit&&Date.now()-hit.at<300000)return hit.payload;const r=await fetch(path,{signal:session.contextController.signal});const data=await r.json();if(!r.ok)throw Error(data.error||"Dados indisponíveis");mcTeamCache.set(key,{payload:data,at:Date.now()});if(mcTeamCache.size>60)mcTeamCache.delete(mcTeamCache.keys().next().value);return data;};if(type==="form"){const fetchTeam=slug=>slug?get("/api/team-form?"+new URLSearchParams({sport:ctx.sport,slug}),ctx.sport+"|team|"+slug):Promise.reject(Error("Equipa sem identificador"));const result=await Promise.allSettled([fetchTeam(ctx.homeSlug),fetchTeam(ctx.awaySlug)]);session.extra.form={home:result[0].status==="fulfilled"?result[0].value:null,away:result[1].status==="fulfilled"?result[1].value:null,error:result.some(x=>x.status==="rejected")};}else{if(!ctx.slug)throw Error("Competição sem identificador");const cached=leagueHubCache.get(ctx.sport+"|"+ctx.slug+"|"+type);session.extra[type]=cached||await get("/api/league?"+new URLSearchParams({sport:ctx.sport,slug:ctx.slug,section:type}),ctx.sport+"|"+ctx.slug+"|"+type);}}catch(e){session.extra[type]={error:"Não foi possível carregar estes dados."};}finally{session.pending.delete(type);if(detailSession===session)session.renderContext?.();}}

function sbMatchSimpleTabs(sport){
 const basketball=sport==="basketball";
 return {primaryTabs:[["overview","Resumo"],["tab0",basketball?"Períodos":"Eventos"],["tab1","Estatísticas"],["tab2",basketball?"Jogadores":"Alinhamentos"],["form","Histórico"]],
 secondaryTabs:[...(!basketball?[["players","Jogadores"]]:[]),["table","Classificação"],...(!basketball?[["goals","Marcadores"]]:[]),["related","Relacionados"]]};
}
function sbMatchSetMoreTabs(content,session,open){
 const button=content.querySelector("[data-mc-more-tabs]"),panel=content.querySelector("#mcExtraTabs");
 if(!button||!panel)return;
 if(session)session.moreTabsOpen=Boolean(open);
 button.setAttribute("aria-expanded",String(Boolean(open)));panel.hidden=!open;
}
function showDetail(data,btn,activeTab="overview",provisional=false){
const root=data.match||data.fixture||(data.data&&data.data.match)||data.data||data;
const home=field(root,["home","home_name","home_team_name","home_team","team_home"],btn.dataset.home||"Equipa casa");
const away=field(root,["away","away_name","away_team_name","away_team","team_away"],btn.dataset.away||"Equipa visitante");
const hs=field(root,["home_score","score_home","home_goals","home_points"]);
const as=field(root,["away_score","score_away","away_goals","away_points"]);
const result=statusOf(root)==="upcoming"?"VS":(hs!==""&&as!=="")?hs+" : "+as:field(root,["score","result"],btn.dataset.score||"—");

const homeLogo=field(root,["home_logo","home_team_logo"],btn.dataset.homeLogo||"");
const awayLogo=field(root,["away_logo","away_team_logo"],btn.dataset.awayLogo||"");
const isLiveDetail=statusOf(root)==="live";
const statusText=mcStatus(root,btn.dataset.matchSport||"football");
const detailClockAttrs="";
const competition=field(root,["competition_name","competition","league_name"],btn.dataset.competition||"Partida");
const time=field(root,["time","date","start_time"],"");
const country=field(root,["country","country_name"],"");
const live=isLiveDetail;
const ctx={sport:btn.dataset.matchSport||"football",home,away,homeLogo,awayLogo,homeSlug:mcValue(root,["home_slug","home_team_slug"],btn.dataset.homeSlug||""),awaySlug:mcValue(root,["away_slug","away_team_slug"],btn.dataset.awaySlug||""),slug:mcValue(root,["competition_slug","league_slug"]),competition,time:matchKickoff(root)||time,id:mcValue(root,["id","match_id"],btn.dataset.matchId)};
// Populate the real names before enabling the follow button on direct links.
Object.assign(btn.dataset,{home,away,homeLogo,awayLogo,competition,homeSlug:ctx.homeSlug,awaySlug:ctx.awaySlug,score:String(result)});
if(detailSession&&!detailSession.appReady&&window.SBApp){window.SBApp.setMatch(btn.dataset);detailSession.appReady=true;}
if(!provisional)window.SBApp?.observeMatch(btn.dataset,hs,as,statusOf(root));
window.SBMatchJourney?.refine({home,away,homeLogo,awayLogo,competition,date:matchKickoff(root)});
const session=detailSession;
if(session){const meetings=pick(root,["h2h","head_to_head","head_to_head_matches","h2h_matches","previous_meetings"],pick(data,["h2h","head_to_head","head_to_head_matches","h2h_matches","previous_meetings"],null));if(meetings&&typeof meetings==="object")session.extra.matchForm=meetings;}
const groups=[
{keys:["events","incidents","timeline","match_events","match_incidents"],title:"Ocorrências",tab:"OCORRÊNCIAS"},
{keys:["statistics","stats","team_statistics","match_statistics"],title:"Estatísticas",tab:"ESTATÍSTICAS"},
{keys:["lineups","lineup","match_lineups","formations","players"],title:"Alinhamentos",tab:"ALINHAMENTOS"}
];
const used=new Set();
const findSections=group=>{const out=[],seen=new Set();for(const obj of [root,data,data.data])if(obj&&typeof obj==="object")for(const [k,v] of Object.entries(obj)){const key=normKey(k);if(group.keys.some(x=>normKey(x)===key)&&meaningful(v)&&!seen.has(key)){out.push([k,v]);seen.add(key);}}return out;};
const halftime=mcHalftime(root,ctx.sport);
const date=ctx.time&&Number.isFinite(Date.parse(ctx.time))&&!/^\d{4}-\d{2}-\d{2}$/.test(ctx.time)?sbKickDateTime.format(new Date(ctx.time)):ctx.time||"";
const overviewMeta={date,halftime,venue:field(root,["venue","stadium","ground"],""),referee:field(root,["referee","official"],""),round:field(root,["round","stage"],"")};
const overviewEvents=findSections(groups[0])[0]?.[1],overviewStats=findSections(groups[1])[0]?.[1];
const niceTime=date||"Hora por confirmar";
const eventData=overviewEvents,statsData=overviewStats,lineupData=findSections(groups[2])[0]?.[1];
if(!provisional&&lineupData&&ctx.sport==="football"){for(const side of ["home","away"])window.SBHub?.indexPlayers([...lineupList(pick(lineupData,[side+"_xi",side==="home"?"Home Xi":"Away Xi"],[])),...lineupList(pick(lineupData,[side+"_subs",side==="home"?"Home Subs":"Away Subs"],[]))],{name:ctx[side],slug:ctx[side+"Slug"],logo:ctx[side+"Logo"],sport:ctx.sport});}
if(!provisional&&live&&(eventData!==undefined||statsData!==undefined)){
 window.SBHub?.eventSnapshot({...root,id:ctx.id,slug:btn.dataset.matchSlug,home:ctx.home,away:ctx.away,home_slug:ctx.homeSlug,away_slug:ctx.awaySlug,home_logo:ctx.homeLogo,away_logo:ctx.awayLogo,competition:ctx.competition,status:"live"},ctx.sport,eventData!==undefined?mcEvents(eventData):null,null,data._sbObservedAt||data.updatedAt);
}
const hubMoment=live&&!provisional?(window.SBHub?.detailMoment({...root,id:ctx.id,slug:btn.dataset.matchSlug,home:ctx.home,away:ctx.away,status:"live"},ctx.sport)||""):"";
const buildLineup=()=>{if(ctx.sport==="basketball")return sbBasketballPlayers(root,ctx,session);if(ctx.sport==="football"){const pitch=mcLineupPitch(lineupData,home,away,homeLogo,awayLogo,ctx);if(pitch){const roster=(side,name)=>{const xi=lineupList(pick(lineupData,[side+"_xi",side==="home"?"Home Xi":"Away Xi",side+"_starting_xi"],[])),subs=lineupList(pick(lineupData,[side+"_subs",side+" Subs"],[])),coach=mcValue(lineupData,[side+"_coach"]),logo=side==="home"?homeLogo:awayLogo;return '<section class="mc-panel mc-roster-team"><header><h3 class="mc-roster-team-label">'+(logo?'<img src="'+esc(logo)+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">':'')+esc(name)+'</h3><span>'+xi.length+' titulares</span></header>'+(coach?'<p class="mc-roster-coach"><small>TREINADOR</small><b>'+esc(coach)+'</b></p>':'')+'<div class="mc-roster-heading">Onze inicial <span>'+xi.length+'</span></div>'+xi.map((p,i)=>mcLineupRosterPlayer(p,i,ctx,side)).join("")+'<div class="mc-roster-heading">Suplentes <span>'+subs.length+'</span></div>'+(subs.length?subs.map((p,i)=>mcLineupRosterPlayer(p,i,ctx,side)).join(""):'<div class="mc-empty">Sem suplentes disponíveis.</div>')+'</section>';};return pitch+'<div class="mc-form-grid mc-rosters">'+roster("home",home)+roster("away",away)+'</div>';}}return renderDetailSection(groups[2],findSections(groups[2]),home,away,ctx);};
const paneBuilders={overview:()=>ctx.sport==="basketball"?sbBasketballOverview(root,ctx,statsData,overviewMeta):mcOverview(root,ctx,eventData,statsData,overviewMeta),related:()=>window.SBMatchContext?.render(ctx,session)||"<div class=\"mc-empty\">Conteúdo indisponível.</div>",tab0:()=>ctx.sport==="basketball"?sbBasketHeading("Períodos da partida")+sbBasketballPeriods(root,ctx)+sbBasketballPeriodDetail(root,ctx):mcTimeline(eventData,home,away,session?.eventFilter||"all",false,ctx,session?.eventOrder||(live?"newest":"oldest")),tab1:()=>ctx.sport==="basketball"?sbBasketballStats(root,ctx,statsData):mcStatsHtml(statsData,eventData,home,away,ctx),tab2:buildLineup,...(ctx.sport==="football"?{players:()=>sbMcPlayerHighlights(lineupData,eventData,ctx)}:{})};
const paneCache=new Map();
const getPane=key=>{if(key==="tab0"||key==="related"||ctx.sport==="basketball"&&key==="tab2")return paneBuilders[key]();if(!paneCache.has(key))paneCache.set(key,paneBuilders[key]());return paneCache.get(key);};
const contextTabs=[["form","Forma / H2H"],["table","Classificação"],...(ctx.sport==="football"?[["goals","Marcadores"]]:[])];
const {primaryTabs,secondaryTabs}=sbMatchSimpleTabs(ctx.sport);
const tabButton=([key,label])=>'<button type="button" class="detail-tab'+(key===activeTab?' active':'')+'" data-detail-tab="'+key+'" aria-pressed="'+(key===activeTab)+'">'+label+'</button>';
const initial=Object.hasOwn(paneBuilders,activeTab)?activeTab:contextTabs.some(([key])=>key===activeTab)?activeTab:"overview";
const initialMarkup=contextTabs.some(([key])=>key===initial)?"":getPane(initial);
const extraSelected=secondaryTabs.find(([key])=>key===initial),moreOpen=Boolean(session?.moreTabsOpen);
const moreButton='<button type="button" class="mc-more-tabs'+(extraSelected?' active':'')+'" data-mc-more-tabs aria-expanded="'+moreOpen+'" aria-controls="mcExtraTabs" aria-label="'+esc(extraSelected?'Mais secções: '+extraSelected[1]:'Mais secções')+'"><span>'+esc(extraSelected?.[1]||"Mais")+'</span><span aria-hidden="true">⌄</span></button>';
detailTitle.textContent=home+" · "+away;
const team=(name,logo,slug)=>{const attrs=sbEntityTeamAttrs(name,slug,logo,ctx.sport),tag=attrs?"button":"div";return '<'+tag+(attrs?' type="button"':"")+' class="match-hero-team"'+attrs+'>'+mcScoreCrest(name,logo)+'<span class="mc-score-team-name">'+esc(name)+'</span></'+tag+'>';};
let html='<div class="sb-match-centre-shell"><section class="match-hero mc-scoreboard" data-mc-sport="'+ctx.sport+'" aria-label="Marcador da partida"><div class="match-hero-top"><span>'+esc(country?country+" · ":"")+esc(competition)+'</span><span class="mc-kickoff">'+esc(niceTime)+'</span></div><div class="match-hero-teams">'+team(home,homeLogo,ctx.homeSlug)+'<div class="mc-score-centre"><div class="match-hero-score">'+esc(result)+'</div><span class="match-status '+(live?'live':'')+'"'+detailClockAttrs+'>'+esc(statusText)+'</span></div>'+team(away,awayLogo,ctx.awaySlug)+'</div><div class="detail-sync"><span class="detail-sync-status">'+(provisional?'A confirmar dados…':'Dados: <a href="https://sportscore.com/" target="_blank" rel="noopener">SportScore</a> · '+new Date().toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Lisbon"}))+'</span><button type="button" class="detail-refresh" data-detail-refresh>↻ Atualizar</button></div></section></div>'+hubMoment+'<div class="detail-tabs mc-focus-tabs" aria-label="Detalhes do encontro"><div class="mc-tab-primary" role="group" aria-label="Partida">'+primaryTabs.map(tabButton).join("")+moreButton+'</div><div id="mcExtraTabs" class="mc-tab-secondary" role="group" aria-label="Mais secções do jogo"'+(moreOpen?'':' hidden')+'>'+secondaryTabs.map(tabButton).join("")+'</div></div><div class="detail-pane" id="detailPane" data-rendered-tab="'+initial+'">'+initialMarkup+'</div>';

detailContent.innerHTML=html;
for(const badge of detailContent.querySelectorAll(".sbh-detail-alert[data-expires]"))setTimeout(()=>{if(badge.isConnected)badge.remove();},Math.max(0,Number(badge.dataset.expires)-Date.now()));

let currentTab=activeTab;
const renderContext=()=>{const pane=detailContent.querySelector("#detailPane");if(!pane)return;const focus=sbCaptureDetailFocus(pane);if(currentTab==="form")pane.innerHTML=mcFormHtml(ctx,session);else if(["table","goals"].includes(currentTab)){pane.innerHTML=mcTableHtml(ctx,session,currentTab);mcApplyLeaderFilters(session,currentTab);}sbRestoreDetailFocus(pane,focus);};
if(session)session.renderContext=renderContext;
const renderRelated=()=>{if(detailSession!==session||detailContent.querySelector("[data-detail-tab].active")?.dataset.detailTab!=="related")return;const pane=detailContent.querySelector("#detailPane");if(pane)pane.innerHTML=getPane("related");};
const activate=(key,fromUser=false)=>{if(!Object.hasOwn(paneBuilders,key)&&!contextTabs.some(([k])=>k===key))key="overview";currentTab=key;const tabs=detailContent.querySelector(".detail-tabs"),pane=detailContent.querySelector("#detailPane");let selected=null;detailContent.querySelectorAll("[data-detail-tab]").forEach(x=>{const on=x.dataset.detailTab===key;x.classList.toggle("active",on);x.setAttribute("aria-pressed",String(on));if(on)selected=x;});if(contextTabs.some(([k])=>k===key)){renderContext();mcFetchContext(ctx,session,key);}else{const markup=getPane(key);if(pane.dataset.renderedTab!==key||key==="tab0"||fromUser)pane.innerHTML=markup;}pane.dataset.renderedTab=key;if(key==="related")window.SBMatchContext?.load(ctx,session,renderRelated);const extra=secondaryTabs.find(([k])=>k===key),more=detailContent.querySelector("[data-mc-more-tabs]");if(more){more.classList.toggle("active",Boolean(extra));more.querySelector("span").textContent=extra?.[1]||"Mais";more.setAttribute("aria-label",extra?"Mais secções: "+extra[1]:"Mais secções");}if(fromUser){const wasExtra=Boolean(selected?.closest(".mc-tab-secondary"));sbMatchSetMoreTabs(detailContent,session,false);if(wasExtra)more?.focus({preventScroll:true});}if(fromUser&&tabs){const card=detailOverlay.querySelector(".detail-card"),delta=pane.getBoundingClientRect().top-tabs.getBoundingClientRect().bottom-8;if(delta<0)card.scrollTop=Math.max(0,card.scrollTop+delta);}};
activate(activeTab);
detailContent.oninput=e=>{const input=e.target.closest("[data-mc-leader-search]");if(!input||!session)return;const key=input.dataset.mcLeaderSearch;session.leaderFilters??={};session.leaderFilters[key]??={query:"",mine:false};session.leaderFilters[key].query=input.value;mcApplyLeaderFilters(session,key);};
detailContent.onclick=e=>{const more=e.target.closest("[data-mc-more-tabs]");if(more){sbMatchSetMoreTabs(detailContent,session,more.getAttribute("aria-expanded")!=="true");return;}const basketControl=e.target.closest("[data-basket-team],[data-basket-view],[data-basket-sort]");if(basketControl&&session&&ctx.sport==="basketball"&&currentTab==="tab2"){const focus=sbCaptureDetailFocus(detailContent),d=basketControl.dataset;if(d.basketTeam)session.basketPlayerTeam=d.basketTeam;else if(d.basketView){session.basketPlayerView=d.basketView;session.basketPlayerSort=undefined;session.basketPlayerDesc=true;}else if(d.basketSort){const defaultSort=session.basketPlayerView==="shots"?"fg":session.basketPlayerView==="defense"?"reb":"pts";const old=session.basketPlayerSort||defaultSort;session.basketPlayerDesc=old===d.basketSort?session.basketPlayerDesc===false:true;session.basketPlayerSort=d.basketSort;}const pane=detailContent.querySelector("#detailPane");if(pane)pane.innerHTML=getPane("tab2");sbRestoreDetailFocus(detailContent,focus);return;}const seriesView=e.target.closest("[data-mc-series-view]"),seriesLimit=e.target.closest("[data-mc-series-limit]");if(session&&currentTab==="form"&&(seriesView||seriesLimit)){if(seriesView)session.seriesView=seriesView.dataset.mcSeriesView;else session.seriesLimit=Number(seriesLimit.dataset.mcSeriesLimit);renderContext();detailContent.querySelector(seriesView?'[data-mc-series-view="'+session.seriesView+'"]':'[data-mc-series-limit="'+session.seriesLimit+'"]')?.focus({preventScroll:true});return;}if(session&&currentTab==="form"&&e.target.closest("[data-mc-series-details]")){mcLoadSeriesDetails(ctx,session);return;}if(e.target.closest("[data-mc-related-retry]")){window.SBMatchContext?.load(ctx,session,renderRelated,true);return;}const mine=e.target.closest("[data-mc-mine]");if(mine&&session){const key=mine.dataset.mcMine;session.leaderFilters??={};session.leaderFilters[key]??={query:"",mine:false};const state=session.leaderFilters[key];state.mine=!state.mine;mine.classList.toggle("active",state.mine);mine.setAttribute("aria-pressed",String(state.mine));mine.textContent=state.mine?"Equipas do jogo ✓":"Equipas do jogo";mcApplyLeaderFilters(session,key);return;}const tab=e.target.closest("[data-detail-tab],[data-jump-tab]");if(tab){activate(tab.dataset.detailTab||tab.dataset.jumpTab,true);return;}const order=e.target.closest("[data-mc-event-order]");if(order&&session){session.eventOrder=(session.eventOrder||(live?"newest":"oldest"))==="newest"?"oldest":"newest";activate("tab0");detailContent.querySelector("[data-mc-event-order]")?.focus({preventScroll:true});return;}const filter=e.target.closest("[data-mc-event-filter]");if(filter&&session){session.eventFilter=filter.dataset.mcEventFilter;activate("tab0");detailContent.querySelector('[data-mc-event-filter="'+session.eventFilter+'"]')?.focus({preventScroll:true});return;}const retry=e.target.closest("[data-mc-retry]");if(retry){mcFetchContext(ctx,session,retry.dataset.mcRetry,true);return;}if(e.target.closest("[data-detail-refresh]"))refreshDetail();};
// Context sections are fetched only on demand.
return statusOf(root);
}
let detailSession=null,detailTimer=null;
// The provider can publish events and statistics beside the match object.
// Compare the entire response, ignoring only freshness metadata, not content.
function sbDetailSignature(data){return JSON.stringify(data,(k,v)=>k==="_sbObservedAt"||k==="updatedAt"?undefined:v);}
function sbDetailIdentityMismatch(root,id,slug){
 const explicitId=field(root,["id","match_id","fixture_id","event_id"],""),explicitSlug=field(root,["slug","match_slug"],"");
 return !!((id&&explicitId!==""&&String(explicitId)!==String(id))||(!id&&slug&&explicitSlug!==""&&String(explicitSlug)!==String(slug)));
}
function sbDetailDelay(session){return session.status==="live"?(navigator.connection?.saveData?25000:9000):session.status==="upcoming"||session.status==="finished"?25000:15000;}
function sbCanPollDetail(session){return detailSession===session&&!document.hidden&&navigator.onLine!==false&&(!session.loaded||session.status!=="finished");}
function sbScheduleDetail(session,delay=sbDetailDelay(session)){
 clearTimeout(detailTimer);detailTimer=null;
 if(sbCanPollDetail(session))detailTimer=setTimeout(()=>{detailTimer=null;if(detailSession===session)refreshDetail();},Math.max(0,delay));
}
function sbResumeDetail(){
 const session=detailSession;if(!session||session.loading||!sbCanPollDetail(session))return;
 const elapsed=Date.now()-(session.lastDetailFetch||0),delay=sbDetailDelay(session);
 if(!session.lastDetailFetch||elapsed>=delay)refreshDetail();else sbScheduleDetail(session,delay-elapsed);
}
// Preserve keyboard position, mobile tab strip and text field while data refreshes.
function sbCaptureDetailFocus(container){
 const el=document.activeElement;if(!el||!container.contains(el))return null;
 const key=["data-mc-leader-search","data-detail-tab","data-mc-more-tabs","data-mc-mine","data-mc-event-filter","data-mc-event-order","data-mc-series-view","data-mc-series-limit","data-detail-refresh","data-basket-team","data-basket-view","data-basket-sort"].find(k=>el.hasAttribute(k));
 if(!key)return null;
 return {key,value:el.getAttribute(key),start:typeof el.selectionStart==="number"?el.selectionStart:null,end:typeof el.selectionEnd==="number"?el.selectionEnd:null};
}
function sbRestoreDetailFocus(container,state){
 if(!state)return;
 const el=[...container.querySelectorAll("["+state.key+"]")].find(x=>x.getAttribute(state.key)===state.value);
 if(!el)return;el.focus({preventScroll:true});if(state.start!==null&&typeof el.setSelectionRange==="function")try{el.setSelectionRange(state.start,state.end);}catch{}
}
function closeDetail(){
 if(!detailSession)return;
 const session=detailSession;detailSession=null;window.SBApp?.clearMatch();window.SBMatchJourney?.close();clearTimeout(detailTimer);detailTimer=null;session.controller?.abort();session.contextController?.abort();
 detailOverlay.classList.remove("open");document.body.style.overflow=session.oldOverflow;
 if(session.focus.isConnected)session.focus.focus({preventScroll:true});else{
  const ds=session.btn.dataset;
  const replacement=[...document.querySelectorAll(".match-open[data-match-id]")].find(el=>!el.disabled&&el.getClientRects().length&&el.dataset.matchSport===ds.matchSport&&(ds.matchId?el.dataset.matchId===ds.matchId:el.dataset.matchSlug===ds.matchSlug));
  if(replacement)replacement.focus({preventScroll:true});else window.SBMatchJourney?.restoreFocus(session.focus);
 }
 sbQueueMobileBackFilters();
 setTimeout(()=>{if(!detailSession&&!document.hidden)sbResumeMatchday();},0);
}
async function refreshDetail(){
 const session=detailSession;if(!session||session.loading)return;
 clearTimeout(detailTimer);detailTimer=null;if(document.hidden)return;
 if(navigator.onLine===false){
  const sync=detailContent.querySelector(".detail-sync-status");
  if(sync)sync.textContent="Sem ligação · últimos dados mantidos";
  else if(!session.loaded&&!session.hasPreview){detailTitle.textContent="Sem ligação";detailContent.innerHTML='<div class="detail-empty"><b>Sem ligação à internet.</b><p>Os detalhes serão carregados quando a ligação regressar.</p><button type="button" data-detail-refresh class="detail-refresh">TENTAR NOVAMENTE</button></div>';detailContent.onclick=e=>{if(e.target.closest("[data-detail-refresh]"))refreshDetail();};}
  return;
 }
 session.loading=true;session.lastDetailFetch=Date.now();session.controller=new AbortController();const timeout=setTimeout(()=>session.controller.abort(),15000);
 const sync=detailContent.querySelector(".detail-sync-status");if(sync)sync.textContent=session.hasPreview&&!session.loaded?"Últimos dados · a confirmar…":"A atualizar dados…";
 const refreshButton=detailContent.querySelector("[data-detail-refresh]");if(refreshButton)refreshButton.disabled=true;
 try{
 const {matchId:id,matchSlug:slug,matchSport:sport}=session.btn.dataset;
 if(!id&&!slug)throw new Error("A partida não tem identificador disponível na fonte.");
 const query=new URLSearchParams({sport:sport||"football"});if(id)query.set("id",id);if(slug)query.set("slug",slug);
 const path="/api/live-detail?"+query,early=window.SBFirstMatch?.take(path,session.controller.signal);
 const r=await (early||(window.SBLiveTransport?.fetch||fetch)(path,{cache:"no-store",priority:"high",signal:session.controller.signal}));const data=await r.json();if(!r.ok)throw new Error(data.error||"Erro ao carregar detalhes");
 if(detailSession!==session)return;
 const notificationRoot=data.match||data.fixture||data.data?.match||data.data||data;
 if(sbDetailIdentityMismatch(notificationRoot,id,slug))throw new Error("A fonte devolveu outra partida. Tenta novamente.");
 if(sport==="basketball"&&!id&&slug){
  const actual=sbFixtureRef(notificationRoot,sport),actualTime=matchKickoff(notificationRoot),expected=session.btn.dataset.matchTime,expectedDate=session.btn.dataset.matchDate;
  if((actual.slug&&actual.slug!==slug)||(expected&&actualTime&&Math.abs(Date.parse(actualTime)-Date.parse(expected))>6*3600000)||(expectedDate&&actualTime&&lisbonDay(new Date(actualTime))!==expectedDate))throw new Error("A fonte ainda não tem detalhes deste encontro na data selecionada.");
 }
 const notificationId=field(notificationRoot,["id","match_id","fixture_id"],id||"");if(notificationRoot&&(!id||String(notificationId)===String(id)))window.SBNotifications?.observeFixtures([{...notificationRoot,id:id||notificationId,slug:slug||notificationRoot.slug,home_slug:notificationRoot.home_slug||session.btn.dataset.homeSlug,away_slug:notificationRoot.away_slug||session.btn.dataset.awaySlug}],sport,data._sbObservedAt||data.updatedAt,false);
 window.SBFixtureCache?.writeDetail(sport||"football",id||"",slug||"",data,statusOf(notificationRoot));
 const active=detailContent.querySelector(".detail-tab.active")?.dataset.detailTab||"overview";
 const card=detailOverlay.querySelector(".detail-card"),scroll=card.scrollTop;const signature=sbDetailSignature(data);if(session.loaded&&session.detailSignature===signature){for(const badge of detailContent.querySelectorAll(".sbh-detail-alert[data-expires]"))if(Number(badge.dataset.expires)<=Date.now())badge.remove();if(sync)sync.textContent="Dados SportScore · "+new Date().toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Lisbon"});if(refreshButton)refreshButton.disabled=false;}else{const focus=sbCaptureDetailFocus(detailContent),tabScroll=detailContent.querySelector(".mc-tab-secondary")?.scrollLeft;session.status=showDetail(data,session.btn,active);session.detailSignature=signature;session.loaded=true;const tabs=detailContent.querySelector(".mc-tab-secondary");if(tabs&&tabScroll!==undefined)tabs.scrollLeft=tabScroll;sbRestoreDetailFocus(detailContent,focus);card.scrollTop=scroll;}
 }catch(e){
 if(detailSession!==session)return;
 if(session.loaded||session.hasPreview){if(sync)sync.textContent="Não foi possível atualizar · últimos dados mantidos";if(refreshButton)refreshButton.disabled=false;}
 else{detailTitle.textContent="Detalhes indisponíveis";detailContent.innerHTML='<div class="detail-empty"><b>Não foi possível carregar a partida.</b><p>'+esc(e.message)+'</p><button type="button" data-detail-refresh class="detail-refresh">TENTAR NOVAMENTE</button></div>';detailContent.onclick=e=>{if(e.target.closest("[data-detail-refresh]"))refreshDetail();};}
 }finally{clearTimeout(timeout);session.loading=false;if(detailSession===session)sbScheduleDetail(session);}
}
function openDetail(btn,trigger,entityPreview){
 if(detailSession)closeDetail();
 const ds={...btn.dataset},modality=ds.matchSport||"football";
 if(modality==="basketball"&&/^[a-z0-9_-]+-vs-[a-z0-9_-]+$/i.test(ds.matchId||"")&&(!ds.matchSlug||ds.matchSlug==="match"||ds.matchSlug===ds.matchId)){ds.matchSlug=ds.matchId;ds.matchId="";}
 const id=ds.matchId||"",slug=ds.matchSlug||"";
 let saved=window.SBFixtureCache?.readDetail(modality,id,slug);
 if(saved&&modality==="basketball"&&!id){
  const root=saved.data?.match||saved.data?.fixture||saved.data?.data?.match||saved.data?.data||saved.data;
  const cachedTime=matchKickoff(root||{}),wanted=ds.matchTime,dayParam=new URLSearchParams(location.search).get("date");
  if(!cachedTime||wanted&&Math.abs(Date.parse(cachedTime)-Date.parse(wanted))>6*3600000||dayParam&&lisbonDay(new Date(cachedTime))!==dayParam||!wanted&&!dayParam)saved=null;
 }
 // Prefer the newest known exact ID in this sport over a potentially
 // ambiguous team-pair slug, and never scan unrelated league calendars.
 const linkDate=new URLSearchParams(location.search).get("date");
 const sameId=g=>{const ref=sbFixtureRef(g,modality);return (id?ref.id===id:!!slug&&ref.slug===slug)&&(!ds.matchTime||matchKickoff(g)===ds.matchTime)&&(!linkDate||!!ds.matchTime||!!id||fixtureDay(g)===linkDate);};
 let match=null;
 if(!saved&&(id||slug)){
  if(sport===modality)match=lastMatches.find(sameId)||lastSidebarMatches.find(sameId)||null;
  if(!match)for(const cal of leagueCalendarCache.values())if(cal.sport===modality&&Date.now()-Number(cal.fetchedAt||0)<90000&&Array.isArray(cal.matches)){match=cal.matches.find(sameId);if(match)break;}
 }
 const requestedDate=ds.matchTime?lisbonDay(new Date(ds.matchTime)):new URLSearchParams(location.search).get("date")||date();
 const snapshot=!saved&&!match?window.SBFixtureCache?.findMatch(modality,requestedDate,id,slug):null;
 if(modality==="basketball"&&!id&&match&&!ds.matchTime)ds.matchTime=matchKickoff(match);
 if(modality==="basketball"&&!id&&snapshot?.match&&!ds.matchTime)ds.matchTime=matchKickoff(snapshot.match);
 if(modality==="basketball"&&!id&&requestedDate&&new URLSearchParams(location.search).has("date"))ds.matchDate=requestedDate;
 const usableEntity=entityPreview&&["live","upcoming","finished"].includes(statusOf(entityPreview))&&entityPreview.home&&entityPreview.away&&!/^Equipa (da casa|casa|visitante)$/i.test(String(entityPreview.home))&&!/^Equipa (da casa|casa|visitante)$/i.test(String(entityPreview.away))?entityPreview:null;
 const preview=saved?.data||((match||snapshot?.match||usableEntity)?{match:match||snapshot?.match||usableEntity}:null);
 const knownNames=ds.home&&ds.away&&!/^Equipa (da casa|casa|visitante)$/i.test(ds.home)&&!/^Equipa (da casa|casa|visitante)$/i.test(ds.away);
 const appReady=!!window.SBApp&&!!knownNames&&!preview;if(appReady)window.SBApp.setMatch(ds);
 window.SBMatchJourney?.open(ds);
 detailSession={btn:{dataset:ds},focus:trigger||btn,oldOverflow:document.body.style.overflow,loading:false,loaded:false,status:"",appReady,extra:{},pending:new Set(),contextController:new AbortController(),eventFilter:"all"};
 detailOverlay.classList.add("open");sbQueueMobileBackFilters();document.body.style.overflow="hidden";
 detailTitle.textContent="A carregar partida…";detailContent.innerHTML='<div class="detail-loading">A obter informação da partida…</div>';
 if(preview){detailSession.hasPreview=true;detailSession.status=showDetail(preview,detailSession.btn,"overview",true);const sync=detailContent.querySelector(".detail-sync-status");if(sync)sync.textContent="Últimos dados · a confirmar…";}
 detailOverlay.querySelector(".detail-card").scrollTop=0;document.getElementById("detailClose").focus();refreshDetail();
}
window.SBOpenEntityMatch=(match,sport,trigger)=>{const ref=sbFixtureRef(match,sport),btn=document.createElement("button");Object.assign(btn.dataset,{matchId:ref.id,matchSlug:ref.slug,matchSport:sport,matchTime:matchKickoff(match),home:match.home||"",away:match.away||"",homeLogo:match.home_logo||"",awayLogo:match.away_logo||"",homeSlug:match.home_slug||"",awaySlug:match.away_slug||"",score:match.home_score!=null&&match.away_score!=null?match.home_score+" : "+match.away_score:"—",competition:match.competition||"",date:match.date||match.time||""});openDetail(btn,trigger,match);};
const detailOverlay=document.getElementById("detailOverlay"),detailTitle=document.getElementById("detailTitle"),detailContent=document.getElementById("detailContent");
box.addEventListener("click",e=>{const retry=e.target.closest("[data-sb-fixture-retry]");if(retry){if(primaryLoadingKey===sbPrimarySelectionKey())return;retry.disabled=true;retry.textContent="A atualizar…";refresh(true).finally(()=>{if(retry.isConnected){retry.disabled=false;retry.textContent="Tentar novamente";}});return;}const toggle=e.target.closest(".sb-fixture-group-toggle");if(toggle){const open=toggle.getAttribute("aria-expanded")!=="true";sbFixtureGroupChoices.set(toggle.dataset.foldKey,open);sbSetFixtureGroup(toggle,open);return;}const btn=e.target.closest(".match-open");if(btn&&!btn.disabled)openDetail(btn);});
const impactSpotlight=document.getElementById("sbImpactSpotlight");if(impactSpotlight)impactSpotlight.addEventListener("click",e=>{const btn=e.target.closest(".sb-impact-match");if(btn&&!btn.disabled)openDetail(btn);});
const radarTrack=document.getElementById("liveRadarTrack");if(radarTrack)radarTrack.addEventListener("click",e=>{const btn=e.target.closest(".live-radar-card");if(btn&&!btn.disabled)openDetail(btn);});
document.getElementById("detailClose").addEventListener("click",closeDetail);
detailOverlay.addEventListener("click",e=>{if(e.target===detailOverlay)closeDetail();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&detailSession)closeDetail();});
let sbMatchSearchTimer=0;
if(searchInput)searchInput.addEventListener("input",()=>{searchTerm=searchInput.value.trim().toLocaleLowerCase("pt");clearTimeout(sbMatchSearchTimer);sbMatchSearchTimer=setTimeout(()=>render({matches:lastMatches},lastSidebarMatches),100);});
const sbMobileToolsButton=document.getElementById("sbMobileToolsToggle"),sbControlPanel=document.querySelector(".live-main-column>.sb-clean-controls");
const sbMobileLeagueButton=document.getElementById("sbMobileLeagueToggle"),sbMobileLeagueAside=document.getElementById("sbLeaguePanel"),sbMobileLeagueMedia=window.matchMedia("(max-width:850px)");
const sbMatchdayUtilities=document.getElementById("sbMatchdayUtilities"),sbDesktopToolsSlot=document.getElementById("sbDesktopToolsSlot"),sbGamesMore=document.getElementById("sbGamesMoreFilters");
function sbMobileSetToolsOpen(open){if(!sbMobileToolsButton)return;sbMobileToolsButton.setAttribute("aria-expanded",String(open));sbControlPanel?.classList.toggle("sb-mobile-tools-open",open);if(sbGamesMore)sbGamesMore.hidden=!open;if(open&&sbMobileLeagueMedia.matches)sbMobileSetLeagueOpen(false);}
function sbMobileSetLeagueOpen(open){if(!sbMobileLeagueAside||!sbMobileLeagueButton)return;sbMobileLeagueAside.classList.toggle("sb-mobile-leagues-open",open);sbMobileLeagueButton.setAttribute("aria-expanded",String(open));if(open&&sbMobileLeagueMedia.matches)sbMobileSetToolsOpen(false);}
function sbPlaceMatchdayTools(){
 if(!sbMatchdayUtilities||!sbDesktopToolsSlot||!sbMobileToolsButton||!sbMobileLeagueButton||!sbMobileLeagueAside)return;
 if(sbMobileLeagueMedia.matches){
  sbMatchdayUtilities.append(sbMobileLeagueButton,sbMobileToolsButton);
  sbMatchdayUtilities.hidden=false;sbMobileLeagueAside.classList.add("sb-utilities-mounted");sbDesktopToolsSlot.hidden=true;
 }else{
  sbMobileLeagueAside.prepend(sbMobileLeagueButton);sbDesktopToolsSlot.append(sbMobileToolsButton);
  sbDesktopToolsSlot.hidden=false;sbMatchdayUtilities.hidden=true;sbMobileLeagueAside.classList.remove("sb-utilities-mounted");sbMobileSetLeagueOpen(false);
 }
}
sbPlaceMatchdayTools();if(sbMobileLeagueMedia.addEventListener)sbMobileLeagueMedia.addEventListener("change",sbPlaceMatchdayTools);else sbMobileLeagueMedia.addListener(sbPlaceMatchdayTools);
if(sbMobileToolsButton)sbMobileToolsButton.addEventListener("click",()=>sbMobileSetToolsOpen(sbMobileToolsButton.getAttribute("aria-expanded")!=="true"));
if(sbMobileLeagueButton)sbMobileLeagueButton.addEventListener("click",()=>sbMobileSetLeagueOpen(sbMobileLeagueButton.getAttribute("aria-expanded")!=="true"));
const sbMobileJumpMedia=window.matchMedia("(max-width:720px)"),sbMobileJumpGames=document.getElementById("sbMobileJumpGames"),sbMobileBackFilters=document.getElementById("sbMobileBackFilters");
function sbMobileHeaderOffset(){const header=document.querySelector("body>header");return Math.max(0,header?.getBoundingClientRect().bottom||0)+9;}
function sbMobileScrollTo(target,focus){if(!target||!sbMobileJumpMedia.matches)return;focus?.focus({preventScroll:true});const top=Math.max(0,window.scrollY+target.getBoundingClientRect().top-sbMobileHeaderOffset());window.scrollTo({top,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});}
if(sbMobileJumpGames)sbMobileJumpGames.addEventListener("click",()=>sbMobileScrollTo(title.closest(".panel-head"),title));
if(sbMobileBackFilters)sbMobileBackFilters.addEventListener("click",()=>sbMobileScrollTo(sbMatchdayUtilities?.hidden?sbMobileLeagueAside:sbMatchdayUtilities,sbMobileLeagueButton));
let sbMobileJumpFrame=0;
function sbUpdateMobileBackFilters(){sbMobileJumpFrame=0;if(!sbMobileBackFilters)return;const panel=title.closest(".panel-head");const show=sbMobileJumpMedia.matches&&!!panel&&panel.getBoundingClientRect().bottom<sbMobileHeaderOffset()-90&&!detailOverlay.classList.contains("open");sbMobileBackFilters.hidden=!show;}
function sbQueueMobileBackFilters(){if(!sbMobileJumpFrame)sbMobileJumpFrame=requestAnimationFrame(sbUpdateMobileBackFilters);}
window.addEventListener("scroll",sbQueueMobileBackFilters,{passive:true});window.addEventListener("resize",sbQueueMobileBackFilters,{passive:true});sbQueueMobileBackFilters();
function selectLeague(key){const reloadNeeded=!!key&&!datePinned&&status!=="all";const sample=key&&fixtureIndexCache?.sampleByKey.get(key);if(sample)key=fixtureIndexCache.info(sample).canonical;if(competitionFilter!==key){leagueHubTab="fixtures";leagueDateFilter="";}competitionFilter=key;leagueBrowse=!!key&&!datePinned;if(sbMobileLeagueMedia.matches&&sbMobileLeagueAside?.classList.contains("sb-mobile-leagues-open")){sbMobileSetLeagueOpen(false);sbMobileLeagueButton.focus({preventScroll:true});}if(key&&!datePinned){status="all";document.querySelectorAll("[data-status]").forEach(b=>b.classList.toggle("active",b.dataset.status==="all"));try{localStorage.setItem("sb_sidebar_mode","all");}catch(e){}}title.textContent=sports[sport]+" · "+states[status];render({matches:lastMatches},lastSidebarMatches);if(reloadNeeded||!lastMatches.length)refresh();else sbRecoverLeagueDay();}
if(competitionSelect)competitionSelect.addEventListener("change",()=>selectLeague(competitionSelect.value));const leagueSidebar=document.getElementById("liveLeagueSidebar");
const topModeTiles=document.getElementById("liveModeTiles");
if(topModeTiles)topModeTiles.addEventListener("click",e=>{const btn=e.target.closest("[data-mode]");if(!btn)return;const mode=btn.dataset.mode||"all";sbLeagueScopes.set(sport,"all");try{localStorage.setItem("sb_sidebar_mode",mode);}catch(err){}render({matches:lastMatches},lastSidebarMatches);});
document.querySelectorAll("[data-header-mode]").forEach(link=>link.addEventListener("click",()=>{const mode=link.dataset.headerMode||"all";sbLeagueScopes.set(sport,"all");try{localStorage.setItem("sb_sidebar_mode",mode);}catch(err){}render({matches:lastMatches},lastSidebarMatches);}));
if(leagueSidebar)leagueSidebar.addEventListener("click",e=>{
 const scopeButton=e.target.closest("button[data-league-scope]");
 if(scopeButton){const search=document.getElementById("liveLeagueSearch");if(search)search.value="";sbLeagueScopes.set(sport,scopeButton.dataset.leagueScope||"all");sbApplyLeagueSearch(leagueSidebar,"");const scroller=leagueSidebar.querySelector(".sbx-league-groups");if(scroller)scroller.scrollTop=0;return;}

 const groupButton=e.target.closest("[data-league-group]");
 if(groupButton){const search=document.getElementById("liveLeagueSearch"),open=groupButton.getAttribute("aria-expanded")!=="true";if(search?.value.trim()){const group=groupButton.closest(".sbx-league-group");groupButton.setAttribute("aria-expanded",String(open));group.querySelector(".sbx-group-body").hidden=!open;group.classList.toggle("is-open",open);return;}sbLeagueGroupState.set(groupButton.dataset.leagueGroup,open);sbApplyLeagueSearch(leagueSidebar,"");return;}

 const modeButton=e.target.closest("button[data-sidebar-mode]");
 if(modeButton){leagueBrowse=false;sbLeagueScopes.set(sport,"all");try{localStorage.setItem("sb_sidebar_mode",modeButton.dataset.sidebarMode||"all");}catch(err){}render({matches:lastMatches},lastSidebarMatches);sbApplyLeagueSearch(leagueSidebar,document.getElementById("liveLeagueSearch")?.value||"");return;}
 const save=e.target.closest("[data-save-league]");
 if(save){const key=save.dataset.saveLeague||"";if(window.SBLeagueFavorites)sbToggleFavoriteLeague(key);else{let saved;try{saved=new Set(JSON.parse(localStorage.getItem("sb_favorite_leagues")||"[]"));}catch{saved=new Set();}if(saved.has(key))saved.delete(key);else saved.add(key);try{localStorage.setItem("sb_favorite_leagues",JSON.stringify([...saved]));}catch{}render({matches:lastMatches},lastSidebarMatches);}return;}
 const btn=e.target.closest("[data-league-filter]");if(!btn)return;selectLeague(btn.dataset.leagueFilter||"");
});
document.getElementById("sbLeagueShortcuts")?.addEventListener("click",e=>{
 const chip=e.target.closest("[data-sb-league-shortcut]");
 if(chip){selectLeague(chip.dataset.sbLeagueShortcut);return;}
 if(e.target.closest("[data-sb-league-manage]")){
  competitionFilter="";leagueBrowse=false;leagueHubTab="fixtures";leagueDateFilter="";sbLeagueScopes.set(sport,"all");
  try{localStorage.setItem("sb_sidebar_mode","favorites");}catch{}
  const search=document.getElementById("liveLeagueSearch");if(search)search.value="";
  render({matches:lastMatches},lastSidebarMatches);
  if(sbMobileLeagueMedia.matches){sbMobileSetLeagueOpen(true);sbMobileScrollTo(sbMobileLeagueAside,sbMobileLeagueButton);}else{sbMobileLeagueAside?.scrollIntoView({block:"nearest",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});}
 }
});
const leagueSearchInput=document.getElementById("liveLeagueSearch");if(leagueSearchInput)leagueSearchInput.addEventListener("input",()=>{sbApplyLeagueSearch(leagueSidebar,leagueSearchInput.value);const scroll=leagueSidebar?.querySelector(".sbx-league-groups");if(scroll)scroll.scrollTop=0;});
const sbLeagueClear=document.getElementById("liveLeagueSearchClear");if(sbLeagueClear)sbLeagueClear.addEventListener("click",()=>{if(leagueSearchInput){leagueSearchInput.value="";sbApplyLeagueSearch(leagueSidebar,"");leagueSearchInput.focus();}});
const allLeagueButton=document.querySelector('[data-league-filter=""]');
if(allLeagueButton)allLeagueButton.addEventListener("click",()=>{selectLeague("");refresh();});

const competitionRail=document.getElementById("liveCompetitionRail");
if(competitionRail)competitionRail.addEventListener("click",e=>{const chip=e.target.closest("[data-comp-filter]");if(!chip)return;selectLeague(chip.dataset.compFilter||"");if(!competitionFilter)refresh();});
if(clearFilters)clearFilters.addEventListener("click",()=>{searchTerm="";competitionFilter="";leagueBrowse=false;if(searchInput)searchInput.value="";if(competitionSelect)competitionSelect.value="";render({matches:lastMatches},lastSidebarMatches);});
// Only live/today views need a frequent full fixture refresh. Historical and
// future dates are still refreshed on demand and after returning to the list.
function sbPrimaryRefreshDelay(selectedDay,today,st,record){if(selectedDay!==today)return record?.partial&&!record?.sourceLimited?60000:record?.sourceLimited?180000:300000;if(record?.partial&&!record?.sourceLimited)return st==="live"?10000:20000;return st==="live"?10000:st==="all"?59000:89000;}
function sbPrimarySelectionKey(){return [sport,status,date()].join("|");}
function sbDuePrimary(){return activePrimaryKey!==sbPrimarySelectionKey()||Date.now()-lastPrimaryStarted>=sbPrimaryRefreshDelay(date(),lisbonDay(new Date()),status,primaryFixtureCache.get(activePrimaryKey));}
function sbResumeMatchday(){if(detailSession||document.hidden||navigator.onLine===false||primaryLoadingKey===sbPrimarySelectionKey())return;if(sbDuePrimary()||!primaryFixtureCache.has(activePrimaryKey)){load();return;}const r=primaryFixtureCache.get(activePrimaryKey),d=date(),today=lisbonDay(new Date()),hour=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",hourCycle:"h23"}).format(new Date(d+"T00:00:00Z")),from=hour==="01"?addDaysISO(d,-1):d;sbRecoverLeagueDay(r,loadGeneration);sbRefreshPriority(sport,status,from,d,loadGeneration,r);sbRefreshCatalogue(sport,today,loadGeneration,r);}
function refresh(force=false){if(!timer)timer=setInterval(()=>{if(document.hidden||detailSession||navigator.onLine===false)return;if(sbDuePrimary())load();else if(!navigator.connection?.saveData)sbPulseLiveFixtures();},10000);return detailSession?Promise.resolve():load(force);}
document.addEventListener("visibilitychange",()=>{if(document.hidden){clearTimeout(detailTimer);detailTimer=null;return;}tickLiveClocks();if(detailSession)sbResumeDetail();else sbResumeMatchday();});
window.addEventListener("offline",()=>{clearTimeout(detailTimer);detailTimer=null;});
window.addEventListener("online",()=>{if(detailSession)sbResumeDetail();else sbResumeMatchday();});
window.addEventListener("pageshow",e=>{if(e.persisted&&!document.hidden){if(detailSession)sbResumeDetail();else sbResumeMatchday();}});
const refreshButton=document.getElementById("refreshLiveButton");
if(refreshButton)refreshButton.addEventListener("click",async()=>{if(refreshButton.classList.contains("is-refreshing"))return;refreshButton.classList.add("is-refreshing");refreshButton.setAttribute("aria-busy","true");try{await refresh(true);}finally{refreshButton.classList.remove("is-refreshing");refreshButton.removeAttribute("aria-busy");}});
setInterval(tickLiveClocks,10000);
// Preserve the exact date for shared links and custom-date selections.
const sbCalendarInput=document.getElementById("sbCalendarDate"),sbCalendarShareButton=document.getElementById("sbCalendarShare"),sbCalendarFeedback=document.getElementById("sbCalendarFeedback"),sbCalendarShareLink=document.getElementById("sbCalendarShareLink");
const sbCalendar=window.SBCalendarState;
function sbCalendarDisplayOffset(){return sbPinnedCalendarDate?Math.round((Date.parse(sbPinnedCalendarDate+"T12:00:00Z")-Date.parse(lisbonDay(new Date())+"T12:00:00Z"))/86400000):day;}
function sbSyncCalendarControls(){
 const today=lisbonDay(new Date()),delta=sbCalendarDisplayOffset();
 if(sbCalendarInput){const min=addDaysISO(today,-30),max=addDaysISO(today,30),selected=date();if(sbCalendarInput.min!==min)sbCalendarInput.min=min;if(sbCalendarInput.max!==max)sbCalendarInput.max=max;if(sbCalendarInput.value!==selected)sbCalendarInput.value=selected;}
 document.querySelectorAll("[data-day]").forEach(b=>{const on=Number(b.dataset.day)===delta;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));});
}
function sbCalendarMessage(message,link=""){
 if(sbCalendarFeedback){sbCalendarFeedback.hidden=!message;sbCalendarFeedback.textContent=message;}
 if(sbCalendarShareLink){sbCalendarShareLink.hidden=!link;sbCalendarShareLink.value=link;if(link){sbCalendarShareLink.focus();sbCalendarShareLink.select();}}
}
function sbSaveCalendarSelection(){sbCalendarMessage("");sbCalendar?.sync(sport,status,date());}
async function sbShareCalendar(){
 const path=sbCalendar?.link(sport,status,date());if(!path)return;
 const url=new URL(path,location.origin).href,title=(sport==="basketball"?"Basquetebol":"Futebol")+" · "+fixtureDayName(date())+" | SUPER BETS";
 const originalKey=sbPrimarySelectionKey();
 if(typeof navigator.share==="function"){try{await navigator.share({title,url});return;}catch(error){if(error?.name==="AbortError")return;}}
 if(originalKey!==sbPrimarySelectionKey())return;
 try{await navigator.clipboard.writeText(url);if(originalKey===sbPrimarySelectionKey())sbCalendarMessage("Link copiado.");}
 catch{if(originalKey===sbPrimarySelectionKey())sbCalendarMessage("Seleciona e copia o link.",url);}
}
function sbSelectCalendarDate(value){
 const today=lisbonDay(new Date());
 if(!sbCalendar?.validDate(value,today)){sbSyncCalendarControls();sbCalendarMessage("Escolhe uma data até 30 dias antes ou depois de hoje.");return;}
 sbPinnedCalendarDate=value;datePinned=true;leagueBrowse=false;leagueHubTab="fixtures";leagueDateFilter="";
 try{localStorage.setItem("sb_sidebar_mode","all");}catch{}
 sbSyncCalendarControls();sbSaveCalendarSelection();label.textContent="A carregar jogos desta data…";refresh();
}
sbCalendarInput?.addEventListener("change",()=>sbSelectCalendarDate(sbCalendarInput.value));
sbCalendarShareButton?.addEventListener("click",sbShareCalendar);
document.querySelectorAll("[data-sport]").forEach(b=>b.addEventListener("click",()=>{sbCalendar?.rememberSport(b.dataset.sport);if(sport===b.dataset.sport)return;sport=b.dataset.sport;competitionFilter="";leagueBrowse=false;leagueHubTab="fixtures";lastMatches=[];lastSidebarMatches=[];lastPaintedCatalogue=null;sbCatalogueLabel(false);document.querySelectorAll("[data-sport]").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",String(x===b));});sbSaveCalendarSelection();refresh();}));
document.querySelectorAll("[data-status]").forEach(b=>b.addEventListener("click",()=>{status=b.dataset.status;leagueBrowse=false;leagueHubTab="fixtures";leagueDateFilter="";try{localStorage.setItem("sb_sidebar_mode","all");}catch(e){}document.querySelectorAll("[data-status]").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",String(x===b));});sbSaveCalendarSelection();refresh();}));
document.querySelectorAll("[data-day]").forEach(b=>b.addEventListener("click",()=>{day=Number(b.dataset.day);sbPinnedCalendarDate="";datePinned=true;leagueBrowse=false;leagueHubTab="fixtures";leagueDateFilter="";try{localStorage.setItem("sb_sidebar_mode","all");}catch(e){}sbSyncCalendarControls();sbSaveCalendarSelection();label.textContent="A carregar jogos desta data…";refresh();}));
// Honor public calendar deep links before starting the first fixture request.
const sbCalendarParams=new URLSearchParams(location.search),sbRequestedDate=sbCalendarParams.get("date"),sbRequestedStatus=sbCalendarParams.get("status"),sbTodayDate=lisbonDay(new Date());
sport=sbCalendar?.initialSport()||(sbCalendarParams.get("sport")==="basketball"?"basketball":"football");
document.querySelectorAll("[data-sport]").forEach(b=>{const on=b.dataset.sport===sport;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));});
if(sbCalendar?.validDate(sbRequestedDate,sbTodayDate)){sbPinnedCalendarDate=sbRequestedDate;datePinned=true;}
else if(sbRequestedDate&&!sbCalendarParams.has("match"))sbCalendarMessage("A data do link está fora do calendário disponível. A mostrar hoje.");
if(["all","live","upcoming","finished"].includes(sbRequestedStatus)){status=sbRequestedStatus;document.querySelectorAll("[data-status]").forEach(b=>{const on=b.dataset.status===status;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));});}
sbSyncCalendarControls();
const sbRequestedLeague=sbCalendarParams.get("league"),sbRequestedLeagueView=sbCalendarParams.get("leagueview");
if(sbRequestedLeague&&(window.SBLeagueFavorites?.get(sport,sbRequestedLeague)||sport==="football"&&mainLeagueDefinitions.some(e=>e.key===sbRequestedLeague))){
 competitionFilter=sbRequestedLeague;leagueBrowse=!datePinned;
 if(!datePinned){status="all";document.querySelectorAll("[data-status]").forEach(b=>{const on=b.dataset.status==="all";b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));});}
 try{localStorage.setItem("sb_sidebar_mode","all");}catch{}
}else if(sbRequestedLeagueView==="favorites"){try{localStorage.setItem("sb_sidebar_mode","favorites");}catch{}}
window.SBHubBridge={render:()=>render({matches:lastMatches},lastSidebarMatches),league:key=>selectLeague(key),setMine(on){hubMine=!!on;if(on){searchTerm="";if(searchInput)searchInput.value="";try{localStorage.setItem("sb_sidebar_mode","all");}catch{}selectLeague("");}else render({matches:lastMatches},lastSidebarMatches);},focus(on){if(on&&hubFocusPrevious===null){hubFocusPrevious=status;document.querySelector('[data-status="live"]')?.click();}else if(!on&&hubFocusPrevious!==null){const old=hubFocusPrevious;hubFocusPrevious=null;document.querySelector('[data-status="'+old+'"]')?.click();}}};
window.SBHub?.openInitialMatch?.();
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{const session=detailSession;if(session&&!session.appReady&&session.hasPreview&&window.SBApp){window.SBApp.setMatch(session.btn.dataset);session.appReady=true;}},{once:true});
else if(document.readyState==="interactive")document.addEventListener("DOMContentLoaded",()=>{const session=detailSession;if(session&&!session.appReady&&session.hasPreview&&window.SBApp){window.SBApp.setMatch(session.btn.dataset);session.appReady=true;}},{once:true});
refresh();
setTimeout(()=>{if("requestIdleCallback" in window)requestIdleCallback(prefetchEuroCalendars,{timeout:8000});else prefetchEuroCalendars();},20000);
setInterval(prefetchEuroCalendars,180000);
})();
