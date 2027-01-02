const sportsNewsQueries={
 all:['desporto Portugal futebol basquetebol ténis notícias','notícias desportivas Portugal hoje'],
 football:['futebol português Liga Portugal notícias','futebol Portugal seleção Benfica Sporting Porto notícias'],
 transfers:['mercado transferências futebol Portugal contratações futebol'],
 basketball:['basquetebol Portugal NBA EuroLeague Liga Betclic notícias','basquetebol notícias hoje Portugal'],
 tennis:['ténis Portugal ATP WTA Nuno Borges Francisco Cabral notícias','ténis notícias hoje Portugal torneios ATP WTA'],
 formula1:['Fórmula 1 F1 notícias Portugal','Grande Prémio Fórmula 1 notícias'],
 other:['andebol voleibol ciclismo atletismo rugby Portugal notícias','outras modalidades desporto Portugal']
};
function sportsNewsFeedUrl(query){
 return 'https://news.google.com/rss/search?q='+encodeURIComponent(query)+'&hl=pt-PT&gl=PT&ceid=PT:pt-PT';
}
let activeSportsNewsCategory=new URLSearchParams(location.search).get('news')==='transfers'?'transfers':'all';
const sbNewsLabels={all:"Notícias",football:"Futebol",transfers:"Mercado",basketball:"Basquetebol",tennis:"Ténis",formula1:"Fórmula 1",other:"Outros"};
const sbNewsSavedKey="sb_news_bookmarks_v1";
let sbNewsSavedMode=false,sbNewsItems=[],sbNewsRequest=0,sbNewsActivated=false,sbNewsLastStatus="",sbNewsDisplayedCategory="",sbNewsEditionSignature="";
const sbNewsPending=new Map(),sbNewsMemory=new Map(),sbNewsRecheck=new Map();const SB_NEWS_LOCAL_FRESH=75000;
function sbNewsText(value){return String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();}
function sbNewsUrl(value){try{const u=new URL(value);return u.protocol==="https:"?u.href:"";}catch{return "";}}
function sbNewsPublisher(item){try{const host=new URL(item.link).hostname.toLowerCase().replace(/^www\./,"");if(host==="abola.pt"||host.endsWith(".abola.pt"))return "A Bola";if(host==="record.pt"||host.endsWith(".record.pt"))return "Record";if(host==="maisfutebol.iol.pt")return "Maisfutebol";if(host==="rtp.pt"||host.endsWith(".rtp.pt"))return "RTP";}catch{}return item.source||"Fonte externa";}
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
function sbNewsEditorial(item){try{return sportNewsEditorialScope(item)&&!/(?:^|\/)(?:whatsapp|newsletter|publicidade|subscrever|google-search|promocoes)(?:\/|$)/i.test(new URL(item.link).pathname)&&!/(?:\bno whatsapp\b.*\b(?:essencial|notícias|aqui)\b|está cansado que o google lhe mostre notícias|subscrev[ae].*newsletter)/i.test(item.title);}catch{return false;}}
function sbNewsTitle(item){const title=String(item.title||"Notícia desportiva"),suffix=" - "+String(item.source||"");return item.source&&title.toLowerCase().endsWith(suffix.toLowerCase())?title.slice(0,-suffix.length):title;}
function sbNewsValidate(items,saved=false){return Array.isArray(items)?[...new Map(items.filter(i=>i&&i.title&&sbNewsUrl(i.link)&&(saved||sbNewsEditorial(i))).map(i=>[i.link,i])).values()]:[];}
function sbNewsSavedList(){try{return sbNewsValidate(JSON.parse(localStorage.getItem(sbNewsSavedKey)||"[]"),true).slice(0,60);}catch{return [];}}
function sbNewsEl(tag,cls,label){const el=document.createElement(tag);if(cls)el.className=cls;if(label!==undefined)el.textContent=label;return el;}
function sbNewsSyncSaved(){const btn=document.getElementById("sbNewsSaved"),count=document.getElementById("sbNewsSavedCount"),n=sbNewsSavedList().length;if(!btn||!count)return;btn.setAttribute("aria-pressed",String(sbNewsSavedMode));count.textContent=String(n);count.hidden=!n;}
function sbNewsSetStatus(message){sbNewsLastStatus=message;const el=document.getElementById("newsUpdatedAt");if(el&&!sbNewsSavedMode)el.textContent=message;}
function sbNewsTime(item){const d=Date.parse(item.publishedAt||"");if(!Number.isFinite(d))return item.date&&item.date!=="Recente"?item.date:"";const elapsed=Math.floor((Date.now()-d)/60000);if(elapsed>=0&&elapsed<60)return elapsed<=1?"Agora mesmo":"Há "+elapsed+" min";if(elapsed>=60&&elapsed<1440)return "Há "+Math.floor(elapsed/60)+" h";return new Date(d).toLocaleString("pt-PT",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Lisbon"});}
function sbNewsBookmark(item,btn){const current=sbNewsSavedList(),on=current.some(i=>i.link===item.link);let list;if(on)list=current.filter(i=>i.link!==item.link);else list=[{...item,savedCategory:item.savedCategory||activeSportsNewsCategory},...current].slice(0,60);try{localStorage.setItem(sbNewsSavedKey,JSON.stringify(list));}catch{const status=document.getElementById("newsUpdatedAt");if(status)status.textContent="Não foi possível guardar neste dispositivo.";return;}sbNewsSyncSaved();if(sbNewsSavedMode){filterSportsNewsSearch();document.getElementById("sbNewsSaved")?.focus();}else sbNewsMarkButton(btn,!on);}
function sbNewsMarkButton(btn,on){btn.textContent=on?"★":"☆";btn.setAttribute("aria-pressed",String(on));btn.setAttribute("aria-label",on?"Retirar notícia das guardadas":"Guardar notícia");btn.title=on?"Retirar das guardadas":"Guardar notícia";}
function sbNewsCard(item,kind,saved){
 const lead=kind==="lead",compact=kind==="compact",card=sbNewsEl("article","sbn-story sbn-"+kind),href=sbNewsUrl(item.link),title=sbNewsTitle(item),source=sbNewsPublisher(item);
 const a=sbNewsEl("a","sbn-story-link");a.href=href;a.target="_blank";a.rel="noopener noreferrer";a.setAttribute("aria-label",title+" — "+source);
 const image=sbNewsUrl(item.image);
 if(image){
  card.classList.add("sbn-has-image");const media=sbNewsEl("div","sbn-media"),img=sbNewsEl("img","");img.alt="";img.loading=lead?"eager":"lazy";if("fetchPriority" in img)img.fetchPriority=lead?"high":"auto";img.decoding="async";img.referrerPolicy="no-referrer";
  img.addEventListener("load",()=>media.classList.add("sbn-media-loaded"),{once:true});
  img.addEventListener("error",()=>{media.remove();card.classList.remove("sbn-has-image");},{once:true});media.append(img);a.append(media);img.src=image;
 }
 const body=sbNewsEl("div","sbn-story-copy");
 const meta=sbNewsEl("div","sbn-meta");meta.append(sbNewsEl("span","sbn-source",source));const time=sbNewsTime(item);
 if(time){const date=sbNewsEl("time","sbn-date",time);if(item.publishedAt)date.dateTime=item.publishedAt;meta.append(date);}
 body.append(meta);
 const headline=sbNewsEl("h4","sbn-headline",title);body.append(headline);
 const summary=String(item.summary||"").trim(),norm=sbNewsText(summary),t=sbNewsText(title);
 if((lead||compact)&&summary.length>30&&!norm.startsWith(t)&&!t.includes(norm)&&norm!==sbNewsText(source))body.append(sbNewsEl("p","sbn-summary",summary));
 if(lead||compact)body.append(sbNewsEl("span","sbn-read","Ler notícia ↗"));
 a.append(body);card.append(a);
 const button=sbNewsEl("button","sbn-bookmark");button.type="button";sbNewsMarkButton(button,saved);button.addEventListener("click",()=>sbNewsBookmark(item,button));card.append(button);
 return card;
}
function selectSportsNewsCategory(category){
 if(sbNewsSavedMode)sbNewsEditionSignature="";activeSportsNewsCategory=sportsNewsQueries[category]?category:"all";sbNewsSavedMode=false;
 document.querySelectorAll("#newsFilters .news-filter").forEach(button=>{const active=button.dataset.newsCategory===activeSportsNewsCategory;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});
 sbNewsSyncSaved();window.SBHub?.paintMarket(activeSportsNewsCategory);loadSportsNews(false);}
function toggleSportsNewsSaved(){sbNewsSavedMode=!sbNewsSavedMode;sbNewsSyncSaved();const market=document.getElementById("sbTransferClubs");if(market)market.hidden=sbNewsSavedMode||activeSportsNewsCategory!=="transfers";const status=document.getElementById("newsUpdatedAt");if(status)status.textContent=sbNewsSavedMode?"Guardadas neste dispositivo":sbNewsLastStatus;filterSportsNewsSearch();}
function filterSportsNewsSearch(){
 const input=document.getElementById("sportsNewsSearch"),grid=document.getElementById("sportsNewsGrid"),count=document.getElementById("sportsNewsCount");if(!grid)return;
 const q=sbNewsText(input?.value),saved=sbNewsSavedList(),items=(sbNewsSavedMode?saved:sbNewsItems).filter(i=>sbNewsText([sbNewsTitle(i),i.summary,sbNewsPublisher(i),sbNewsLabels[i.savedCategory]||""].join(" ")).includes(q));
 const editorial=!q&&!sbNewsSavedMode;grid.dataset.editorial=String(editorial);grid.dataset.small=String(items.length<3);
 grid.replaceChildren();
 const set=new Set(saved.map(i=>i.link)),card=(item,kind)=>sbNewsCard(item,kind,set.has(item.link));
 if(!items.length){grid.append(sbNewsEl("div","sbn-empty",q?"Não foram encontradas notícias para esta pesquisa.":sbNewsSavedMode?"Guarda as notícias que queres ler mais tarde através da estrela.":"Não existem notícias disponíveis nesta categoria."));}
 else if(editorial&&items.length>=3){
  const cover=sbNewsEl("div","sbn-cover"),lead=card(items[0],"lead"),rail=sbNewsEl("div","sbn-rail");
  rail.append(card(items[1],"spot"),card(items[2],"spot"));cover.append(lead,rail);grid.append(cover);
  if(items.length>3){grid.append(sbNewsEl("h3","sbn-more-heading","Mais notícias"));const list=sbNewsEl("div","sbn-list");items.slice(3).forEach(item=>list.append(card(item,"row")));grid.append(list);}
 }else{
  const list=sbNewsEl("div",editorial?"sbn-short-list":"sbn-list");items.forEach(item=>list.append(card(item,editorial?"compact":"row")));grid.append(list);
 }
 if(count)count.textContent=q?items.length+(items.length===1?" resultado":" resultados"):sbNewsSavedMode?"As tuas notícias · "+items.length:editorial&&items.length>=3?"Em destaque · "+items.length+" notícias":items.length?"Últimas notícias · "+items.length:"Últimas notícias";
 sbNewsSyncSaved();
}
function renderCachedSportsNews(items,category){sbNewsItems=sbNewsValidate(items);filterSportsNewsSearch();}
function sbNewsReadEdition(category){
 if(sbNewsMemory.has(category))return sbNewsMemory.get(category);
 let cached=null;
 try{cached=JSON.parse(localStorage.getItem("superBetsSportsNews:v4:"+category)||"null");if(!cached?.items?.length){const old=JSON.parse(localStorage.getItem("superBetsSportsNews:v3:"+category)||"null");if(Array.isArray(old)&&old.length)cached={items:old,updatedAt:null,fetchedAt:0};}}catch{}
 if(!cached?.items?.length)return null;
 cached={...cached,items:sbNewsValidate(cached.items)};if(!cached.items.length)return null;
 sbNewsMemory.set(category,cached);return cached;
}
function sbNewsFresh(data){return !!data?.items?.length&&Date.now()-Number(data.fetchedAt||0)<SB_NEWS_LOCAL_FRESH&&data.cacheState!=="STALE";}
function sbNewsStatusText(data){
 const date=Date.parse(data?.updatedAt||"");return Number.isFinite(date)?"Atualizado "+new Date(date).toLocaleString("pt-PT",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Lisbon"}):"Notícias guardadas";
}
function sbNewsApplyEdition(category,items){
 const clean=sbNewsValidate(items),sig=JSON.stringify(clean.map(i=>[i.link,i.title,i.source,i.summary,i.image,i.date,i.publishedAt]));
 const changed=sbNewsDisplayedCategory!==category||sbNewsEditionSignature!==sig;
 sbNewsDisplayedCategory=category;sbNewsEditionSignature=sig;sbNewsItems=clean;
 if(!sbNewsSavedMode&&(changed||!document.querySelector("#sportsNewsGrid .sbn-story")))filterSportsNewsSearch();
}
const sbNewsPreviewMatchers={
 football:/futebol|futebolista|liga portugal|premier league|liga dos campe[oõ]es|golos?|benfica|sporting|fc porto|real madrid|barcelona|manchester|arsenal|liverpool|champions league|serie a|bundesliga|ta[cç]a de portugal/i,
 transfers:/transfer[eê]ncias?|contrata[cç][aã]o|contrata[cç][oõ]es|refor[cç]o|empr[eé]stimo|mercado de inverno|mercado de ver[aã]o|assina pelo|assinou pelo/i,
 basketball:/basquetebol|basketball|\bnba\b|euroleague|euroliga/i,
 tennis:/t[eé]nis|tennis|tenistas?|\batp\b|\bwta\b|grand slam|roland garros|wimbledon|raquete/i,
 formula1:/f[oó]rmula\s*1|formula\s*1|\bf1\b|grande pr[eé]mio|mclaren|ferrari|red bull racing/i,
 other:/andebol|voleibol|ciclismo|atletismo|rugby|surf|nata[cç][aã]o|motogp/i
};
function sbNewsLocalPreview(category){
 if(category==="all")return [];
 const all=sbNewsReadEdition("all"),matcher=sbNewsPreviewMatchers[category];if(!matcher||!all)return [];
 return all.items.filter(item=>{
  const t=item.title+" "+item.summary;if(!matcher.test(t))return false;
  const nonFootball=/basquetebol|andebol|voleibol|ciclismo|atletismo|t[eé]nis|rugby|futsal|f[oó]rmula\s*1|\bnba\b/i.test(t);
  return (category!=="football"&&category!=="transfers")||!nonFootball||/futebolista|futebol\b|\bFIFA\b|liga portugal|premier league/i.test(t);
 }).slice(0,12);
}
async function fetchSportsNewsCache(category,force=false,priority="auto"){
 if(sbNewsPending.has(category))return sbNewsPending.get(category);
 const work=(async()=>{
  let response;const early=window.SBNewsEarly;
  if(early?.category===category){window.SBNewsEarly=null;response=await early.request;}
  else response=await fetch("/api/news?category="+encodeURIComponent(category),{cache:force?"no-cache":"default",priority,headers:{accept:"application/json"},signal:AbortSignal.timeout(8500)});
  const payload=await response.json();if(!response.ok||!Array.isArray(payload.items))throw Error("Fonte indisponível");
  let items=sbNewsValidate(payload.items).slice(0,12);if(!items.length)throw Error("Sem notícias");
  // Keep the correct image if the source is still enriching this same article.
  const before=sbNewsReadEdition(category),images=new Map(sbNewsValidate(before?.items).filter(i=>sbNewsUrl(i.image)).map(i=>[i.link,i.image]));
  items=items.map(i=>!sbNewsUrl(i.image)&&images.has(i.link)?{...i,image:images.get(i.link)}:i);
  const data={items,updatedAt:payload.updatedAt||null,fetchedAt:Date.now(),cacheState:response.headers.get("X-News-Cache")||"HIT"};
  sbNewsMemory.set(category,data);try{localStorage.setItem("superBetsSportsNews:v4:"+category,JSON.stringify(data));}catch{}
  if(category==="all"&&data.cacheState!=="STALE")window.SBNotifications?.observeNews(data.items,data.updatedAt,true);
  return data;
 })();
 sbNewsPending.set(category,work);try{return await work;}finally{if(sbNewsPending.get(category)===work)sbNewsPending.delete(category);}
}
function sbNewsQueueRefresh(category,data){
 if(data.cacheState!=="STALE"||sbNewsRecheck.has(category))return;
 const timer=setTimeout(async()=>{
  sbNewsRecheck.delete(category);
  if(document.hidden||document.documentElement.dataset.sbView!=="news"||activeSportsNewsCategory!==category)return;
  try{const update=await fetchSportsNewsCache(category,true);if(activeSportsNewsCategory===category&&document.documentElement.dataset.sbView==="news"){sbNewsApplyEdition(category,update.items);sbNewsSetStatus(sbNewsStatusText(update));}}catch{}
 },4800);sbNewsRecheck.set(category,timer);
}
async function loadSportsNews(manual=false){
 sbNewsActivated=true;const grid=document.getElementById("sportsNewsGrid"),button=document.getElementById("refreshNewsButton");if(!grid)return;
 const category=activeSportsNewsCategory,version=++sbNewsRequest,cached=sbNewsReadEdition(category),preview=!cached?sbNewsLocalPreview(category):[];
 if(cached){sbNewsApplyEdition(category,cached.items);sbNewsSetStatus(sbNewsStatusText(cached));}
 else if(preview.length){sbNewsApplyEdition(category,preview);sbNewsSetStatus("Prévia · a atualizar modalidade…");}
 else{sbNewsDisplayedCategory=category;sbNewsEditionSignature="";sbNewsItems=[];if(!sbNewsSavedMode){grid.replaceChildren(sbNewsEl("div","sbn-empty","A carregar notícias…"));sbNewsSetStatus("A consultar fontes…");grid.setAttribute("aria-busy","true");}}
 if(!manual&&sbNewsFresh(cached)){grid.setAttribute("aria-busy","false");if(button){button.disabled=false;button.textContent="↻ Atualizar";}return;}
 if(button){button.disabled=!!manual;button.textContent=manual?"↻ A atualizar":"↻ Atualizar";}
 try{
  const data=await fetchSportsNewsCache(category,manual);if(version!==sbNewsRequest)return;
  sbNewsApplyEdition(category,data.items);sbNewsSetStatus(sbNewsStatusText(data));sbNewsQueueRefresh(category,data);
 }catch(error){
  if(version!==sbNewsRequest)return;
  if(!sbNewsSavedMode&&!sbNewsItems.length)grid.replaceChildren(sbNewsEl("div","sbn-empty","Notícias temporariamente indisponíveis. Atualiza para tentar novamente."));
  sbNewsSetStatus(cached?sbNewsStatusText(cached)+" · sem ligação à fonte":preview.length?"Prévia guardada · fonte indisponível":"Fonte temporariamente indisponível");
 }finally{if(version===sbNewsRequest){grid.setAttribute("aria-busy","false");if(button){button.disabled=false;button.textContent="↻ Atualizar";}}}
}
function sbNewsPrefetch(category){
 if(!sportsNewsQueries[category]||document.hidden||navigator.onLine===false||navigator.connection?.saveData)return;
 if(sbNewsFresh(sbNewsReadEdition(category))||sbNewsPending.has(category))return;
 fetchSportsNewsCache(category,false,"low").catch(()=>{});
}
// Prioritize the matchday and predictions; fetch news when the reader approaches.
(function startNewsWhenNeeded(){
 const section=document.getElementById('news');if(!section)return;
 document.querySelectorAll('#newsFilters .news-filter').forEach(button=>{const active=button.dataset.newsCategory===activeSportsNewsCategory;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});window.SBHub?.paintMarket(activeSportsNewsCategory);
 let observer=null;
 const near=()=>{if(document.documentElement.dataset.sbView!=='news')return false;const r=section.getBoundingClientRect();return r.top<window.innerHeight+600&&r.bottom>-200;};
 function activate(){
  if(document.hidden||document.documentElement.dataset.sbView!=='news')return;
  if(sbNewsActivated&&sbNewsPending.has(activeSportsNewsCategory))return;
  observer?.disconnect();loadSportsNews();
 }
 if('IntersectionObserver' in window){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))activate();},{rootMargin:'600px 0px'});observer.observe(section);}
 else setTimeout(activate,900);
 if(location.hash==='#news')activate();
 window.addEventListener('hashchange',()=>{if(location.hash==='#news')activate();});
 window.addEventListener("pageshow",e=>{if(e.persisted&&near())activate();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&near())activate();});
 let hoverTimer=0;
 const prefetchTarget=event=>{
  const el=event.target.closest?.("[data-news-category],a[href$='#news']");if(!el)return;
  clearTimeout(hoverTimer);const category=el.dataset.newsCategory||"all";
  hoverTimer=setTimeout(()=>sbNewsPrefetch(category),180);
 };
 document.addEventListener("pointerover",prefetchTarget);
 document.addEventListener("pointerout",event=>{const el=event.target.closest?.("[data-news-category],a[href$='#news']");if(el&&(!(event.relatedTarget instanceof Node)||!el.contains(event.relatedTarget)))clearTimeout(hoverTimer);});
 document.addEventListener("focusin",prefetchTarget);
 // One low-priority warm-up from the homepage after critical navigation settles.
 if(document.documentElement.dataset.sbView==="home")setTimeout(()=>{const run=()=>{if(document.documentElement.dataset.sbView==="home"&&!document.hidden&&!navigator.connection?.saveData&&!/^(slow-2g|2g|3g)$/.test(navigator.connection?.effectiveType||""))sbNewsPrefetch("all");};if("requestIdleCallback" in window)requestIdleCallback(run,{timeout:4000});else run();},8000);
 setInterval(()=>{if(!document.hidden&&sbNewsActivated&&near())loadSportsNews();},5*60*1000);
})();


