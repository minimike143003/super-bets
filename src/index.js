const NEWS_QUERIES = {
  all: "desporto Portugal futebol basquetebol ténis notícias",
  football: "futebol português Liga Portugal notícias",
  transfers: "mercado de transferências futebol Portugal futebol europeu contratações empréstimos",
  basketball: "basquetebol Portugal NBA EuroLeague Liga Betclic notícias",
  tennis: "ténis Portugal ATP WTA Nuno Borges Francisco Cabral notícias",
  formula1: "Fórmula 1 F1 notícias Portugal",
  other: "andebol voleibol ciclismo atletismo rugby Portugal notícias"
};

const ALLOWED = new Set(Object.keys(NEWS_QUERIES));
const REFRESH_AFTER_MS = 120000;
const NEWS_CACHE_SECONDS = 86400;
const NEWS_FEED_FRESH_MS = 120000;
const NEWS_FEED_TIMEOUT_MS = 4200;
// UEFA competition matchday dates, 2026/27 (official calendars).
// Only query the data provider on relevant dates; outside this season, use the normal rolling scan.
// Sources: uefa.com/uefachampionsleague, /uefaeuropaleague and /uefaconferenceleague season calendar articles.
const UEFA_MATCHDAYS_2026_27 = {
  "uefa-champions-league": ["2026-09-08","2026-09-09","2026-09-10","2026-10-13","2026-10-14","2026-10-20","2026-10-21","2026-11-03","2026-11-04","2026-11-24","2026-11-25","2026-12-08","2026-12-09","2027-01-19","2027-01-20","2027-01-27","2027-02-16","2027-02-17","2027-02-23","2027-02-24","2027-03-09","2027-03-10","2027-03-16","2027-03-17","2027-04-06","2027-04-07","2027-04-13","2027-04-14","2027-04-27","2027-04-28","2027-05-04","2027-05-05","2027-06-05"],
  "uefa-europa-league": ["2026-09-16","2026-09-17","2026-10-15","2026-10-22","2026-11-05","2026-11-26","2026-12-10","2027-01-21","2027-01-28","2027-02-18","2027-02-25","2027-03-11","2027-03-18","2027-04-08","2027-04-15","2027-04-29","2027-05-06","2027-05-26"],
  "uefa-europa-conference-league": ["2026-10-15","2026-10-22","2026-11-05","2026-11-26","2026-12-10","2026-12-17","2027-02-18","2027-02-25","2027-03-11","2027-03-18","2027-04-08","2027-04-15","2027-04-29","2027-05-06","2027-06-02"]
};
function leagueCalendarPlan(sport,slug,today){
 const european=sport==="football"&&/^uefa-(champions-league|europa-league|europa-conference-league|conference-league)$/.test(slug);
 const base=Date.parse(today+"T00:00:00Z");
 const iso=n=>new Date(base+n*86400000).toISOString().slice(0,10);
 const start=european?-28:-10,end=european?70:21,from=iso(start),to=iso(end);
 const official=UEFA_MATCHDAYS_2026_27[slug==="uefa-conference-league"?"uefa-europa-conference-league":slug];
 // During the published league/knockout phase, matchdays replace a scan of 42 unrelated midweek dates.
 if(european&&official&&from>="2026-09-01"&&to<="2027-06-30"){
   const conference=slug.includes("conference"),draw=conference?"2027-01-15":"2027-01-29";
   // Before the knockout draw, the play-off pairings have not been allocated.
   const confirmedTo=today<draw?"2027-01-28":to;
   const dates=official.filter(d=>d>=from&&d<=to&&d<=confirmedTo);
   // Fetch the nearest future matchdays first so the upcoming count is prioritised.
   dates.sort((a,b)=>(a<today)-(b<today)||a.localeCompare(b));
   return {dates,from,to,european,targeted:true};
 }
 const dates=[];for(let i=start;i<=end;i++){const d=new Date(base+i*86400000);if(european&&![2,3,4].includes(d.getUTCDay()))continue;dates.push(d.toISOString().slice(0,10));}
 return {dates,from,to,european,targeted:false};
}
// Each date can use a cache read, provider request, one bounded retry and
// cache write. Eight dates + shared cache calls leaves headroom on Free (50).
const LEAGUE_CALENDAR_PART_SIZE=8,LEAGUE_CALENDAR_VERSION=6;
function leagueCalendarParts(plan,today){
 const future=plan.dates.filter(d=>d>=today).sort(),past=plan.dates.filter(d=>d<today).sort().reverse(),ordered=[];
 while(future.length||past.length){if(future.length)ordered.push(future.shift());if(future.length)ordered.push(future.shift());if(past.length)ordered.push(past.shift());}
 const parts=[];for(let i=0;i<ordered.length;i+=LEAGUE_CALENDAR_PART_SIZE)parts.push(ordered.slice(i,i+LEAGUE_CALENDAR_PART_SIZE));
 return parts.length?parts:[[]];
}
const leagueDayPending=new Map();



function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=180, stale-while-revalidate=300",
      ...extraHeaders
    }
  });
}


/* Public CC0 career data. Exact name + corroborating club or birth date; never
   merge a similarly named player or infer a fee/transfer from team membership. */
const wdClean=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const wdClub=v=>wdClean(v).replace(/\b(?:f c|f c c|fc|cf|sc|afc|ac|football club|futebol clube)\b/g,"").replace(/\s+/g," ").trim();
const wdQ=v=>/^Q[1-9]\d{0,14}$/.test(v||"");
const wdV=c=>c?.datavalue?.value;
const wdClaims=(e,p)=>(e?.claims?.[p]||[]).filter(c=>c.rank!=="deprecated"&&c.mainsnak?.snaktype==="value");
const wdNames=e=>[...Object.values(e?.labels||{}).map(x=>x.value),...Object.values(e?.aliases||{}).flat().map(x=>x.value)].filter(Boolean);
const wdLabel=e=>e?.labels?.pt?.value||e?.labels?.en?.value||wdNames(e)[0]||"";
const wdTime=x=>{if(!x?.time||!/^\+\d{4}-/.test(x.time))return null;const t=x.time.slice(1,11);return {year:t.slice(0,4),label:x.precision>=11?t:x.precision===10?t.slice(0,7):t.slice(0,4)};};
const wdQual=(c,p)=>wdV(c.qualifiers?.[p]?.[0]);
const wdCount=x=>{if(x?.amount==null)return null;const v=Number(x.amount);return Number.isSafeInteger(v)&&v>=0?v:null;};
async function wdApi(params){
 const u=new URL("https://www.wikidata.org/w/api.php");
 for(const [k,v] of Object.entries({format:"json",formatversion:"2",maxlag:"5",...params}))u.searchParams.set(k,v);
 const res=await fetch(u,{headers:{Accept:"application/json","User-Agent":"SuperBetsCareer/1.0 (https://super-bets.minimike143003.workers.dev/)"},signal:AbortSignal.timeout(4500)});
 if(!res.ok)throw Error("Wikidata indisponível");
 const d=await res.json();if(d.error)throw Error("Wikidata indisponível");return d;
}
async function wdEntities(ids,props){
 if(!ids.length)return {};
 const d=await wdApi({action:"wbgetentities",ids:ids.join("|"),props,languages:"pt|en",languagefallback:"1"});
 return d.entities||{};
}
async function wdCareer(name,club,birth,sport="football"){
 const basketball=sport==="basketball",sportId=basketball?"Q5372":"Q2736",occupationId=basketball?"Q3665646":"Q937857";
 const search=await wdApi({action:"wbsearchentities",search:name,language:"en",uselang:"en",type:"item",limit:"8"});
 const ids=[...new Set((search.search||[]).map(x=>x.id).filter(wdQ))];
 if(!ids.length)return {status:"unmatched",rows:[]};
 const candidates=Object.values(await wdEntities(ids,"labels|aliases|claims")).filter(e=>wdNames(e).some(n=>wdClean(n)===wdClean(name))&&wdClaims(e,"P31").some(c=>wdV(c.mainsnak)?.id==="Q5")&&(wdClaims(e,"P641").some(c=>wdV(c.mainsnak)?.id===sportId)||wdClaims(e,"P106").some(c=>wdV(c.mainsnak)?.id===occupationId)));
 const teams=[...new Set(candidates.flatMap(e=>wdClaims(e,"P54").map(c=>wdV(c.mainsnak)?.id)).filter(wdQ))];
 if(teams.length>50)return {status:"unmatched",rows:[]};
 const labels=await wdEntities(teams,"labels|aliases|descriptions|claims");
 const matched=candidates.filter(e=>{
  const births=wdClaims(e,"P569").map(c=>wdTime(wdV(c.mainsnak))?.label);
  if(birth&&births.length)return births.includes(birth);
  const target=wdClub(club);return !!target&&wdClaims(e,"P54").some(c=>wdNames(labels[wdV(c.mainsnak)?.id]).some(n=>wdClub(n)===target));
 });
 if(matched.length!==1)return {status:"unmatched",rows:[]};
 const player=matched[0],rows=[],seen=new Set();
 for(const c of wdClaims(player,"P54")){
  const id=wdV(c.mainsnak)?.id,team=labels[id],label=wdLabel(team);
  if(!label)continue;
  const start=wdTime(wdQual(c,"P580")),end=wdTime(wdQual(c,"P582"));
  if(!start&&!end)continue;
  const key=id+"|"+(start?.label||"")+"|"+(end?.label||"");if(seen.has(key))continue;seen.add(key);
  const classification=[...Object.values(team?.descriptions||{}).map(v=>v.value),...wdNames(team)].join(" ");
  const national=/national (?:association )?(?:football|soccer|basketball|under|men|women)|national team|sele[cç][aã]o|equipa nacional/i.test(classification);
  const matches=wdCount(wdQual(c,"P1350")),goals=basketball?null:wdCount(wdQual(c,"P1351"));
  const image=wdClaims(team,national?"P41":"P154").map(x=>wdV(x.mainsnak)).find(x=>typeof x==="string"&&x.length<250)||"";
  const short=wdClaims(team,"P1813").map(x=>wdV(x.mainsnak)).find(x=>x?.language==="pt")?.text||wdClaims(team,"P1813").map(x=>wdV(x.mainsnak)).find(x=>x?.language==="en")?.text||"";
  const uefaId=wdClaims(team,"P7361").map(x=>wdV(x.mainsnak)).find(x=>/^[1-9]\d{0,6}$/.test(String(x)))||"";
  const espnId=wdClaims(team,"P13590").map(x=>wdV(x.mainsnak)).find(x=>/^[1-9]\d{0,8}$/.test(String(x)))||"";
  const countryId=national?wdClaims(team,"P17").map(x=>wdV(x.mainsnak)?.id).find(wdQ)||"":"";
  const loan=(c.qualifiers?.P1642||[]).some(q=>wdV(q)?.id==="Q2914547");
  const current=!national&&!end&&!!wdClub(club)&&wdNames(team).some(n=>wdClub(n)===wdClub(club));
  rows.push({team:label,teamId:id,short,image,uefaId,espnId,countryId,start,end,matches,goals,national,loan,current,asOf:wdTime(wdQual(c,"P585"))});
 }
 // Country flags for national squads if their own image is missing.
 const countries=[...new Set(rows.filter(r=>r.national&&!r.image&&r.countryId).map(r=>r.countryId))];
 if(countries.length){try{const data=await wdEntities(countries,"claims");for(const r of rows){const country=data[r.countryId];if(!r.image&&r.national&&country)r.image=wdClaims(country,"P41").map(x=>wdV(x.mainsnak)).find(x=>typeof x==="string"&&x.length<250)||"";}}catch{}}
 rows.sort((a,b)=>Number(b.current)-Number(a.current)||(b.end?.label||b.start?.label||"").localeCompare(a.end?.label||a.start?.label||"")||(b.start?.label||"").localeCompare(a.start?.label||""));
 return {status:rows.length?"ok":"empty",source:"Wikidata",id:player.id,rows};
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'");
}

