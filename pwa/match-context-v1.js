/* SUPER BETS — related public content, never VIP data. Loaded only when a match reader asks. */
(()=>{
"use strict";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normalize=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const teamName=v=>{let words=normalize(v).split(" ").filter(Boolean),club=new Set(["fc","cf","sc","ac","cd","afc","fk","sk"]);while(words.length>1&&club.has(words[0]))words.shift();while(words.length>1&&club.has(words.at(-1)))words.pop();return words.join(" ");};
const dateKey=v=>{if(!v)return "";const d=new Date(v);if(!Number.isFinite(+d))return "";const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;};
const shiftDay=(d,n)=>{const x=new Date(d+"T12:00:00Z");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
const formatDate=v=>{if(!v)return "";const d=new Date(v);return Number.isFinite(+d)?d.toLocaleDateString("pt-PT",{timeZone:"Europe/Lisbon",day:"2-digit",month:"short",year:"numeric"}):"";};
function matchingPredictions(rows,match){
 const home=teamName(match.home),away=teamName(match.away),day=dateKey(match.time||"");
 if(!home||!away||home===away||!day)return [];
 const from=shiftDay(day,-7);
 return rows.filter(p=>{const pieces=String(p.match||"").split(/\s+(?:vs\.?|v\.?|x|[-–—])\s+/i);if(pieces.length!==2)return false;const pub=dateKey(p.created_at||"");return pub&&pub>=from&&pub<=day&&teamName(pieces[0])===home&&teamName(pieces[1])===away;}).slice(0,6);
}
const safeLink=v=>{try{const u=new URL(v);return u.protocol==="https:"?u.href:"";}catch{return "";}};
function relatedNews(rows,match){
 const ignore=new Set(["united","city","sporting","racing","national","central","athletic","uniao","vitoria","real","club","football"]);
 const aliases=[teamName(match.home),teamName(match.away)].filter(n=>n.length>=5&&!ignore.has(n));
 const textContains=(text,term)=>(" "+normalize(text)+" ").includes(" "+term+" ");
 const hits=rows.filter(p=>p&&p.title&&safeLink(p.link)&&aliases.some(n=>textContains(p.title+" "+(p.summary||""),n)));
 return [...new Map(hits.map(p=>[p.link,p])).values()].slice(0,6);
}
const cache=new Map(),pending=new Map();
async function request(key,fetcher,force=false){const hit=cache.get(key);if(!force&&hit&&Date.now()-hit.at<90000)return hit.items;if(pending.has(key))return pending.get(key);const p=fetcher().then(items=>{cache.set(key,{items,at:Date.now()});return items;});pending.set(key,p);try{return await p;}finally{if(pending.get(key)===p)pending.delete(key);}}
async function predictions(force){
 return request("public-predictions",async()=>{
  if(typeof SUPABASE_URL==="undefined"||typeof SUPABASE_ANON_KEY==="undefined")throw Error("Configuração indisponível");
  const url=SUPABASE_URL+"/rest/v1/predictions?select=id,match,league,market,selection,odds,status,created_at,prediction_mode,live_moment,live_home_score,live_away_score&order=created_at.desc&limit=250";
  const r=await fetch(url,{headers:{apikey:SUPABASE_ANON_KEY,Authorization:"Bearer "+SUPABASE_ANON_KEY},signal:AbortSignal.timeout(7000)});
  if(!r.ok)throw Error("Publicações indisponíveis");const rows=await r.json();if(!Array.isArray(rows))throw Error("Resposta inválida");return rows;
 },force);
}
async function news(sport,force){
 const category=sport==="basketball"?"basketball":"football";
 return request("news:"+category,async()=>{const r=await fetch("/api/news?category="+category,{headers:{accept:"application/json"},signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error("Notícias indisponíveis");const data=await r.json();if(!Array.isArray(data.items))throw Error("Resposta inválida");return data.items;},force);
}
const statusLabel=s=>({WON:"Ganha",LOST:"Perdida",PENDING:"Pendente"}[String(s||"").toUpperCase()]||"Estado não indicado");
const statusClass=s=>({WON:"won",LOST:"lost",PENDING:"pending"}[String(s||"").toUpperCase()]||"unknown");
function predictionCard(p){
 const id=String(p.id??""),link=/^[a-zA-Z0-9_-]{1,120}$/.test(id)?"/?prediction="+encodeURIComponent(id)+"#predictions":"/#predictions";
 return '<a class="mc-related-prediction" href="'+esc(link)+'"><div class="mc-related-meta"><span>'+esc([formatDate(p.created_at),p.prediction_mode==='LIVE'?'Ao vivo · '+p.live_moment+' · '+p.live_home_score+'–'+p.live_away_score+' na publicação':'Pré-jogo'].filter(Boolean).join(' · '))+'</span><span class="mc-related-state '+statusClass(p.status)+'">'+esc(statusLabel(p.status))+'</span></div><strong>'+esc(p.match||"Prognóstico")+'</strong><div class="mc-related-pick"><span><small>'+esc(p.market||"Mercado")+'</small><b>'+esc(p.selection||"—")+'</b></span><span><small>Odd</small><b>'+esc(p.odds??"—")+'</b></span></div><span class="mc-related-action">Ver publicação <span aria-hidden="true">›</span></span></a>';
}
function newsCard(p){
 const url=safeLink(p.link),image=safeLink(p.image);
 return '<a class="mc-related-news" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+(image?'<img src="'+esc(image)+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">':'')+'<span><small>'+esc([p.source,formatDate(p.publishedAt)].filter(Boolean).join(" · "))+'</small><strong>'+esc(p.title)+'</strong></span><b aria-hidden="true">↗</b></a>';
}
function render(match,session){
 const state=session?.related;const loading=!state||state.loading;
 const panel=(name,note,body,href,label)=>'<section class="mc-related-panel"><div class="mc-related-head"><div><h3>'+name+'</h3><p>'+note+'</p></div><a href="'+href+'">'+label+' <span aria-hidden="true">›</span></a></div>'+body+'</section>';
 const empty=t=>'<div class="mc-related-empty" role="status">'+esc(t)+'</div>';
 const p=loading?empty("A consultar publicações…"):state.predictionsError?empty("Não foi possível consultar os prognósticos."):(state.predictions.length?'<div class="mc-related-predictions">'+state.predictions.map(predictionCard).join("")+'</div>':empty("Sem publicações públicas recentes com estas equipas e data compatível."));
 const n=loading?empty("A consultar notícias…"):state.newsError?empty("Não foi possível consultar as notícias."):(state.news.length?'<div class="mc-related-news-list">'+state.news.map(newsCard).join("")+'</div>':empty("Sem notícias recentes identificadas para estas equipas."));
 const retry=!loading&&(state.predictionsError||state.newsError)?'<button type="button" class="mc-related-retry" data-mc-related-retry>↻ Tentar novamente</button>':'';
 return '<div class="mc-related-view"><div class="mc-related-intro"><div><h2>Mais sobre o encontro</h2><p>Publicações SUPER BETS e notícias dos clubes, sem sair do centro do jogo.</p></div>'+retry+'</div>'+panel("Prognósticos públicos","Publicações recentes com equipas e data compatíveis; correspondência indicativa.",p,"/#predictions","Todos os prognósticos")+panel("Notícias dos clubes","Artigos em que os nomes dos clubes aparecem no título ou resumo.",n,"/#news","Última hora")+'</div>';
}
async function load(match,session,onUpdate,force=false){
 if(!session||session.related?.loading||(!force&&session.related))return;
 session.related={loading:true,predictions:[],news:[]};onUpdate();
 const [p,n]=await Promise.allSettled([predictions(force),news(match.sport,force)]);
 if(session.contextController?.signal.aborted)return;
 session.related={loading:false,predictions:p.status==="fulfilled"?matchingPredictions(p.value,match):[],news:n.status==="fulfilled"?relatedNews(n.value,match):[],predictionsError:p.status==="rejected",newsError:n.status==="rejected"};
 onUpdate();
}
window.SBMatchContext={render,load};
})();