function readTag(xml, tag) {
  const match = xml.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag + ">", "i"));
  return match ? decodeEntities(match[1]).trim() : "";
}

function plainText(value, maxLength = 220) {
  return decodeEntities(value)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function newsPublisher(link, supplied) {
  try {
    const host=new URL(link).hostname.toLowerCase().replace(/^www\./,"");
    if(host==="abola.pt"||host.endsWith(".abola.pt"))return "A Bola";
    if(host==="record.pt"||host.endsWith(".record.pt"))return "Record";
    if(host==="maisfutebol.iol.pt")return "Maisfutebol";
    if(host==="rtp.pt"||host.endsWith(".rtp.pt"))return "RTP";
  }catch{}
  return supplied||"Google Notícias";
}
function sportNewsEditorialScope(item) {
  let path="";try{path=new URL(item.link).pathname.toLowerCase();}catch{return false;}
  // General-interest publisher sections are not sports coverage. Mixed multimedia
  // sections need a positive sports signal rather than the publisher name alone.
  if(/(?:^|\/)(?:mundo|politica|política|sociedade|economia|fora-de-campo|actualidade|atualidade)(?:\/|$)/i.test(path))return false;
  if(!/(?:^|\/)(?:multimedia|multimédia|videos|vídeos|fotogalerias)(?:\/|$)/i.test(path))return true;
  if(/(?:^|\/)(?:futebol|modalidades|basquetebol|tenis|ténis|andebol|automobilismo|formula-1|futsal|ciclismo|atletismo)(?:\/|$)/i.test(path))return true;
  const text=String(item.title||"")+" "+String(item.summary||"");
  return /desport|futebol|futebolista|\bgolos?\b|\bgol[oa]s?\b|\bbenfica\b|\bsporting\b|\bfc porto\b|liga portugal|premier league|champions league|liga dos campeões|basquetebol|basketball|\bnba\b|euroliga|t[eé]nis|tenistas?|\batp\b|\bwta\b|andebol|voleibol|ciclismo|atletismo|futsal|rugby|surf|nata[cç][aã]o|motogp|f[oó]rmula\s*1|\bf1\b|grande pr[eé]mio|ol[ií]mpic/i.test(text);
}
function editorialNews(item) {
  let path="";try{path=new URL(item.link).pathname.toLowerCase();}catch{return false;}
  return sportNewsEditorialScope(item) && !/(?:^|\/)(?:whatsapp|newsletter|publicidade|subscrever|google-search|promocoes)(?:\/|$)/i.test(path)
    && !/(?:\bno whatsapp\b.*\b(?:essencial|notícias|aqui)\b|está cansado que o google lhe mostre notícias|subscrev[ae].*newsletter)/i.test(item.title);
}
function decodeNewsFeed(bytes) {
  const view=new Uint8Array(bytes),utf8=new TextDecoder("utf-8").decode(view);
  if(!utf8.includes("\uFFFD"))return utf8;
  // Some Portuguese publisher feeds still use Windows-1252/ISO-8859-1.
  const xmlEncoding=utf8.slice(0,200).match(/encoding=["']([^"']+)/i)?.[1]?.toLowerCase()||"";
  if(xmlEncoding.includes("utf-8")||xmlEncoding.includes("utf8"))return utf8;
  try{return new TextDecoder("windows-1252").decode(view);}catch{}
  const controls="€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
  return Array.from(view,b=>b>=128&&b<=159?controls[b-128]:String.fromCharCode(b)).join("");
}
function parseFeed(xml) {
  const blocks = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  const items = [];
  for (const block of blocks) {
    const title = plainText(readTag(block, "title"), 180);
    const description = readTag(block, "description");
    const contentEncoded = readTag(block, "content:encoded");
    const link = readTag(block, "link");
    const pubDate = readTag(block, "pubDate");
    const source = plainText(readTag(block, "source"), 80) || "Google Notícias";

    // Try common RSS image locations before falling back to an article preview.
    const imageCandidates = [
      description.match(/<img[^>]+(?:src|data-src)=["']([^"']+)["']/i)?.[1],
      contentEncoded.match(/<img[^>]+(?:src|data-src)=["']([^"']+)["']/i)?.[1],
      block.match(/<(?:media:content|media:thumbnail)[^>]+url=["']([^"']+)["']/i)?.[1],
      block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*(?:type=["']image\/[^"']+["'])?/i)?.[1]
    ].filter(Boolean);
    let image = "";
    for (const candidateUrl of imageCandidates) {
      try {
        const candidate = new URL(decodeEntities(candidateUrl));
        if (candidate.protocol === "https:") {
          image = candidate.href;
          break;
        }
      } catch (_) {}
    }
    let safeLink = "";
    try {
      const candidate = new URL(link);
      if (candidate.protocol === "https:") safeLink = candidate.href;
    } catch (_) {}
    if (!title || !safeLink) continue;
    const parsedDate = new Date(pubDate);
    items.push({
      title,
      summary: plainText(description, 180),
      image,
      source: newsPublisher(safeLink, source),
      publishedAt: Number.isNaN(parsedDate.getTime()) ? null : parsedDate.toISOString(),
      date: Number.isNaN(parsedDate.getTime())
        ? "Recente"
        : parsedDate.toLocaleString("pt-PT", {
            day: "2-digit", month: "2-digit",
            hour: "2-digit", minute: "2-digit",
            timeZone: "Europe/Lisbon"
          }),
      link: safeLink
    });
    if (items.length >= 100) break;
  }
  return [...new Map(items.map(item => [item.link, item])).values()];
}

// Public, shared RSS snapshots are reused across news categories. Never wait for one
// failing provider before starting the others.
async function getNewsFeed(feedUrl,cache,origin){
  const u=new URL("/__sb-news-rss",origin);u.searchParams.set("source",feedUrl);u.searchParams.set("v","1");
  const key=new Request(u.href,{method:"GET"});let previous=[];
  try{const hit=await cache.match(key);if(hit){
    const data=await hit.json();previous=Array.isArray(data.items)?data.items:[];
    if(previous.length&&Date.now()-Number(data.at||0)<NEWS_FEED_FRESH_MS)return previous;
  }}catch{}
  try{
    const response=await fetch(feedUrl,{headers:{Accept:"application/rss+xml, application/xml, text/xml"},signal:AbortSignal.timeout(NEWS_FEED_TIMEOUT_MS)});
    if(!response.ok)throw Error("RSS HTTP "+response.status);
    const xml=decodeNewsFeed(await response.arrayBuffer());
    if(!/<(?:rss|feed)[\s>]/i.test(xml))throw Error("Feed RSS inválido");
    const items=parseFeed(xml);if(!items.length)throw Error("Feed vazio");
    try{await cache.put(key,json({items,at:Date.now()},200,{"Cache-Control":"public, max-age=1200"}));}catch{}
    return items;
  }catch(error){if(previous.length)return previous;throw error;}
}
const NEWS_KEYWORDS={
  football:/futebol|futebolista|liga portugal|premier league|liga dos campe[oõ]es|golos?|benfica|sporting|fc porto|sele[cç][aã]o nacional|real madrid|barcelona|manchester|arsenal|liverpool|champions league|serie a|bundesliga|ta[cç]a de portugal/i,
  transfers:/transfer[eê]ncias?|contrata[cç][aã]o|contrata[cç][oõ]es|refor[cç]o|empr[eé]stimo|mercado de inverno|mercado de ver[aã]o|assina pelo|assinou pelo/i,
  basketball:/basquetebol|basketball|\bnba\b|euroleague|euroliga|liga de basquetebol|liga betclic.*basquetebol|basquetebol.*liga betclic/i,
  tennis:/t[eé]nis|tennis|tenistas?|\batp\b|\bwta\b|grand slam|roland garros|wimbledon|raquete|davis cup|billie jean king cup/i,
  formula1:/f[oó]rmula\s*1|formula\s*1|\bf1\b|grande pr[eé]mio|mclaren|ferrari|red bull racing/i,
  other:/andebol|voleibol|ciclismo|atletismo|rugby|surf|nata[cç][aã]o|motogp/i
};
function newsCategoryMatch(item,category,fromGoogle=false){
  if(category==="all")return true;
  const t=item.title+" "+item.summary,matcher=NEWS_KEYWORDS[category];
  if(category==="football"){
    if(fromGoogle)return true;
    const footballPath=/\/futebol(?:\/|-)/i.test(item.link);
    const nonFootball=/basquetebol|andebol|voleibol|ciclismo|atletismo|t[eé]nis|rugby|futsal|f[oó]rmula\s*1|\bnba\b/i.test(t);
    return footballPath||(!nonFootball&&matcher.test(t));
  }
  if(matcher&&!matcher.test(t))return false;
  if(category==="transfers"){
    const nonFootball=/atletismo|basquetebol|andebol|voleibol|ciclismo|t[eé]nis|rugby|patinagem|futsal/i.test(t);
    return !nonFootball||/futebolista|futebol\b|\bFIFA\b|liga portugal|premier league/i.test(t);
  }
  return true;
}
function orderedNews(items){
  const titleKey=item=>{
    const suffix=" - "+item.source;
    const title=item.title.toLowerCase().endsWith(suffix.toLowerCase())?item.title.slice(0,-suffix.length):item.title;
    return title.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  };
  const links=new Set(),titles=new Set();
  return items.filter(editorialNews).sort((a,b)=>(Date.parse(b.publishedAt)||0)-(Date.parse(a.publishedAt)||0))
    .filter(item=>{const title=titleKey(item);if(links.has(item.link)||(title&&titles.has(title)))return false;links.add(item.link);if(title)titles.add(title);return true;}).slice(0,12);
}
async function fetchFreshNews(category,cache,cacheKey,origin,ctx,prior=null){
  const googleUrl="https://news.google.com/rss/search?q="+encodeURIComponent(NEWS_QUERIES[category])+"&hl=pt-PT&gl=PT&ceid=PT:pt-PT";
  const urls=[googleUrl,"https://www.abola.pt/rss-articles.xml","https://www.record.pt/rss/","https://maisfutebol.iol.pt/rss.xml","https://www.rtp.pt/noticias/rss/desporto"];
  if(category==="tennis")urls.push("https://www.centralnoticias.pt/?cat=19&feed=rss2");
  const pending=new Map(urls.map((url,i)=>[i,getNewsFeed(url,cache,origin).then(rows=>({i,rows}),()=>({i,rows:[]}))]));
  let received=[],items=[],usedSources=0;
  while(pending.size){
    const settled=await Promise.race(pending.values());pending.delete(settled.i);
    const matching=settled.rows.filter(item=>newsCategoryMatch(item,category,settled.i===0));
    if(matching.length)usedSources++;
    received.push(...matching);items=orderedNews(received);
    // When multiple publishers have already returned a full edition, don't hold
    // the visitor for a slow or unavailable RSS source. Its snapshot still warms.
    if(items.length>=12&&usedSources>=2&&pending.size){ctx.waitUntil(Promise.allSettled([...pending.values()]));break;}
  }
  if(!items.length)throw Error("As fontes alternativas não devolveram notícias para esta modalidade.");
  let priorItems=[],previousCheck=0;
  try{if(prior){const p=await prior.json();priorItems=Array.isArray(p.items)?p.items:[];previousCheck=Number(prior.headers.get("X-News-Images-Checked-At")||0);}}catch{}
  const known=new Map(priorItems.filter(i=>i.image).map(i=>[i.link,i.image])),previousLinks=new Set(priorItems.map(i=>i.link));
  items=items.map(i=>!i.image&&known.has(i.link)?{...i,image:known.get(i.link)}:i);
  const sameMissing=items.filter(i=>!i.image).every(i=>previousLinks.has(i.link));
  const headers={"Cache-Control":"public, max-age="+NEWS_CACHE_SECONDS,"X-News-Cached-At":String(Date.now())};
  if(previousCheck&&sameMissing)headers["X-News-Images-Checked-At"]=String(previousCheck);
  const response=json({category,items,updatedAt:new Date().toISOString()},200,headers);
  await cache.put(cacheKey,response.clone());
  return response;
}
function publicNewsResponse(response,state){
  const headers=new Headers(response.headers);
  // Long TTL is internal only; visitors still see fresh data within the normal refresh cycle.
  headers.set("Cache-Control","public, max-age=15, stale-while-revalidate=30");
  headers.set("X-News-Cache",state);
  return new Response(response.body,{status:response.status,headers});
}
async function refreshNewsEdition(category,cache,key,origin,ctx,prior,imagesOnly=false){
  const lockUrl=new URL(key.url);lockUrl.searchParams.set("refresh","1");
  const lock=new Request(lockUrl.href,{method:"GET"});
  try{if(await cache.match(lock))return;await cache.put(lock,new Response("refresh",{headers:{"Cache-Control":"public, max-age=25"}}));}catch{}
  if(!imagesOnly)await fetchFreshNews(category,cache,key,origin,ctx,prior);
  await enrichCachedNewsImages(category,cache,key);
}

async function fetchArticleImage(articleUrl) {
  try {
    const response = await fetch(articleUrl, {
      headers: { "Accept": "text/html,application/xhtml+xml" },
      redirect: "follow",
      signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) return "";
    const html = (await response.text()).slice(0, 700000);
    const candidates = [];
    const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
    for (const tag of metaTags) {
      const property = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
      if (["og:image", "og:image:url", "twitter:image", "twitter:image:src"].includes(property)) {
        const content = tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1];
        if (content) candidates.push(content);
      }
    }
    const imageLinks = html.match(/<link\b[^>]*>/gi) || [];
    for (const tag of imageLinks) {
      if (/rel=["'][^"']*image_src/i.test(tag)) {
        const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
        if (href) candidates.push(href);
      }
    }
    const jsonLdBlocks = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
    for (const block of jsonLdBlocks) {
      const raw = block.replace(/^<script[^>]*>|<\/script>$/gi, "");
      try {
        const data = JSON.parse(raw);
        const collect = value => {
          if (typeof value === "string") candidates.push(value);
          else if (Array.isArray(value)) value.forEach(collect);
          else if (value && typeof value === "object") {
            if (value.url) collect(value.url);
            if (value.contentUrl) collect(value.contentUrl);
          }
        };
        collect(data.image);
        collect(data.thumbnailUrl);
      } catch (_) {}
    }
    // Alguns sites não publicam og:image: a fotografia principal está apenas num <img>.
    const imageTags = html.match(/<img\\b[^>]*>/gi) || [];
    const articleImages = [];
    for (const tag of imageTags) {
      const className = tag.match(/class=["']([^"']+)["']/i)?.[1] || "";
      const values = [
        tag.match(/data-src=["']([^"']+)["']/i)?.[1],
        tag.match(/data-lazy-src=["']([^"']+)["']/i)?.[1],
        tag.match(/data-original=["']([^"']+)["']/i)?.[1],
        tag.match(/src=["']([^"']+)["']/i)?.[1],
        tag.match(/srcset=["']([^"']+)["']/i)?.[1]?.split(",").pop()?.trim().split(/\\s+/)[0]
      ].filter(Boolean);
      for (const value of values) {
        if (/^(data:|blob:)/i.test(value)) continue;
        if (/logo|icon|avatar|author|emoji|banner/i.test(className + " " + value)) continue;
        articleImages.push({ value, priority: /wp-post-image|featured|attachment|article|entry/i.test(className) ? 0 : 1 });
      }
    }
    articleImages.sort((a, b) => a.priority - b.priority);
    candidates.push(...articleImages.map(entry => entry.value));
    // Fallback para WordPress: algumas páginas escondem a imagem destacada no HTML.
    const wordpressImages = html.match(/https?:[^"'<> ]+/gi) || [];
    candidates.push(...wordpressImages.filter(value => /centralnoticias\.pt\/wp-content\/uploads\//i.test(value) && /\.(?:jpg|jpeg|png|webp)(?:\?|$)/i.test(value)).map(value => value.replace(/&amp;/g, "&")));
    for (const candidate of candidates) {
      try {
        const imageUrl = new URL(decodeEntities(candidate), response.url);
        if (imageUrl.protocol === "https:" && !/\.(?:svg|gif)(?:[?#]|$)/i.test(imageUrl.href)) return imageUrl.href;
      } catch (_) {}
    }
  } catch (_) {}
  return "";
}

async function enrichCachedNewsImages(category, cache, cacheKey) {
  const cached = await cache.match(cacheKey);
  if (!cached) return;
  const checkedAt = Number(cached.headers.get("X-News-Images-Checked-At") || 0);
  if (checkedAt && Date.now() - checkedAt < 15 * 60 * 1000) return;
  let payload;
  try { payload = await cached.clone().json(); } catch (_) { return; }
  if (!Array.isArray(payload.items)) return;
  const missing = payload.items.map((item, index) => ({ item, index }))
    .filter(entry => !entry.item.image && entry.item.link)
    .slice(0, 6);
  const found = await Promise.all(missing.map(entry => fetchArticleImage(entry.item.link)));
  let changed = false;
  found.forEach((image, index) => {
    if (image) {
      payload.items[missing[index].index].image = image;
      changed = true;
    }
  });
  // An older image pass must never overwrite a newer edition.
  const latest = await cache.match(cacheKey);
  if (!latest || latest.headers.get("X-News-Cached-At") !== cached.headers.get("X-News-Cached-At")) return;
  const headers = new Headers(cached.headers);
  headers.set("X-News-Images-Checked-At", String(Date.now()));
  if (changed) {
    const updated = json(payload, 200, Object.fromEntries(headers.entries()));
    await cache.put(cacheKey, updated);
  } else {
    const checked = new Response(cached.body, { status: cached.status, headers });
    await cache.put(cacheKey, checked);
  }
}

/* Telegram: fixed public channel, Supabase-authorized administrator only.
 * The bot token exists exclusively in the Worker's runtime Secret binding.
 * Persist a reservation before sending: ambiguous sends are never retried automatically. */
const TG_CHANNEL='@SuperBetsPT',TG_BOT='superbetspt_bot';
const TG_SUPABASE='https://zrjrkbpjmkqveeyosavn.supabase.co';
const TG_ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpyanJrYnBqbWtxdmVleW9zYXZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5NDcyNzIsImV4cCI6MjExMzUyMzI3Mn0.7ImyARJwo863CJQbjT2uF3EC7BARv1I3CvJ3ZTT2NRw';
const tgReply=(data,status=200,extra={})=>json(data,status,{'Cache-Control':'private, no-store',...extra});
async function tgDb(path,bearer,method='GET',body){
 const r=await fetch(TG_SUPABASE+path,{method,headers:{apikey:TG_ANON,Authorization:bearer,Accept:'application/json','Content-Type':'application/json',Prefer:'return=representation'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(7000),redirect:'manual'});
 // Older Workers compatibility dates reject redirect:'error' before sending.
 // Never follow a redirect carrying Supabase credentials; fail closed instead.
 if(r.status>=300&&r.status<400)throw Error('Unexpected database redirect');
 let data=null;try{data=await r.json();}catch{}return {ok:r.ok,status:r.status,data};
}
async function tgAdmin(request){
 const bearer=request.headers.get('Authorization')||'';
 if(!/^Bearer [A-Za-z0-9._-]{30,5000}$/.test(bearer))return {error:tgReply({error:'Inicia sessão como administrador.'},401)};
 const user=await tgDb('/auth/v1/user',bearer);
 if(!user.ok||!/^[-a-f0-9]{36}$/i.test(user.data?.id||'')||user.data?.is_anonymous)return {error:tgReply({error:'Sessão inválida ou expirada.'},401)};
 const role=await tgDb('/rest/v1/admin_users?select=user_id&limit=1&user_id=eq.'+encodeURIComponent(user.data.id),bearer);
 if(!role.ok||!Array.isArray(role.data)||role.data[0]?.user_id!==user.data.id)return {error:tgReply({error:'Acesso reservado à administração.'},403)};
 return {bearer};
}
// Only read-only Telegram methods can be retried. Never retry sendMessage when
// delivery is uncertain; a timeout could occur after Telegram accepted it.
async function tgCall(env,method,args={}){
 const token=String(env.TELEGRAM_BOT_TOKEN||'').trim();
 if(!/^\d{5,20}:[A-Za-z0-9_-]{20,100}$/.test(token))return {ok:false,known:true,reason:'config'};
 const readonly=method==='getMe'||method==='getChatMember'||method==='getChat';
 const photo=['sendPhoto','setChatPhoto','editMessageMedia'].includes(method)&&args.photo instanceof Blob;
 const tryCall=async useGet=>{
  const target=new URL('https://api.telegram.org/bot'+token+'/'+method);
  if(useGet)for(const [k,v] of Object.entries(args))target.searchParams.set(k,String(v));
  let response;
  let body;if(photo){body=new FormData();for(const [k,v] of Object.entries(args)){if(k==='photo')body.set(k,v,v.type==='image/png'?'super-bets.png':'super-bets.jpg');else body.set(k,typeof v==='object'?JSON.stringify(v):String(v));}}else if(!useGet)body=JSON.stringify(args);
  try{response=await fetch(target.toString(),{method:useGet?'GET':'POST',headers:{Accept:'application/json',...(useGet||photo?{}:{'Content-Type':'application/json'})},...(useGet?{cache:'no-store'}:{body}),signal:AbortSignal.timeout(photo?16000:10500),redirect:'manual'});}
  catch(error){return {ok:false,known:false,reason:error?.name==='TimeoutError'||error?.name==='AbortError'?'timeout':'network'};}
  const status=response.status;
  if(status>=300&&status<400)return {ok:false,known:false,reason:'redirect',httpStatus:status};
  let data;try{data=await response.json();}catch{return {ok:false,known:false,reason:'format',httpStatus:status};}
  if(response.ok&&data?.ok===true)return {ok:true,result:data.result};
  const known=data?.ok===false&&status>=400&&status<500;
  if((method==='editMessageText'||method==='editMessageCaption')&&known&&/message is not modified/i.test(data.description||''))return {ok:true,unchanged:true};
  return {ok:false,known,reason:status===401?'token':status===403?'rights':status===429?'rate':'telegram',httpStatus:status};
 };
 const first=await tryCall(readonly);
 // Both GET and POST are officially supported for read-only Bot API methods.
 // Do not retry a refusal, invalid credential, or any rate-limit response.
 if(readonly&&!first.ok&&(first.reason==='network'||first.reason==='timeout'||first.httpStatus===405))return tryCall(false);
 return first;
}
const tgErrorText=(reason,httpStatus)=>({config:'O segredo TELEGRAM_BOT_TOKEN não está configurado.',token:'O Telegram rejeitou o token do bot.',rights:'O bot não tem permissões suficientes no canal.',rate:'O Telegram limitou temporariamente o envio.',unavailable:'Não foi possível confirmar a resposta do Telegram.',timeout:'O Telegram não respondeu dentro do tempo limite.',network:'Não foi possível estabelecer uma ligação entre a Cloudflare e o Telegram.',format:'O servidor devolveu uma resposta que não é JSON'+(httpStatus?' (HTTP '+httpStatus+').':'.'),redirect:'O servidor devolveu um redirecionamento inesperado.',identity:'O token pertence a outro bot.',telegram:'O Telegram recusou o pedido'+(httpStatus?' (HTTP '+httpStatus+').':'.')}[reason]||'Telegram indisponível.');
async function tgConnection(env){
 const me=await tgCall(env,'getMe');if(!me.ok)return {connected:false,stage:'bot',reason:me.reason,httpStatus:me.httpStatus,error:'Verificação do bot: '+tgErrorText(me.reason,me.httpStatus)};
 if(!me.result?.is_bot||String(me.result?.username||'').toLowerCase()!==TG_BOT||!Number.isSafeInteger(me.result.id))return {connected:false,stage:'bot',reason:'identity',error:tgErrorText('identity')};
 const member=await tgCall(env,'getChatMember',{chat_id:TG_CHANNEL,user_id:me.result.id});
 if(!member.ok)return {connected:false,stage:'channel',reason:member.reason,httpStatus:member.httpStatus,error:'Verificação das permissões: '+tgErrorText(member.reason,member.httpStatus)};
 const canPost=member.result?.status==='administrator'&&member.result.can_post_messages===true;
 const canEdit=member.result?.status==='administrator'&&member.result.can_edit_messages===true;
 return {connected:canPost&&canEdit,canPost,canEdit,channel:TG_CHANNEL,...(canPost&&canEdit?{}:{stage:'channel',reason:'rights',error:tgErrorText('rights')})};
}
const tgText=value=>String(value??'').replace(/[\r\n\t]+/g,' ').replace(/\s{2,}/g,' ').trim().slice(0,350);
const tgEscape=value=>tgText(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const tgLiveContext=p=>p.prediction_mode==='LIVE'?'🔴 Ao vivo · '+tgEscape(tgText(p.live_moment).slice(0,48))+' · '+tgEscape(tgText(p.live_home_score).slice(0,3))+'–'+tgEscape(tgText(p.live_away_score).slice(0,3))+' na publicação':'';
// Display a final score only when the automatic result checker confirmed it.
function tgFinalScore(p){
 const o=p.auto_result_observation;
 if(!p.auto_result_at||!o||!['WON','LOST'].includes(p.status)||o.result!==p.status||!Number.isInteger(o.h)||!Number.isInteger(o.a)||o.h<0||o.a<0||o.h>99||o.a>99)return '';
 return 'Resultado final (90 min): <b>'+o.h+'–'+o.a+'</b>';
}
function tgPayload(p){
 const status=String(p.status||'').toUpperCase(),odd=Number(p.odds);
 if(!['PENDING','WON','LOST'].includes(status)||!tgText(p.match)||!tgText(p.selection)||!Number.isFinite(odd)||odd<=1)return null;
 const state={PENDING:'⏳ Pendente',WON:'✅ Ganha',LOST:'❌ Perdida'}[status];
 const date=new Date(p.created_at||'');const stamp=Number.isFinite(date.getTime())?date.toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit',year:'numeric'}):'';
 const lines=['🤍 <b>SUPER BETS</b>','<b>Prognóstico público</b>'+(stamp?' · '+stamp:''),'',`⚽ <b>${tgEscape(p.match)}</b>`,p.league?tgEscape(p.league):'',tgLiveContext(p),tgFinalScore(p), '', p.market?`Mercado: ${tgEscape(p.market)}`:'',`Seleção: <b>${tgEscape(p.selection)}</b>`,`Odd publicada: <b>${odd.toFixed(2)}</b>`, '',`Estado: <b>${state}</b>`,'','18+ | Sem garantia de ganhos. Joga com responsabilidade.'].filter((x,i,a)=>x!==''||a[i-1]!=='');
 const link='https://super-bets.minimike143003.workers.dev/?prediction='+encodeURIComponent(String(p.id))+'#predictions';
 return {status,message:{chat_id:TG_CHANNEL,text:lines.join('\n'),parse_mode:'HTML',link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:[[{text:'Ver prognóstico na SUPER BETS',url:link}]]}}};
}
// A card is rendered by the authenticated admin page. It never sets the
// destination, selection, odds or caption; those come from the public record.
const TG_MAX_BODY=550000,TG_MAX_PHOTO=400000;
async function tgReadInput(request){
 const size=Number(request.headers.get('Content-Length')||0);if(size>TG_MAX_BODY)return {error:413};
 const reader=request.body?.getReader();if(!reader)return {error:400};
 const decoder=new TextDecoder();let raw='',length=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>TG_MAX_BODY){await reader.cancel();return {error:413};}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();return {data:JSON.parse(raw)};}catch{return {error:400};}
}
function tgCardPhoto(raw){
 if(typeof raw!=='string'||raw.length>Math.ceil(TG_MAX_PHOTO/3)*4+30||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(raw))return null;
 let b;try{b=Uint8Array.from(atob(raw.slice(23)),c=>c.charCodeAt(0));}catch{return null;}
 if(b.length<32||b.length>TG_MAX_PHOTO||b[0]!==255||b[1]!==216||b[b.length-2]!==255||b[b.length-1]!==217)return null;
 // Check the actual JPEG dimensions, not a client-provided filename or MIME.
 let i=2,w=0,h=0;while(i+4<b.length){if(b[i++]!==255)break;while(b[i]===255)i++;const marker=b[i++];if(marker===217||marker===218)break;const len=(b[i]<<8)|b[i+1];if(len<2||i+len>b.length)break;
  if([192,193,194,195].includes(marker)&&len>=8){h=(b[i+3]<<8)|b[i+4];w=(b[i+5]<<8)|b[i+6];break;}i+=len;
 }
 return w===1080&&h===800?new Blob([b],{type:'image/jpeg'}):null;
}
function tgPhotoFields(p,payload){
 const short=v=>tgEscape(tgText(v).slice(0,130));
 const state={PENDING:'⏳ Pendente',WON:'✅ Ganha',LOST:'❌ Perdida'}[payload.status];
 const stamp=new Date(p.created_at||'');const date=Number.isFinite(stamp.getTime())?stamp.toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit',year:'numeric'}):'';
 const lines=['🤍 <b>SUPER BETS · Prognóstico público</b>'+(date?' · '+date:''),'',`<b>${short(p.match)}</b>`,p.league?short(p.league):'',tgLiveContext(p),tgFinalScore(p),p.market?`Mercado: ${short(p.market)}`:'',`Seleção: <b>${short(p.selection)}</b> · Odd: <b>${Number(p.odds).toFixed(2)}</b>`,'',`Estado: <b>${state}</b>`,'18+ · Sem garantia de ganhos. Joga com responsabilidade.'].filter((x,i,a)=>x!==''||a[i-1]!=='');
 return {chat_id:TG_CHANNEL,caption:lines.join('\n'),parse_mode:'HTML',reply_markup:payload.message.reply_markup};
}
async function tgCrest(url){
 const path=url.searchParams.get('path')||'';
 // Fixed provider, team path and PNG identifier. No arbitrary URL or redirects.
 if(!/^(football|basketball)\/team\/[a-f0-9]{32}\.png$/i.test(path))return tgReply({error:'Emblema inválido.'},400);
 const key=new Request(url.origin+'/api/telegram/crest-cache?path='+encodeURIComponent(path));
 const cache=caches.default;
 try{const hit=await cache.match(key);if(hit)return new Response(hit.body,{headers:{'Content-Type':'image/png','Cache-Control':'private, no-store'}});}catch{}
 try{const response=await fetch('https://img.thesports.com/'+path,{headers:{Accept:'image/png'},signal:AbortSignal.timeout(6000),redirect:'manual'});
  if(!response.ok||Number(response.headers.get('Content-Length')||0)>500000)return tgReply({error:'Emblema indisponível.'},404);
  const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length<24||bytes.length>500000||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return tgReply({error:'Emblema indisponível.'},404);
  const result=new Response(bytes,{headers:{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'}});try{await cache.put(key,result.clone());}catch{}
  return new Response(bytes,{headers:{'Content-Type':'image/png','Cache-Control':'private, no-store'}});
 }catch{return tgReply({error:'Emblema indisponível.'},404);}
}

const tgRegistryPath=id=>'/rest/v1/sb_telegram_posts?prediction_id=eq.'+id;
async function tgRegistry(id,bearer){const result=await tgDb(tgRegistryPath(id)+'&select=prediction_id,state,message_id,last_status,message_kind',bearer);if(!result.ok||!Array.isArray(result.data))throw Error('registry');return result.data[0]||null;}
async function tgPatch(id,bearer,from,data){const r=await tgDb(tgRegistryPath(id)+'&state=eq.'+from,bearer,'PATCH',{...data,updated_at:new Date().toISOString()});return r.ok&&Array.isArray(r.data)&&r.data.length===1;}
async function tgPrediction(request,env,bearer){
 const decoded=await tgReadInput(request);if(decoded.error)return tgReply({error:decoded.error===413?'Pedido demasiado grande.':'Pedido inválido.'},decoded.error);const input=decoded.data;
 const id=String(input?.id??'');const action=input?.action;
 if(!/^[1-9]\d{0,14}$/.test(id)||!['publish','sync'].includes(action))return tgReply({error:'Identificador ou ação inválida.'},400);
 // No client-provided text, odds, status, destination, VIP records or arbitrary URLs.
 const prediction=await tgDb('/rest/v1/predictions?select=id,match,league,market,selection,odds,status,created_at,prediction_mode,live_moment,live_home_score,live_away_score,auto_result_at,auto_result_observation&id=eq.'+id,bearer);
 if(!prediction.ok||!Array.isArray(prediction.data))return tgReply({error:'Não foi possível consultar os prognósticos públicos.'},502);
 const p=prediction.data[0];if(!p||String(p.id)!==id)return tgReply({error:'Prognóstico público não encontrado.'},404);
 const payload=tgPayload(p);if(!payload)return tgReply({error:'O prognóstico não tem os dados necessários para publicação.'},422);
 let row=await tgRegistry(id,bearer);
 if(row?.state==='posted'&&Number.isSafeInteger(row.message_id)&&row.message_id>0){
  if(row.last_status===payload.status)return tgReply({ok:true,state:'posted',unchanged:true,messageId:row.message_id,url:'https://t.me/SuperBetsPT/'+row.message_id});
  if(!await tgPatch(id,bearer,'posted',{state:'editing'}))return tgReply({error:'Já existe uma atualização em curso.'},409);
  const isPhoto=row.message_kind==='photo';const edited=await tgCall(env,isPhoto?'editMessageCaption':'editMessageText',{...(isPhoto?tgPhotoFields(p,payload):payload.message),message_id:row.message_id});
  if(!edited.ok){await tgPatch(id,bearer,'editing',{state:'posted',...(!edited.known?{last_status:null}:{})});return tgReply({error:tgErrorText(edited.reason,edited.httpStatus)},502);}
  if(!await tgPatch(id,bearer,'editing',{state:'posted',last_status:payload.status}))return tgReply({error:'A mensagem foi atualizada, mas falta confirmar o registo.'},502);
  return tgReply({ok:true,state:'posted',messageId:row.message_id,url:'https://t.me/SuperBetsPT/'+row.message_id});
 }
 if(action==='sync'&&(!row||row.state==='failed'))return tgReply({ok:true,skipped:true});
 if(row&&row.state!=='failed')return tgReply({error:'Envio pendente ou não confirmado. Verifica o canal antes de qualquer novo envio.',state:row.state},409);
 const photo=input?.card==null?null:tgCardPhoto(input.card);if(input?.card!=null&&!photo)return tgReply({error:'Cartão inválido. Volta a gerar o cartão ou escolhe só texto.'},422);
 const kind=photo?'photo':'text';
 // Check the configured bot + channel rights before reserving any new post.
 const connection=await tgConnection(env);if(!connection.connected)return tgReply({error:connection.error},503);
 if(row?.state==='failed'){
  if(!await tgPatch(id,bearer,'failed',{state:'sending',message_id:null,last_status:null,message_kind:kind}))return tgReply({error:'Já existe um envio em curso.'},409);
 }else{
  const reserved=await tgDb('/rest/v1/sb_telegram_posts',bearer,'POST',{prediction_id:Number(id),state:'sending',message_kind:kind});
  if(!reserved.ok||!Array.isArray(reserved.data)||reserved.data.length!==1)return tgReply({error:reserved.status===409?'Já existe um envio em curso.':'Não foi possível reservar a publicação.'},reserved.status===409?409:502);
 }
 const sent=photo?await tgCall(env,'sendPhoto',{...tgPhotoFields(p,payload),photo}):await tgCall(env,'sendMessage',payload.message);
 if(!sent.ok||!Number.isSafeInteger(sent.result?.message_id)||sent.result.message_id<=0){
  const state=sent.ok||!sent.known?'uncertain':'failed';await tgPatch(id,bearer,'sending',{state});
  return tgReply({error:state==='uncertain'?'Não foi possível confirmar o envio. Verifica o canal; não será repetido automaticamente.':tgErrorText(sent.reason,sent.httpStatus),state},502);
 }
 const messageId=sent.result.message_id;
 if(!await tgPatch(id,bearer,'sending',{state:'posted',message_id:messageId,last_status:payload.status,message_kind:kind}))return tgReply({error:'A mensagem foi enviada, mas o registo não foi confirmado. Não repitas o envio.'},502);
 return tgReply({ok:true,state:'posted',messageId,kind,url:'https://t.me/SuperBetsPT/'+messageId});
}
// Scheduled delivery is machine-to-machine. Only a one-time ticket issued by the
// database for a committed PUBLIC prediction can reserve the existing registry.
// Nothing from the HTTP body or query string controls the message or destination.
// Derive a dedicated machine credential from the bot secret without exposing it.
const tgHex=buffer=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
async function tgScheduledProof(env){
 const token=String(env.TELEGRAM_BOT_TOKEN||'').trim();
 if(!/^\d{5,20}:[A-Za-z0-9_-]{20,100}$/.test(token))return null;
 const encoder=new TextEncoder(),key=await crypto.subtle.importKey('raw',encoder.encode(token),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return tgHex(await crypto.subtle.sign('HMAC',key,encoder.encode('super-bets:scheduled-telegram:machine-v1')));
}
async function tgScheduledSetup(env,bearer){
 const proof=await tgScheduledProof(env);if(!proof)return tgReply({error:'O bot do Telegram não está configurado.'},503);
 const hash=tgHex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof)));
 const r=await tgDb('/rest/v1/rpc/sb_admin_register_telegram_dispatch',bearer,'POST',{p_hash:hash});
 if(!r.ok||r.data!==true)return tgReply({error:'Não foi possível preparar o envio automático.'},502);
 return tgReply({ok:true});
}
async function tgScheduledDispatch(request,env){
 if(request.method!=='POST')return tgReply({error:'Método não permitido.'},405,{Allow:'POST'});
 if(request.headers.has('Origin'))return tgReply({error:'Origem não autorizada.'},403);
 const ticket=request.headers.get('x-sb-schedule-ticket')||'';
 if(!/^[a-f0-9]{64}$/.test(ticket))return tgReply({error:'Pedido não autorizado.'},401);
 const bearer='Bearer '+TG_ANON;
 try{
  const proof=await tgScheduledProof(env);if(!proof)return tgReply({error:'Bot indisponível.'},503);
  const claim=await tgDb('/rest/v1/rpc/sb_telegram_claim_scheduled',bearer,'POST',{p_ticket:ticket,p_proof:proof});
  if(!claim.ok)return tgReply({error:'Não foi possível confirmar a reserva.'},502);
  const p=claim.data;if(!p||!/^\d{1,15}$/.test(String(p.id)))return tgReply({error:'Pedido expirado, inválido ou já processado.'},401);
  const payload=tgPayload(p),photo=payload&&p.card?tgCardPhoto(p.card):null,kind=photo?'photo':'text';
  const finish=async(state,messageId=null)=>{
   const result=await tgDb('/rest/v1/rpc/sb_telegram_finish_scheduled',bearer,'POST',{p_ticket:ticket,p_proof:proof,p_state:state,p_message_id:messageId,p_kind:kind});
   return result.ok&&result.data===true;
  };
  if(!payload){await finish('failed');return tgReply({error:'Prognóstico inválido.',state:'failed'},422);}
  const connection=await tgConnection(env);
  if(!connection.connected){const ok=await finish('failed');return tgReply({error:'Ligação ao canal indisponível.',state:ok?'failed':'uncertain'},503);}
  const sent=photo?await tgCall(env,'sendPhoto',{...tgPhotoFields(p,payload),photo}):await tgCall(env,'sendMessage',payload.message);
  if(!sent.ok||!Number.isSafeInteger(sent.result?.message_id)||sent.result.message_id<=0){
   const state=sent.ok||!sent.known?'uncertain':'failed';
   const ok=await finish(state);return tgReply({error:'Envio não confirmado.',state:ok?state:'uncertain'},502);
  }
  if(!await finish('posted',sent.result.message_id))return tgReply({error:'Registo não confirmado. Não repetir o envio.',state:'uncertain'},502);
  // Do not return ticket, Telegram message content, user data or token.
  return tgReply({ok:true,state:'posted',kind});
 }catch{return tgReply({error:'Não foi possível concluir a operação em segurança.'},502);}
}
// Automated result reconciliation edits ONLY an existing registered message.
 // A database-issued one-use ticket and independent machine proof are verified
 // together by the database; no HTTP body data determines a message or status.
async function tgResultDispatch(request,env){
 if(request.method!=='POST')return tgReply({error:'Método não permitido.'},405,{Allow:'POST'});
 if(request.headers.has('Origin'))return tgReply({error:'Origem não autorizada.'},403);
 const ticket=request.headers.get('x-sb-result-ticket')||'',proof=request.headers.get('x-sb-result-proof')||'';
 if(!/^[a-f0-9]{64}$/.test(ticket)||!/^[a-f0-9]{64}$/.test(proof))return tgReply({error:'Pedido não autorizado.'},401);
 const bearer='Bearer '+TG_ANON;
 try{
  const claim=await tgDb('/rest/v1/rpc/sb_telegram_claim_result',bearer,'POST',{p_ticket:ticket,p_proof:proof});
  if(!claim.ok)return tgReply({error:'Não foi possível confirmar a reserva.'},502);
  const p=claim.data;
  if(!p||!/^\d{1,15}$/.test(String(p.id))||!Number.isSafeInteger(p.message_id)||p.message_id<=0||!['photo','text'].includes(p.message_kind))return tgReply({error:'Pedido expirado, inválido ou já processado.'},401);
  const finish=async outcome=>{
   const r=await tgDb('/rest/v1/rpc/sb_telegram_finish_result',bearer,'POST',{p_ticket:ticket,p_proof:proof,p_outcome:outcome});
   return r.ok&&r.data===true;
  };
  const payload=tgPayload(p);
  if(!payload){await finish('failed');return tgReply({error:'Dados do prognóstico inválidos.'},422);}
  const photo=p.message_kind==='photo';
  const edited=await tgCall(env,photo?'editMessageCaption':'editMessageText',{...(photo?tgPhotoFields(p,payload):payload.message),message_id:p.message_id});
  if(!edited.ok){
   const ok=await finish(edited.known?'failed':'unknown');
   return tgReply({error:'Atualização não confirmada.',registered:ok},502);
  }
  if(!await finish('edited'))return tgReply({error:'Falta confirmar o registo da atualização.'},502);
  return tgReply({ok:true,state:'edited',kind:p.message_kind});
 }catch{return tgReply({error:'Não foi possível concluir a atualização em segurança.'},502);}
}
// Public, non-sensitive health signal: no token, Telegram IDs, error details or
// writable operation. Canonical cache key + single in-flight check limit traffic.
let tgHealthPending=null;
async function tgHealth(request,env,url){
 if(request.method!=='GET')return tgReply({error:'Método não permitido.'},405,{Allow:'GET'});
 const cache=caches.default,key=new Request(url.origin+'/api/telegram/health?v=2');
 try{const cached=await cache.match(key);if(cached)return cached;}catch{}
 if(!tgHealthPending)tgHealthPending=(async()=>{
  const connection=await tgConnection(env);const transport=connection.connected?'ok':['network','timeout','format','redirect'].includes(connection.reason)?connection.reason:'not-ready';const result=json({connected:connection.connected===true,transport,...(transport==='format'||transport==='redirect'?{httpStatus:connection.httpStatus}:{})},200,{'Cache-Control':connection.connected?'public, max-age=60, s-maxage=300':'public, max-age=15, s-maxage=30'});
  try{await cache.put(key,result.clone());}catch{}return result;
 })().finally(()=>{tgHealthPending=null;});
 return (await tgHealthPending).clone();
}
// A single fixed welcome announcement; never accept arbitrary channel, text,
// image URLs or button destinations from the browser.
const TG_WELCOME_CAPTION='🤍 SUPER BETS — Canal oficial\n\n⚽ Jogos em direto, resultados e notícias.\n📋 Prognósticos pré-jogo e ao vivo.\n👑 Área VIP com conteúdo reservado.\n\n18+ | Sem garantia de ganhos. Joga com responsabilidade.';
const TG_WELCOME_URL='https://super-bets.minimike143003.workers.dev/#home';
const TG_WELCOME_BUTTON={inline_keyboard:[[{text:'🚀 ABRIR SUPER BETS',url:TG_WELCOME_URL}]]};
let tgWelcomePending=false;
async function tgWelcome(request,env,url){
 const input=await tgReadInput(request);if(input.error||!['publish_and_pin','refresh_pinned'].includes(input.data?.action))return tgReply({error:'Pedido inválido.'},400);
 const refresh=input.data.action==='refresh_pinned';
 if(tgWelcomePending)return tgReply({error:'Já existe uma publicação em curso. Confirma o canal antes de repetir.'},409);
 tgWelcomePending=true;
 try{
  const connection=await tgConnection(env);if(!connection.connected)return tgReply({error:connection.error||'Bot indisponível.'},503);
  const chat=await tgCall(env,'getChat',{chat_id:TG_CHANNEL});if(!chat.ok)return tgReply({error:'Não foi possível verificar a mensagem afixada. Nenhuma mensagem foi enviada.'},502);
  const existing=chat.result?.pinned_message;
  const recognized=[TG_WELCOME_CAPTION,TG_WELCOME_CAPTION.replace('🤍','💜')].includes(existing?.caption)&&Number.isSafeInteger(existing.message_id)&&existing.message_id>0;
  if(!refresh&&recognized)return tgReply({ok:true,pinned:true,unchanged:true,messageId:existing.message_id,url:'https://t.me/SuperBetsPT/'+existing.message_id});
  const keyboard=existing?.reply_markup?.inline_keyboard,button=keyboard?.[0]?.[0];
  const sameButton=keyboard?.length===1&&keyboard[0]?.length===1&&button?.text===TG_WELCOME_BUTTON.inline_keyboard[0][0].text&&button?.url===TG_WELCOME_URL&&Object.keys(button).length===2;
  if(refresh&&(!recognized||!Array.isArray(existing.photo)||!existing.photo.length||!sameButton))return tgReply({error:'A mensagem afixada atual não é a apresentação oficial reconhecida. Nenhuma mensagem foi alterada.'},409);
  const asset=await env.ASSETS.fetch(new Request(new URL('/pwa/telegram-welcome-champagne-v1.jpg',url.origin)));
  if(!asset.ok)return tgReply({error:'Imagem oficial indisponível. Nenhuma mensagem foi enviada.'},503);
  const bytes=new Uint8Array(await asset.arrayBuffer());if(bytes.length<32||bytes.length>1000000||bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)return tgReply({error:'Imagem inválida. Nenhuma mensagem foi enviada.'},503);
  const photo=new Blob([bytes],{type:'image/jpeg'});
  if(refresh){
   const id=existing.message_id;
   const edited=await tgCall(env,'editMessageMedia',{chat_id:TG_CHANNEL,message_id:id,media:{type:'photo',media:'attach://photo',caption:TG_WELCOME_CAPTION},photo,reply_markup:TG_WELCOME_BUTTON});
   if(!edited.ok||edited.result?.message_id!==id)return tgReply({error:edited.ok||!edited.known?'Não foi possível confirmar a alteração. Verifica a mensagem no Telegram.':tgErrorText(edited.reason,edited.httpStatus)},502);
   return tgReply({ok:true,pinned:true,messageId:id,url:'https://t.me/SuperBetsPT/'+id});
  }
  const sent=await tgCall(env,'sendPhoto',{chat_id:TG_CHANNEL,photo,caption:TG_WELCOME_CAPTION,reply_markup:TG_WELCOME_BUTTON,disable_notification:true});
  const id=sent.result?.message_id;if(!sent.ok||!Number.isSafeInteger(id)||id<=0)return tgReply({error:sent.ok||!sent.known?'Não foi possível confirmar o envio. Verifica o canal antes de repetir.':tgErrorText(sent.reason,sent.httpStatus),uncertain:sent.ok||!sent.known},502);
  const pinned=await tgCall(env,'pinChatMessage',{chat_id:TG_CHANNEL,message_id:id,disable_notification:true});
  return tgReply({ok:true,pinned:pinned.ok===true&&pinned.result===true,messageId:id,url:'https://t.me/SuperBetsPT/'+id});
 }finally{tgWelcomePending=false;}
}
async function tgBrand(request,env,url){
 const input=await tgReadInput(request);if(input.error||input.data?.action!=='set_channel_photo')return tgReply({error:'Pedido inválido.'},400);
 const me=await tgCall(env,'getMe');
 if(!me.ok)return tgReply({error:tgErrorText(me.reason,me.httpStatus)},503);
 if(!me.result?.is_bot||String(me.result?.username||'').toLowerCase()!==TG_BOT||!Number.isSafeInteger(me.result.id))return tgReply({error:tgErrorText('identity')},403);
 const member=await tgCall(env,'getChatMember',{chat_id:TG_CHANNEL,user_id:me.result.id});
 if(!member.ok)return tgReply({error:tgErrorText(member.reason,member.httpStatus)},503);
 if(member.result?.status!=='creator'&&!(member.result?.status==='administrator'&&member.result.can_change_info===true))return tgReply({error:'No Telegram, permite ao bot Alterar informações do canal e volta a tentar.'},403);
 const asset=await env.ASSETS.fetch(new Request(new URL('/pwa/champagne-icon-512.png',url.origin)));
 if(!asset.ok)return tgReply({error:'Logótipo indisponível.'},503);
 const bytes=new Uint8Array(await asset.arrayBuffer());
 if(bytes.length<32||bytes.length>1000000||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return tgReply({error:'Logótipo inválido.'},503);
 const sent=await tgCall(env,'setChatPhoto',{chat_id:TG_CHANNEL,photo:new Blob([bytes],{type:'image/png'})});
 if(!sent.ok||sent.result!==true)return tgReply({error:sent.ok||!sent.known?'Não foi possível confirmar a alteração. Verifica a foto do canal.':tgErrorText(sent.reason,sent.httpStatus)},502);
 return tgReply({ok:true,channel:TG_CHANNEL});
}
async function tgRoute(request,env,url){
 if(url.pathname==='/api/telegram/health')return tgHealth(request,env,url);
 if(url.pathname==='/api/telegram/scheduled-dispatch')return tgScheduledDispatch(request,env);
 if(url.pathname==='/api/telegram/result-dispatch')return tgResultDispatch(request,env);
 const status=url.pathname==='/api/telegram/status',prediction=url.pathname==='/api/telegram/prediction',crest=url.pathname==='/api/telegram/crest',setup=url.pathname==='/api/telegram/scheduled-setup',welcome=url.pathname==='/api/telegram/welcome',brand=url.pathname==='/api/telegram/brand';
 if(!status&&!prediction&&!crest&&!setup&&!welcome&&!brand)return tgReply({error:'Não encontrado.'},404);
 if(request.method!==((status||crest)?'GET':'POST'))return tgReply({error:'Método não permitido.'},405,{Allow:(status||crest)?'GET':'POST'});
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return tgReply({error:'Origem não autorizada.'},403);
 try{const admin=await tgAdmin(request);if(admin.error)return admin.error;
  return status?tgReply(await tgConnection(env)):crest?await tgCrest(url):setup?await tgScheduledSetup(env,admin.bearer):welcome?await tgWelcome(request,env,url):brand?await tgBrand(request,env,url):await tgPrediction(request,env,admin.bearer);
 }catch{return tgReply({error:'Não foi possível concluir a operação em segurança. Verifica o estado antes de repetir.'},502);}
}

const liveStatePending=new Map();
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // One canonical admin application entry point, using the same private
    // administration shell as /admin. No copied HTML or public-app redirect.
    if (url.pathname === "/admin-app" || url.pathname === "/admin-app/") {
      if (!["GET","HEAD"].includes(request.method)) return json({error:"Método não permitido."},405,{Allow:"GET, HEAD","Cache-Control":"no-store"});
      if (url.pathname === "/admin-app") return Response.redirect(new URL("/admin-app/",url.origin),308);
      const adminAsset = await env.ASSETS.fetch(new Request(new URL("/admin",url.origin),{method:request.method,headers:{Accept:"text/html"}}));
      const headers = new Headers(adminAsset.headers);
      headers.set("Cache-Control","private, no-store, no-cache, must-revalidate, max-age=0");
      headers.set("Pragma","no-cache");
      headers.set("Expires","0");
      headers.set("X-Robots-Tag","noindex, nofollow");
      headers.set("X-Frame-Options","DENY");
      headers.set("Referrer-Policy","no-referrer");
      headers.set("Content-Security-Policy","frame-ancestors 'none'");
      return new Response(adminAsset.body,{status:adminAsset.status,statusText:adminAsset.statusText,headers});
    }
    if (url.pathname.startsWith("/api/telegram/")) return tgRoute(request,env,url);
    if (url.pathname === "/api/league") {
      if (request.method !== "GET") return json({error:"Método não permitido."},405,{"Allow":"GET"});
      const sport = (url.searchParams.get("sport") || "football").toLowerCase();
      const slug = (url.searchParams.get("slug") || "").trim().toLowerCase();
      const section = url.searchParams.get("section") || "table";
      if (!["football","basketball"].includes(sport) || !/^[a-z0-9][a-z0-9_-]{0,119}$/.test(slug) || !["table","goals","assists","calendar"].includes(section)) return json({error:"Competição ou secção inválida."},400,{"Cache-Control":"no-store"});
      if (sport !== "football" && ["goals","assists"].includes(section)) return json({error:"Indicador não disponível nesta modalidade."},400,{"Cache-Control":"no-store"});
      const cache=caches.default,today=new Date().toISOString().slice(0,10),calendar=section==="calendar";
      const plan=calendar?leagueCalendarPlan(sport,slug,today):null,parts=calendar?leagueCalendarParts(plan,today):null;
      const rawPart=url.searchParams.get("part")||"0",part=Number(rawPart);
      if(calendar&&(!/^\d+$/.test(rawPart)||!Number.isSafeInteger(part)||part<0||part>=parts.length))return json({error:"Bloco de calendário inválido."},400,{"Cache-Control":"no-store"});
      const cacheKey=new Request(new URL("/api/league?sport="+sport+"&slug="+slug+"&section="+section+(calendar?"&date="+today+"&part="+part+"&v="+LEAGUE_CALENDAR_VERSION:""),url.origin));
      try{const cached=await cache.match(cacheKey);if(cached)return new Response(cached.body,{status:cached.status,headers:cached.headers});}catch{}
      const upstream=async(path,params,timeout=9000)=>{
        const target=new URL(path,"https://sportscore.com");for(const [k,v] of Object.entries(params))target.searchParams.set(k,String(v));
        const response=await fetch(target.toString(),{headers:{Accept:"application/json"},signal:AbortSignal.timeout(timeout)});
        if(!response.ok){const error=new Error("SportScore HTTP "+response.status);error.status=response.status;throw error;}
        return response.json();
      };
      try{
        let payload;
        if(calendar){
          const dates=parts[part],{from,to,targeted}=plan,batches=new Array(dates.length),failedDates=[];let next=0;
          const fetchDay=async(day)=>{
            const dayKey=new Request(new URL("/api/league-day-cache?sport="+sport+"&slug="+slug+"&date="+day+"&v=2",url.origin));
            try{const hit=await cache.match(dayKey);if(hit){const saved=await hit.json();if(Array.isArray(saved.matches))return saved;}}catch{}
            const running=leagueDayPending.get(dayKey.url);if(running)return running;
            const task=(async()=>{
              const params={sport,competition:slug,date:day,limit:200};let data;
              try{data=await upstream("/api/v1/fixtures/",params,6500);}
              catch(error){
                if([400,422].includes(error.status)){params.limit=50;data=await upstream("/api/v1/fixtures/",params,4500);}
                else if(targeted&&[502,503,504].includes(error.status)){await new Promise(resolve=>setTimeout(resolve,250));data=await upstream("/api/v1/fixtures/",params,4000);}
                else throw error;
              }
              if(!Array.isArray(data?.matches))throw Error("Resposta do calendário inválida");
              const total=Number(data.total??data.total_count??data.pagination?.total);
              const limited=data.matches.length>=params.limit||!!(data.next??data.pagination?.next)||(Number.isFinite(total)&&total>data.matches.length);
              const record={matches:data.matches,limited},ttl=day<today&&data.matches.length?7200:day===today?60:1800;
              try{await cache.put(dayKey,json(record,200,{"Cache-Control":"public, max-age="+ttl}));}catch{}
              return record;
            })();
            leagueDayPending.set(dayKey.url,task);try{return await task;}finally{leagueDayPending.delete(dayKey.url);}
          };
          let limited=false;
          await Promise.all(Array.from({length:Math.min(3,dates.length)},async()=>{
            while(next<dates.length){
              const index=next++;
              try{const day=await fetchDay(dates[index]);batches[index]=day.matches;if(day.limited)limited=true;}
              catch(error){failedDates.push({date:dates[index],status:error.status||0});batches[index]=[];}
            }
          }));
          // Preserve the distinction between an empty successful day and an unavailable day.
          const identity=m=>String(m.id||m.match_id||m.fixture_id||(sport==="basketball"&&m.time?[(m.url||m.slug||[m.home,m.away].join("|")),m.time].join("|"):m.url||m.slug||[m.home,m.away,m.date,m.time].join("|")));
          const matches=[...new Map(batches.flat().map(m=>[identity(m),m])).values()];
          payload={matches,from,to,partial:limited||failedDates.length>0,failedDates,matchdays:plan.dates.length,part,parts:parts.length,dates,successfulDates:dates.filter(d=>!failedDates.some(f=>f.date===d)),nextPart:part+1<parts.length?part+1:null,targeted,planVersion:LEAGUE_CALENDAR_VERSION};
        }else{
          const path=section==="table"?"/api/widget/standings/":"/api/widget/topscorers/",params={sport,slug};if(section!=="table"){params.stat=section;params.limit=30;}
          try{payload=await upstream(path,params);}catch(error){if(error.status===404)payload=null;else throw error;}
        }
        const ttl=calendar?(payload.partial?30:300):300;
        const result=json({sport,slug,section,data:payload,updatedAt:new Date().toISOString()},200,{"Cache-Control":"public, max-age="+ttl+", s-maxage="+ttl});
        try{await cache.put(cacheKey,result.clone());}catch{}
        return result;
      }catch(error){return json({error:"Dados da competição temporariamente indisponíveis."},502,{"Cache-Control":"no-store"});}
    }
    if (url.pathname === "/api/team-form") {
      if(request.method!=="GET")return json({error:"Método não permitido."},405,{"Allow":"GET"});
      const sport=(url.searchParams.get("sport")||"football").toLowerCase(),slug=(url.searchParams.get("slug")||"").trim().toLowerCase();
      if(!["football","basketball"].includes(sport)||!/^[a-z0-9][a-z0-9_-]{0,119}$/.test(slug))return json({error:"Equipa inválida."},400,{"Cache-Control":"no-store"});
      const cache=caches.default,key=new Request(new URL("/api/team-form?sport="+sport+"&slug="+slug,url.origin));const cached=await cache.match(key);if(cached)return cached;
      try{const source=new URL("https://sportscore.com/api/widget/team/");source.searchParams.set("sport",sport);source.searchParams.set("slug",slug);source.searchParams.set("limit","30");const response=await fetch(source.toString(),{headers:{Accept:"application/json"},signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error("SportScore HTTP "+response.status);const data=await response.json();const result=json({sport,slug,data,updatedAt:new Date().toISOString()},200,{"Cache-Control":"public, max-age=300, s-maxage=300"});await cache.put(key,result.clone());return result;}catch(e){return json({error:"Histórico da equipa temporariamente indisponível."},502,{"Cache-Control":"no-store"});}
    }
    if (url.pathname === "/api/player-profile") {
      if(request.method!=="GET")return json({error:"Método não permitido."},405,{"Allow":"GET"});
      const sport=(url.searchParams.get("sport")||"football").toLowerCase(),slug=(url.searchParams.get("slug")||"").trim().toLowerCase();
      if(!["football","basketball"].includes(sport)||!/^[a-z0-9][a-z0-9_-]{0,159}$/.test(slug))return json({error:"Jogador inválido."},400,{"Cache-Control":"no-store"});
      const cache=caches.default,key=new Request(new URL("/api/player-profile?sport="+sport+"&slug="+slug,url.origin));const cached=await cache.match(key);if(cached)return cached;
      try{const source=new URL("https://sportscore.com/api/widget/player/");source.searchParams.set("sport",sport);source.searchParams.set("slug",slug);const response=await fetch(source.toString(),{headers:{Accept:"application/json"},signal:AbortSignal.timeout(9000)});if(!response.ok)throw Error("SportScore HTTP "+response.status);const data=await response.json();if(!data?.player?.name||data.error)throw Error("Jogador não encontrado");const result=json({sport,slug,data,updatedAt:new Date().toISOString()},200,{"Cache-Control":"public, max-age=300, s-maxage=300"});await cache.put(key,result.clone());return result;}catch(e){return json({error:"Ficha do jogador temporariamente indisponível."},502,{"Cache-Control":"no-store"});}
    }

    if (url.pathname === "/api/player-career") {
      if(request.method!=="GET")return json({error:"Método não permitido."},405,{"Allow":"GET"});
      const name=(url.searchParams.get("name")||"").trim(),club=(url.searchParams.get("club")||"").trim(),sport=url.searchParams.get("sport")||"football";
      if(!["football","basketball"].includes(sport))return json({error:"Modalidade inválida."},400,{"Cache-Control":"no-store"});
      const rawBirth=url.searchParams.get("birth")||"",birth=/^\d{4}-\d{2}-\d{2}$/.test(rawBirth)?rawBirth:"";
      if(name.length<3||name.length>100||club.length>100||(!club&&!birth)||!/[\p{L}]/u.test(name))return json({error:"Identidade insuficiente."},400,{"Cache-Control":"no-store"});
      const cache=caches.default,key=new Request(new URL("/api/player-career?"+new URLSearchParams({name:wdClean(name),club:wdClub(club),birth,sport,version:"5"}),url.origin));
      const cached=await cache.match(key);if(cached)return cached;
      try{
        const data=await wdCareer(name,club,birth,sport),ttl=data.status==="ok"?86400:3600;
        const result=json({data},200,{"Cache-Control":"public, max-age="+ttl+", s-maxage="+ttl});
        try{await cache.put(key,result.clone());}catch{}return result;
      }catch(e){return json({error:"Historial complementar temporariamente indisponível."},502,{"Cache-Control":"no-store"});}
    }
    if (url.pathname === "/api/live-detail") {
      if (request.method !== "GET") return json({ error: "Método não permitido." }, 405, { "Allow": "GET" });
      const sport = (url.searchParams.get("sport") || "football").toLowerCase();
      let id = (url.searchParams.get("id") || "").trim();
      let slug = (url.searchParams.get("slug") || "").trim();
      // Legacy basketball URLs treated the team-pair slug as an internal ID.
      // Route those old PWA links to the provider's slug lookup instead.
      if(sport==="basketball"&&/^[a-z0-9_-]+-vs-[a-z0-9_-]+$/i.test(id)&&(!slug||slug==="match"||slug===id)){slug=id;id="";}
      if (!["football", "basketball"].includes(sport)) return json({ error: "Modalidade inválida." }, 400);
      if ((!id && !slug) || (id && !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) || (slug && !/^[a-zA-Z0-9_-]{1,160}$/.test(slug))) return json({ error: "Identificador do jogo inválido." }, 400);
      const cache = caches.default;
      const keyValue = (id ? "id=" + id : "") + (id && slug ? "&" : "") + (slug ? "slug=" + slug : "");
      const cacheKey = new Request(new URL("/api/live-detail?sport=" + sport + "&" + keyValue + "&cache_version=3", url.origin), { method: "GET" });
      try {
        const cached = await cache.match(cacheKey);
        if (cached) return new Response(cached.body, { status: cached.status, headers: new Headers(cached.headers) });
        const candidates = [];
        if (id) candidates.push({ key: "id", value: id });
        if (slug) candidates.push({ key: "slug", value: slug });
        let lastError = "A SportScore não encontrou os detalhes desta partida.";
        for (const candidate of candidates) {
          const upstream = new URL("https://sportscore.com/api/widget/match/");
          upstream.searchParams.set("sport", sport);
          upstream.searchParams.set(candidate.key, candidate.value);
          const observedAt=Date.now();
          let response;try{response=await fetch(upstream.toString(), { headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(6500) });}catch(error){lastError=String(error.message||error);continue;}
          if (!response.ok) { lastError = "SportScore HTTP " + response.status + " (" + candidate.key + ")"; continue; }
          const data = await response.json();
          if (data && !data.error && data.success !== false) {
            const match=data.match||data.fixture||data.data?.match||data.data||data;
            if(sport==="basketball"){
              const explicit=String(match.id||match.match_id||match.fixture_id||"");
              const path=String(match.url||"").split(/[?#]/)[0].split("/").filter(Boolean);
              const actualSlug=String(match.slug||match.match_slug||(path.length===3&&path[1]==="match"?path[2]:path.length>3&&path[1]==="match"?path[2]:""));
              if((candidate.key==="id"&&explicit&&explicit!==candidate.value)||(candidate.key==="slug"&&actualSlug&&actualSlug!==candidate.value)){
                lastError="A fonte devolveu outro encontro.";continue;
              }
            }
            const state=String(match?.status||match?.status_type||match?.state||match?.fixture_status||match?.status_text||match?.status_label||"").toLowerCase().replace(/[ -]+/g,"_");
            const ended=["finished","ft","ended","complete","completed","after_extra_time","after_penalties","aet","full_time","cancelled","canceled","postponed"].includes(state);
            const scheduled=/^(upcoming|scheduled|not_started|ns|timed)$/.test(state);
            const ttl=ended?120:scheduled?30:6;
            const result = json({...data,_sbObservedAt:observedAt}, 200, { "Cache-Control": "public, max-age="+ttl+", s-maxage="+ttl });
            await cache.put(cacheKey, result.clone());
            return result;
          }
          lastError = (data && (data.message || data.error)) || "Resposta sem detalhes (" + candidate.key + ").";
        }
        throw new Error(lastError);
      } catch (error) {
        return json({ error: "Não foi possível carregar os detalhes deste jogo." }, 502, { "Cache-Control": "no-store" });
      }
    }
    if (url.pathname === "/api/live") {
      if (request.method !== "GET") return json({ error: "Método não permitido." }, 405, { "Allow": "GET" });
      const sport = (url.searchParams.get("sport") || "football").toLowerCase();
      const status = (url.searchParams.get("status") || "live").toLowerCase();
      const coverage = url.searchParams.get("coverage") || "base";
      const competitionSlug=(url.searchParams.get("competition")||"").trim().toLowerCase();
      const date = url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
      const dateFrom = url.searchParams.get("date_from") || date;
      const dateTo = url.searchParams.get("date_to") || date;
      const fromMs = Date.parse(dateFrom + "T00:00:00Z"), toMs = Date.parse(dateTo + "T00:00:00Z");
      const dayCount = Math.round((toMs - fromMs) / 86400000) + 1;
      if (!["football", "basketball"].includes(sport)) return json({ error: "Modalidade inválida." }, 400);
      if (!["live", "upcoming", "finished", "all"].includes(status)) return json({ error: "Estado inválido." }, 400);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(dateTo) || !Number.isFinite(fromMs) || !Number.isFinite(toMs) || dayCount < 1 || dayCount > 7) return json({ error: "Intervalo de datas inválido (máximo 7 dias)." }, 400);
      if (!["base","priority","competition"].includes(coverage) || (coverage==="priority"&&(sport!=="football"||dayCount>2)) || (coverage==="competition"&&(dayCount>2||!/^[a-z0-9][a-z0-9_-]{0,119}$/.test(competitionSlug)))) return json({error:"Cobertura inválida."},400);
      const cache = caches.default;
      const cacheKey = new Request(new URL("/api/live?sport=" + sport + "&status=" + status + "&date_from=" + dateFrom + "&date_to=" + dateTo + "&coverage="+coverage+(coverage==="competition"?"&competition="+competitionSlug:"")+"&v=4", url.origin), { method: "GET" });
      try {
        // The edge cache is an optimization, not a dependency of the live feed.
        // A cache read/write error must never hide a successful provider response.
        try {
          const cached = await cache.match(cacheKey);
          if (cached) return new Response(cached.body, { status: cached.status, headers: new Headers(cached.headers) });
        } catch {}
        const dates = Array.from({ length: dayCount }, (_, index) => new Date(fromMs + index * 86400000).toISOString().slice(0, 10));
        const priorityLeagues=["portuguese-primeria-liga","portuguese-league-cup","portuguese-cup","liga-portugal-2","uefa-champions-league","uefa-europa-league","uefa-europa-conference-league","uefa-nations-league","english-premier-league","spanish-la-liga","italian-serie-a","bundesliga","french-ligue-1","netherlands-eredivisie"];
        const states = status === "all" ? ["live", "upcoming", "finished"] : [status];
        const jobs = coverage==="competition"?dates.map(dayValue=>({dayValue,state:status,competition:competitionSlug})):coverage==="priority"?dates.flatMap(dayValue=>priorityLeagues.map(competition=>({dayValue,state:status,competition}))):dates.flatMap(dayValue=>states.map(state=>({dayValue,state,competition:""})));
        const batches = new Array(jobs.length),failures=[];
        const identity=m=>String(m.id||m.match_id||m.fixture_id||(sport==="basketball"&&m.time?[(m.url||m.slug||[m.home,m.away].join("|")),m.time].join("|"):m.url||m.slug||[m.home,m.away,m.date,m.time].join("|")));
        let cursor = 0,sourceLimited=false;
        const fetchFixtures = async ({dayValue, state, competition}) => {
          const stateKey=new Request(new URL("/api/live-state-cache?"+new URLSearchParams({sport,date:dayValue,state,competition,v:"1"}),url.origin));
          try{const hit=await cache.match(stateKey);if(hit)return await hit.json();}catch{}
          const inFlight=liveStatePending.get(stateKey.url);if(inFlight)return inFlight;
          const task=(async()=>{const observedAt=Date.now();
          const upstream = new URL("https://sportscore.com/api/v1/fixtures/");
          upstream.searchParams.set("sport", sport); upstream.searchParams.set("date", dayValue);
          if(state!=="all")upstream.searchParams.set("status",state);
          if(competition)upstream.searchParams.set("competition",competition);
          upstream.searchParams.set("limit", "200");
          const fetchPage = async target => {
            // Retry one quick, transient gateway failure only. Keep both
            // attempts inside the original request budget.
            const budget=coverage!=="base"?7000:10500, started=Date.now();
            const get=async timeout=>{
              const response=await fetch(target.toString(),{headers:{"Accept":"application/json"},signal:AbortSignal.timeout(timeout)});
              if(!response.ok){const error=new Error("SportScore HTTP "+response.status);error.status=response.status;throw error;}
              return response.json();
            };
            try{return await get(budget);}
            catch(error){
              const remaining=budget-(Date.now()-started);
              if(coverage!=="base"||![502,503,504].includes(error.status)||remaining<5000)throw error;
              await new Promise(resolve=>setTimeout(resolve,250));
              return get(Math.max(1000,budget-(Date.now()-started)));
            }
          };
          let first,limit=200;
          try { first = await fetchPage(upstream); }
          catch (error) {
            if (![400, 422].includes(error.status)) throw error;
            limit=50;upstream.searchParams.set("limit",String(limit));first=await fetchPage(upstream);
          }
          if(!Array.isArray(first.matches))throw new Error("Resposta de jogos inválida");
          const initial=first.matches;
          const total=Number(first.total??first.total_count??first.pagination?.total);
          const next=first.next??first.pagination?.next;
          // The source returns a maximum of 200 and currently ignores offset/page
          // when no pagination metadata is supplied. Do not mark a capped result complete.
          let limited=initial.length>=limit||!!next||(Number.isFinite(total)&&total>initial.length);
          let combined=initial;
          if(next||(Number.isFinite(total)&&total>initial.length)){
            const more=new URL(upstream);more.searchParams.set("offset",String(initial.length));more.searchParams.set("page","2");
            try{const second=await fetchPage(more);if(!Array.isArray(second.matches))throw Error("Página inválida");
             const merged=[...new Map(initial.concat(second.matches).map(m=>[identity(m),m])).values()];
             const advanced=merged.length>new Set(initial.map(identity)).size;
             if(advanced){combined=merged;limited=!!(second.next??second.pagination?.next)||(Number.isFinite(total)?combined.length<total:second.matches.length>=limit);}
            }catch{limited=true;}
          }
          const value={matches:combined.map(m=>({...m,_sbObservedAt:observedAt})),limited};
          const historical=dayValue<new Date().toISOString().slice(0,10);
          const ttl=state==="live"?8:state==="upcoming"?60:state==="finished"?historical?180:20:20;
          try{await cache.put(stateKey,json(value,200,{"Cache-Control":"public, max-age="+ttl}));}catch{}
          return value;})();
          liveStatePending.set(stateKey.url,task);try{return await task;}finally{if(liveStatePending.get(stateKey.url)===task)liveStatePending.delete(stateKey.url);}
        };
        await Promise.all(Array.from({length:Math.min(coverage==="priority"?4:5,jobs.length)},async()=>{
          while(cursor<jobs.length){
            const index=cursor++;
            try{const batch=await fetchFixtures(jobs[index]);batches[index]=batch.matches;if(batch.limited)sourceLimited=true;}
            catch(error){failures.push(error.message);batches[index]=[];}
          }
        }));
        if (failures.length === jobs.length) throw new Error(failures[0] || "SportScore indisponível");
        const matches=[...new Map(batches.flat().map(m=>[identity(m),m])).values()];
        const partial=sourceLimited||failures.length>0;
        const ttl=status==="live"?8:coverage!=="base"?(partial?30:dateTo<new Date().toISOString().slice(0,10)?600:60):status==="all"?12:status==="finished"?20:45;
        const result = json({ sport, date, date_from: dateFrom, date_to: dateTo, status, coverage, count: matches.length, partial, sourceLimited, matches, updatedAt: new Date().toISOString() }, 200, { "Cache-Control": "public, max-age="+ttl+", s-maxage="+ttl });
        try { await cache.put(cacheKey, result.clone()); } catch {}
        return result;
      } catch (error) { return json({ error: "Não foi possível carregar os jogos neste momento." }, 502, { "Cache-Control": "no-store" }); }
    }
    if (url.pathname !== "/api/news") {
      // Explicit Worker-first routes protect private shells even when static
      // assets exist. Public pages and images retain the fast asset path.
      const privateShell = /^\/(?:admin|profile)(?:\.html)?\/?$/.test(url.pathname);
      if (privateShell && !["GET","HEAD"].includes(request.method)) {
        return json({error:"Método não permitido."},405,{Allow:"GET, HEAD","Cache-Control":"no-store"});
      }
      const assetResponse = await env.ASSETS.fetch(request);
      const contentType = assetResponse.headers.get("Content-Type") || "";
      if (contentType.includes("text/html")) {
        const headers = new Headers(assetResponse.headers);
        headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
        headers.set("Pragma", "no-cache");
        headers.set("Expires", "0");
        if (privateShell) {
          headers.set("Cache-Control","private, no-store, no-cache, must-revalidate, max-age=0");
          headers.set("X-Robots-Tag","noindex, nofollow");
          headers.set("X-Frame-Options","DENY");
          headers.set("Referrer-Policy","no-referrer");
          headers.set("Content-Security-Policy","frame-ancestors 'none'");
        }
        return new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers
        });
      }
      return assetResponse;
    }
    if (request.method !== "GET") {
      return json({ error: "Método não permitido." }, 405, { "Allow": "GET" });
    }
    const requested = (url.searchParams.get("category") || "all").toLowerCase();
    const category = ALLOWED.has(requested) ? requested : "all";
    const cache = caches.default;
    const cacheUrl = new URL("/api/news?category=" + category + "&edition=2", url.origin);
    cacheUrl.searchParams.set("version","4");
    const cacheKey = new Request(cacheUrl.toString(), { method: "GET" });

    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const cachedAt = Number(cached.headers.get("X-News-Cached-At") || 0);
        const stale = !cachedAt || Date.now() - cachedAt > REFRESH_AFTER_MS;
        if (stale) ctx.waitUntil(refreshNewsEdition(category,cache,cacheKey,url.origin,ctx,cached.clone()).catch(()=>{}));
        else if (!cached.headers.get("X-News-Images-Checked-At") && Date.now()-cachedAt>20000) ctx.waitUntil(refreshNewsEdition(category,cache,cacheKey,url.origin,ctx,cached.clone(),true).catch(()=>{}));
        return publicNewsResponse(cached,stale?"STALE":"HIT");
      }
      const fresh = await fetchFreshNews(category,cache,cacheKey,url.origin,ctx);
      ctx.waitUntil(enrichCachedNewsImages(category,cache,cacheKey).catch(()=>{}));
      return publicNewsResponse(fresh,"MISS");
    } catch (error) {
      return json({ error: "Notícias temporariamente indisponíveis." }, 502, {
        "Cache-Control": "no-store"
      });
    }
  }
};

