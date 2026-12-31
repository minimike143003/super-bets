/* SUPER BETS — club and player profiles, requested only on demand. */
(()=>{
"use strict";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const str=v=>typeof v==="object"&&v!==null?String(v.name||v.title||v.label||""):String(v??"");
const norm=v=>str(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const valid=v=>/^[a-z0-9][a-z0-9_-]{0,159}$/i.test(v||"");
const list=v=>Array.isArray(v)?v.filter(x=>x&&typeof x==="object"):[];
const cache=new Map(),pending=new Map(),stack=[],rosterCache=new Map(),rosterPending=new Map();
let overlay,focus,oldOverflow;
const current=()=>stack.at(-1);
function pic(url,name,cls=""){try{const u=new URL(url,location.origin);if(url&&u.protocol==="https:")return '<img class="se-image '+cls+'" src="'+esc(u.href)+'" alt="" data-se-initial="'+esc(str(name).slice(0,2).toUpperCase()||"SB")+'" loading="lazy" decoding="async">';}catch{}return '<span class="se-image se-initial '+cls+'">'+esc(str(name).slice(0,2).toUpperCase()||"SB")+'</span>';}
function date(v){if(!v)return "—";const d=new Date(v);return Number.isNaN(+d)?str(v):d.toLocaleString("pt-PT",{timeZone:"Europe/Lisbon",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});}
function get(kind,sport,slug,force=false){if(!valid(slug))return Promise.reject(Error("Identificador não disponível."));const key=[kind,sport,slug].join("|"),old=cache.get(key);if(!force&&old&&Date.now()-old.at<300000)return Promise.resolve(old.data);if(pending.has(key))return pending.get(key);
const req=fetch((kind==="team"?"/api/team-form":"/api/player-profile")+"?"+new URLSearchParams({sport,slug}),{signal:AbortSignal.timeout(13000)}).then(async r=>{const p=await r.json();if(!r.ok||!p.data||p.data.error||!(kind==="team"?p.data.team?.name:p.data.player?.name))throw Error(p.error||"Dados não disponíveis.");if(cache.size>=80)cache.delete(cache.keys().next().value);cache.set(key,{data:p.data,at:Date.now()});return p.data;}).finally(()=>pending.delete(key));pending.set(key,req);return req;}
const empty=(title,desc="")=>'<div class="se-empty"><strong>'+esc(title)+'</strong>'+(desc?'<p>'+esc(desc)+'</p>':'')+'</div>';
function teamAttr(team,sport){return valid(team.slug)?' data-sb-team="'+esc(team.slug)+'" data-sb-name="'+esc(team.name)+'" data-sb-logo="'+esc(team.logo)+'" data-sb-sport="'+esc(sport)+'"':"";}
function playerAttr(p,t,sport){const more=sport==="basketball"?Object.entries({position:basketPosition(p),height:p.height_cm,age:p.age,weight:p.weight_kg,country:p.country,number:p.number??p.jersey_number??p.shirt_number}).map(([k,v])=>v!=null&&v!==""?' data-sb-'+k+'="'+esc(v)+'"':"").join(""):"";return ' data-sb-player="'+esc(p.slug||p.player_slug||"")+'" data-sb-name="'+esc(p.name)+'" data-sb-logo="'+esc(p.logo)+'" data-sb-team-slug="'+esc(t.slug)+'" data-sb-team-name="'+esc(t.name)+'" data-sb-team-logo="'+esc(t.logo)+'" data-sb-sport="'+esc(sport)+'"'+more;}
function status(m){const k=str(m.status).toLowerCase(),t=str(m.status_text).toLowerCase();if(/cancel|postpon|abandon|suspend|adiad/.test(k+" "+t))return "other";if(/finished|ended|complete|full.?time|after_extra_time|after_penalties/.test(k+" "+t)||["ft","aet"].includes(k))return "finished";if(/live|in.?play|in.?progress|half.?time/.test(k+" "+t)||["1h","2h","ht","extra_time","penalties"].includes(k))return "live";return /upcoming|scheduled|not.?started|timed|fixture|pending|to.?be.?played/.test(k+" "+t)?"upcoming":"other";}
function basketLiveLabel(v){const t=str(v).trim(),q=t.match(/([1-4])(?:st|nd|rd|th)?\s*(?:quarter|quarto)/i);return q?q[1]+".º quarto":/half.?time/i.test(t)?"Intervalo":/overtime/i.test(t)?"Prolongamento":t||"Ao vivo";}
function matches(s,mode,limit=100){const ms=list(s.data?.matches),filtered=ms.filter(m=>mode==="finished"?status(m)==="finished":status(m)!=="finished").sort((a,b)=>(mode==="finished"?-1:1)*(Date.parse(a.time)-Date.parse(b.time)));const shown=filtered.slice(0,limit);s.matchRows||(s.matchRows=[]);return shown.length?'<div class="se-matches">'+shown.map(m=>{const i=s.matchRows.push(m)-1,st=status(m),score=["live","finished"].includes(st)&&m.home_score!=null&&m.away_score!=null?esc(m.home_score)+" : "+esc(m.away_score):"–";return '<button class="se-match" type="button" data-se-match="'+i+'"><span class="se-match-meta"><span>'+esc(m.competition||"")+'</span><span class="'+(st==="live"?"se-live":"")+'">'+(st==="live"?"● "+esc(s.sport==="basketball"?basketLiveLabel(m.status_text):m.live_minute?m.live_minute+"'":m.status_text||"Ao vivo"):date(m.time)+(st==="finished"?" · FT":st==="other"?" · Por confirmar":""))+'</span></span><span class="se-match-teams"><span>'+pic(m.home_logo,m.home)+'<b>'+esc(m.home)+'</b></span><strong>'+score+'</strong><span>'+pic(m.away_logo,m.away)+'<b>'+esc(m.away)+'</b></span></span></button>';}).join("")+'</div>':empty(mode==="finished"?"Sem resultados disponíveis":"Sem próximos jogos disponíveis","A fonte pode não cobrir todos os encontros.");}
function recentTeamForm(rows,team,now=Date.now()){
 const result=[],seen=new Set(),score=v=>/^\d{1,3}$/.test(String(v??"").trim())?Number(v):null;
 if(!team?.name)return result;
 for(const m of list(rows).filter(x=>status(x)==="finished"&&Number.isFinite(Date.parse(x.time))&&Date.parse(x.time)<=now).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))){
  const hslug=str(m.home_slug||m.home_team_slug||m.home?.slug),aslug=str(m.away_slug||m.away_team_slug||m.away?.slug);
  const isSide=(slug,name)=>valid(team.slug)&&valid(slug)?team.slug.toLowerCase()===slug.toLowerCase():norm(name)===norm(team.name);
  const h=isSide(hslug,m.home),a=isSide(aslug,m.away);if(h===a)continue;
  const hs=score(m.home_score),as=score(m.away_score);if(hs===null||as===null)continue;
  const k=str(m.id||m.match_id)||[m.time,str(m.home),str(m.away)].join("|");if(seen.has(k))continue;seen.add(k);
  const own=h?hs:as,other=h?as:hs;result.push(own>other?"V":own<other?"D":"E");if(result.length===5)break;
 }return result;
}
function teamSummary(s,team){
 const recent=recentTeamForm(s.data?.matches,team),n=recent.length;if(!n)return "";
 const metric=(letter,label)=>'<div><strong>'+recent.filter(x=>x===letter).length+'</strong><small>'+label+'</small></div>';
 return '<section class="se-personal-summary"><h3>Forma recente · '+n+' '+(n===1?'jogo':'jogos')+'</h3><div class="se-summary-stats">'+metric("V","Vitórias")+metric("E","Empates")+metric("D","Derrotas")+'</div><p>Últimos '+n+' resultados identificados na fonte, pelo marcador final apresentado.</p><button type="button" data-se-tab="results">Consultar resultados ›</button></section>';
}
function playerQuickLinks(s,team){
 const name=str(team?.name);if(!name||!valid(team.slug))return "";
 return '<section class="se-personal-summary"><h3>Equipa associada</h3><p>Consulta o clube e o seu calendário. Os jogos da equipa não confirmam a participação do jogador.</p><button type="button"'+teamAttr(team,s.sport)+'>'+esc(name)+' ›</button><button type="button" data-se-tab="games">Jogos da equipa ›</button></section>';
}
/* Basketball entity profiles. Provider season averages, verified match logs and standings.
   Never reuse a pair-slug for a different date, or interpret a missing box score as zero. */
const basketPositions=["Base","Base lançador","Extremo","Extremo-poste","Poste","Outros"];
function basketPosition(p){const map={PG:"Base",G:"Base",GUARD:"Base",POINTGUARD:"Base",BASE:"Base",SG:"Base lançador",SHOOTINGGUARD:"Base lançador",BASELANCADOR:"Base lançador",SF:"Extremo",F:"Extremo",FORWARD:"Extremo",SMALLFORWARD:"Extremo",EXTREMO:"Extremo",PF:"Extremo-poste",POWERFORWARD:"Extremo-poste",EXTREMOPOSTE:"Extremo-poste",C:"Poste",CENTER:"Poste",CENTRE:"Poste",POSTE:"Poste"};return [p?.position,p?.position_code].map(v=>map[norm(v).toUpperCase()]).find(Boolean)||"Outros";}
function basketMeta(p){const height=statNumber(p,["height_cm"]),age=statNumber(p,["age"]),weight=statNumber(p,["weight_kg"]),pos=basketPosition(p),n=p?.number??p?.shirt_number??p?.jersey_number;
 return [pos!=="Outros"?pos:"",n!=null&&String(n).trim()!==""?"N.º "+n:"",height!==null&&height>0?fmtStat(height)+" cm":"",weight!==null&&weight>0?fmtStat(weight)+" kg":"",age!==null&&age>0?fmtStat(age)+" anos":"",str(p?.country)].filter(Boolean);
}
function basketTeamSide(m,t){const h=str(m.home_slug||m.home_team_slug),a=str(m.away_slug||m.away_team_slug),matches=(slug,name)=>valid(t.slug)&&valid(slug)?slug.toLowerCase()===t.slug.toLowerCase():!!t.name&&norm(name)===norm(t.name);const home=matches(h,m.home),away=matches(a,m.away);return home===away?"":home?"home":"away";}
function basketRecent(rows,t,count=10){const seen=new Set(),out=[];
 for(const m of list(rows).filter(m=>status(m)==="finished"&&Number.isFinite(Date.parse(m.time))&&Date.parse(m.time)<=Date.now()+60000).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))){
  const side=basketTeamSide(m,t),hs=statNumber(m,["home_score"]),as=statNumber(m,["away_score"]);if(!side||hs===null||as===null||hs===as)continue;
  const key=[str(m.home_slug||m.home),str(m.away_slug||m.away),Date.parse(m.time)].join("|");if(seen.has(key))continue;seen.add(key);
  const own=side==="home"?hs:as,opp=side==="home"?as:hs;
  out.push({m,side,own,opp,result:own>opp?"V":"D",opponent:str(side==="home"?m.away:m.home),logo:side==="home"?m.away_logo:m.home_logo});if(out.length===count)break;
 }return out;
}
function basketTeamOverview(s,t){const n=s.basketFormCount===5?5:10,rows=basketRecent(s.data?.matches,t,n),comp=list(s.data?.matches).find(m=>m.competition_slug),wins=rows.filter(r=>r.result==="V").length;
 let out='<div class="se-basket-card"><div class="se-basket-head"><h3>Forma recente</h3><div class="se-basket-toggle" role="group" aria-label="Número de jogos">'+[5,10].map(i=>'<button type="button" data-se-basket-count="'+i+'" aria-pressed="'+(i===n)+'">'+i+' jogos</button>').join("")+'</div></div>';
 if(rows.length){const avg=k=>fmtStat(rows.reduce((a,r)=>a+r[k],0)/rows.length,1);out+='<div class="se-basket-grid">'+metricCard("Vitórias",wins)+metricCard("Derrotas",rows.length-wins)+metricCard("Pontos / jogo",avg("own"))+metricCard("Sofridos / jogo",avg("opp"))+'</div><div class="se-basket-form" aria-label="Últimos resultados, do mais recente para o mais antigo">'+rows.map(r=>'<span class="se-basket-result '+(r.result==="V"?"win":"loss")+'" title="'+esc(r.opponent+" · "+r.own+"–"+r.opp)+'">'+r.result+'</span>').join("")+'</div><p class="se-perf-note">Últimos '+rows.length+' jogos terminados com marcador válido. Não corresponde à época completa.</p>';}else out+=empty("Sem resultados recentes confirmados");
 out+='</div>';
 if(comp)out+='<button type="button" class="se-basket-league" data-se-tab="standings">'+pic(comp.competition_logo,comp.competition)+'<span><small>Competição</small><b>'+esc(comp.competition)+'</b></span><span aria-hidden="true">›</span></button>';
 return out+heading("Últimos resultados","results")+matches(s,"finished",5)+heading("Próximos jogos","calendar")+matches(s,"upcoming",4);
}
function basketSeason(s){const stats=s.data?.season_stats;return stats&&!Array.isArray(stats)&&typeof stats==="object"&&["games","ppg","rpg","apg","mpg","fg_pct"].some(k=>statNumber(stats,[k])!==null)?stats:null;}
const basketSeasonMetrics=[["Pontos / jogo","ppg"],["Ressaltos / jogo","rpg"],["Assistências / jogo","apg"],["Minutos / jogo","mpg"],["Roubos / jogo","spg"],["Desarmes / jogo","bpg"],["Jogos","games"]];
function basketPlayerOverview(s){const p={...s.hint,...Object.fromEntries(Object.entries(s.data?.player||{}).filter(([,v])=>v!=null&&v!==""))},t=s.team||{},season=basketSeason(s),details=basketMeta(p);let out='';
 if(details.length)out+='<div class="se-basket-bio">'+details.map(v=>'<span>'+esc(v)+'</span>').join("")+'</div>';
 if(t.name&&valid(t.slug))out+='<button type="button" class="se-basket-league"'+teamAttr(t,s.sport)+'>'+pic(t.logo,t.name)+'<span><small>Equipa associada à consulta</small><b>'+esc(t.name)+'</b></span><span aria-hidden="true">›</span></button>';
 if(season){
  const cards=basketSeasonMetrics.map(([label,k])=>({label,k,n:statNumber(season,[k])})).filter(x=>x.n!==null);
  out+='<div class="se-basket-card"><div class="se-basket-head"><h3>Médias da época</h3>'+(season.season?'<small>'+esc(season.season)+'</small>':'')+'</div><div class="se-basket-grid">'+cards.map(x=>metricCard(x.label,fmtStat(x.n,1),x.k==="ppg"?"is-goals":"")).join("")+'</div><p class="se-perf-note">Médias fornecidas pela fonte'+(season.season?".":", sem indicação da época nem da competição.")+'</p></div>';
  const shots=[["Lançamentos de campo","fg_pct"],["Triplos","tp_pct"],["Lances livres","ft_pct"]].map(([label,k])=>({label,n:statNumber(season,[k])})).filter(x=>x.n!==null&&x.n<=100);
  if(shots.length)out+='<div class="se-basket-card"><h3>Eficácia de lançamento</h3><div class="se-basket-shot-list">'+shots.map(x=>'<div><div><span>'+esc(x.label)+'</span><b>'+esc(fmtStat(x.n,1))+'%</b></div><div class="se-basket-track"><i style="width:'+x.n+'%"></i></div></div>').join("")+'</div></div>';
 }else out+=performanceStats(s);
 out+=basketPlayerLogs(s,true);return out;
}
function basketStandingsGroups(payload){return list(payload?.data?.tables||payload?.tables).map(g=>({label:str(g.group).replace(/Eastern Conference/i,"Conferência Este").replace(/Western Conference/i,"Conferência Oeste"),rows:list(g.rows)})).filter(g=>g.rows.length);}
function basketWinPct(r){const raw=str(r.win_pct).trim();if(/^\.?\d+(?:\.\d+)?%?$/.test(raw)){const n=Number(raw.replace("%",""));if(Number.isFinite(n)&&n>=0&&n<=100)return fmtStat(raw.endsWith("%")?n:n<=1?n*100:n,1)+"%";}const w=statNumber(r,["w"]),l=statNumber(r,["l"]);return w!==null&&l!==null&&w+l>0?fmtStat(w/(w+l)*100,1)+"%":"—";}
function basketStandings(s,t){if(s.basketTableLoading)return '<div class="se-loading" role="status"><i></i> A consultar classificação…</div>';
 if(s.basketTableError)return empty("Classificação indisponível",s.basketTableError)+'<button type="button" class="se-retry" data-se-basket-table>↻ Tentar novamente</button>';
 const payload=s.basketTable,groups=basketStandingsGroups(payload);if(!groups.length)return empty("Classificação não disponível","Não foi publicada uma tabela nesta competição.");
 const same=r=>valid(r.team_slug)?r.team_slug===t.slug:norm(r.team)===norm(t.name);
 const row=groups.flatMap(g=>g.rows).find(same);
 return '<div class="se-basket-card"><h3>'+esc(payload?.data?.competition||"Classificação")+'</h3>'+(row?'<div class="se-basket-grid">'+metricCard("Posição",row.pos??"—")+metricCard("Vitórias",row.w??"—")+metricCard("Derrotas",row.l??"—")+metricCard("% vitórias",basketWinPct(row))+'</div>':'')+'</div>'+groups.map(g=>'<div class="se-basket-standings"><h3>'+esc(g.label||"Classificação")+'</h3><div class="se-table-wrap"><table class="se-table"><thead><tr><th>#</th><th>Equipa</th><th>J</th><th>V</th><th>D</th><th>V%</th><th title="Jogos atrás do líder">GB</th></tr></thead><tbody>'+g.rows.map(r=>'<tr'+(same(r)?' class="se-basket-current"':'')+'><td>'+esc(r.pos??"—")+'</td><td><button type="button" class="se-basket-table-team"'+teamAttr({name:r.team,slug:r.team_slug,logo:r.team_logo},s.sport)+'>'+pic(r.team_logo,r.team)+'<b>'+esc(r.team)+'</b></button></td>'+[r.p,r.w,r.l,basketWinPct(r),r.games_back].map(v=>'<td>'+esc(v??"—")+'</td>').join("")+'</tr>').join("")+'</tbody></table></div></div>').join("")+'<p class="se-note">J: jogos · V: vitórias · D: derrotas · V%: percentagem de vitórias · GB: jogos atrás do líder.</p>';
}
async function loadBasketTable(s,force=false){if(s.basketTableLoading||(!force&&s.basketTable))return;const slug=list(s.data?.matches).find(m=>valid(m.competition_slug))?.competition_slug;if(!valid(slug)){s.basketTableError="Competição não identificada.";if(current()===s)draw();return;}
 s.basketTableLoading=true;s.basketTableError="";if(current()===s)draw();
 try{const r=await fetch("/api/league?"+new URLSearchParams({sport:"basketball",slug,section:"table"}),{signal:AbortSignal.timeout(13000)});if(!r.ok)throw Error("Não foi possível consultar a tabela.");s.basketTable=await r.json();}catch(e){s.basketTableError=e.message;}finally{s.basketTableLoading=false;if(current()===s&&s.tab==="standings")draw();}
}
const basketDetailsCache=new Map();
function basketFixtureRef(m){const id=str(m.id||m.match_id),slug=str(m.slug||String(m.url||"").split("/").filter(Boolean).at(-1));return valid(id)&&!id.includes("-vs-")?{id}:valid(slug)?{slug}:null;}
function basketVerifiedDetail(payload,fixture,t){const m=payload?.match||payload?.data?.match||payload?.data,side=m&&basketTeamSide(m,t),fs=basketTeamSide(fixture,t);
 if(!side||!fs||status(m)!=="finished"||!Number.isFinite(Date.parse(m.time))||Math.abs(Date.parse(m.time)-Date.parse(fixture.time))>60000)return null;
 const opp=(row,side)=>norm(side==="home"?row.away_slug||row.away:row.home_slug||row.home);
 if(opp(m,side)!==opp(fixture,fs))return null;
 const own=(row,side)=>statNumber(row,[side+"_score"]),other=(row,side)=>statNumber(row,[side==="home"?"away_score":"home_score"]);
 if(own(m,side)!==own(fixture,fs)||other(m,side)!==other(fixture,fs))return null;
 const rows=list(m.box_score?.[side]||m.boxScore?.[side]);return rows.length?{rows,time:m.time,opponent:str(side==="home"?m.away:m.home),logo:side==="home"?m.away_logo:m.home_logo,fixture}:null;
}
async function basketMatchDetail(fixture,t){const ref=basketFixtureRef(fixture);if(!ref)return null;const k=[t.slug,fixture.time,ref.id||ref.slug].join("|"),old=basketDetailsCache.get(k);if(old&&Date.now()-old.at<300000)return old.detail;
 const r=await fetch("/api/live-detail?"+new URLSearchParams({sport:"basketball",...ref}),{signal:AbortSignal.timeout(10500)});if(!r.ok)throw Error("Detalhe indisponível");const detail=basketVerifiedDetail(await r.json(),fixture,t);
 if(detail){if(basketDetailsCache.size>=80)basketDetailsCache.delete(basketDetailsCache.keys().next().value);basketDetailsCache.set(k,{detail,at:Date.now()});}return detail;
}
function basketPlayed(p){const time=str(p?.min);return (/^\d+:\d{2}$/.test(time)?time.split(":").some(x=>Number(x)>0):(statNumber(p,["min"])||0)>0)||["pts","reb","ast","stl","blk","fga","fta","pf","to"].some(k=>(statNumber(p,[k])||0)>0);}
function basketLogPlayer(record,s){const player=playerFormIdentity(record.rows,s);if(!player||!basketPlayed(player))return null;const p=player;return {...record,p};}
async function loadBasketLogs(s,force=false){if(s.basketLogsLoading||(!force&&s.basketLogs))return;const t=s.team||{};if(!valid(t.slug)){s.basketLogs={rows:[],attempted:0,failed:0};if(current()===s)draw();return;}
 s.basketLogsLoading=true;s.basketLogsError="";if(current()===s)draw();
 try{const team=await get("team","basketball",t.slug);const games=basketRecent(team.matches,t,5);const results=await Promise.allSettled(games.map(r=>basketMatchDetail(r.m,t)));const rows=results.filter(r=>r.status==="fulfilled"&&r.value).map(r=>basketLogPlayer(r.value,s)).filter(Boolean);s.basketLogs={rows,attempted:games.length,failed:results.filter(r=>r.status==="rejected"||!r.value).length};s.teamData=team;}catch(e){s.basketLogsError=e.message;}finally{s.basketLogsLoading=false;if(current()===s&&["stats","games"].includes(s.tab))draw();}
}
function basketPlayerLogs(s,preview=false){let out='<div class="se-basket-card"><div class="se-basket-head"><h3>Últimos jogos do jogador</h3>'+(preview?'<button type="button" data-se-tab="games">Ver jogos ›</button>':'')+'</div>';
 if(s.basketLogsLoading)return out+'<div class="se-loading" role="status"><i></i> A verificar estatísticas dos últimos jogos…</div></div>';
 if(s.basketLogsError)return out+empty("Não foi possível consultar os jogos",s.basketLogsError)+'<button type="button" class="se-retry" data-se-basket-logs>↻ Tentar novamente</button></div>';
 if(!s.basketLogs)return out+'<p class="se-perf-note">Consulta até 5 jogos terminados da equipa e as estatísticas do jogador identificado no marcador individual.</p><button class="se-form-action" type="button" data-se-basket-logs>Consultar últimos jogos ›</button></div>';
 const {rows,attempted,failed}=s.basketLogs;
 if(!rows.length)return out+empty("Sem participações confirmadas",attempted?"Não foram encontradas estatísticas individuais com identidade e data verificadas.":"Não existem jogos terminados para a equipa associada.")+(failed?'<p class="se-perf-note">'+failed+' encontro(s) sem cobertura verificável.</p>':'')+'</div>';
 const metrics=[["Pontos","pts"],["Ressaltos","reb"],["Assistências","ast"]];out+='<div class="se-basket-grid">'+metrics.map(([label,k])=>{const values=rows.map(r=>statNumber(r.p,[k])).filter(v=>v!==null);return values.length?metricCard(label+" / jogo",fmtStat(values.reduce((a,b)=>a+b,0)/values.length,1)):"";}).join("")+'</div>';
 out+='<div class="se-table-wrap"><table class="se-table se-basket-log"><thead><tr><th>Adversário</th><th>MIN</th><th>PTS</th><th>RES</th><th>AST</th><th>3P</th></tr></thead><tbody>'+rows.map(r=>{const i=s.matchRows.push(r.fixture)-1;return '<tr><td><button type="button" class="se-basket-table-team" data-se-match="'+i+'">'+pic(r.logo,r.opponent)+'<span><b>'+esc(r.opponent)+'</b><small>'+esc(date(r.time))+'</small></span></button></td>'+["min","pts","reb","ast","tpm"].map(k=>'<td>'+esc(r.p[k]??"—")+'</td>').join("")+'</tr>';}).join("")+'</tbody></table></div><p class="se-perf-note">'+rows.length+' de '+attempted+' jogos consultados com participação identificada. '+(failed?failed+' sem detalhe verificável. ':'')+'Médias apenas dos valores publicados nesses jogos.</p></div>';
 return out;
}
function basketRosterView(s,t){const raw=list(s.data?.squad),q=norm(s.rosterQuery),pos=s.rosterPosition||"",players=raw.filter(p=>(!pos||basketPosition(p)===pos)&&(!q||norm(p.name).includes(q)||String(p.number??p.jersey_number??"")===q));
 return '<div class="se-roster-controls"><label class="se-roster-search"><span class="se-roster-search-icon" aria-hidden="true"></span><input type="search" data-se-roster-search aria-label="Pesquisar jogador por nome ou número" placeholder="Pesquisar jogador…" value="'+esc(s.rosterQuery||"")+'"></label><label class="se-roster-select"><span class="se-sr-only">Posição</span><select data-se-roster-position aria-label="Filtrar por posição"><option value="">Todas as posições</option>'+basketPositions.map(p=>'<option value="'+esc(p)+'"'+(pos===p?' selected':'')+'>'+esc(p)+'</option>').join("")+'</select></label></div><div class="se-roster-results">'+basketRosterRows(s,t,players,raw.length)+'</div>';
}
function basketRosterRows(s,t,players,total){const recent=s.basketRoster;let out='<p class="se-roster-count" role="status">'+players.length+' de '+total+' jogadores na lista da fonte</p>';
 if(recent?.rows?.length){const played=recent.rows.filter(basketPlayed);out+='<div class="se-basket-card"><h3>Participação verificada no último jogo encontrado</h3><p class="se-perf-note">'+esc(recent.opponent)+' · '+esc(date(recent.time))+' · '+played.length+' jogadores com participação registada</p><div class="se-list">'+played.map(p=>{const found=list(s.data?.squad).filter(x=>norm(x.name)===norm(p.name));const meta=found.length===1?found[0]:{};return {...meta,...p,slug:meta.slug||p.slug};}).filter(p=>(!s.rosterPosition||basketPosition(p)===s.rosterPosition)&&(!norm(s.rosterQuery)||norm(p.name).includes(norm(s.rosterQuery))||str(p.number)===norm(s.rosterQuery))).map(p=>basketRosterPerson(p,t,"Jogou · "+(p.pts??"—")+" PTS")).join("")+'</div></div>';}
 if(s.basketRosterLoading)out+='<p class="se-perf-note" role="status">A verificar o último jogo…</p>';else if(!recent)out+=(s.basketRosterError?'<p class="se-perf-note">Nenhum dos últimos encontros tinha detalhe verificável.</p>':"")+'<button class="se-form-action" type="button" data-se-basket-roster>Verificar jogadores no último jogo ›</button>';
 out+=heading("Plantel fornecido");
 if(!players.length)return out+empty("Nenhum jogador encontrado");
 out+=basketPositions.map(pos=>{const list=players.filter(p=>basketPosition(p)===pos).sort((a,b)=>str(a.name).localeCompare(str(b.name),"pt"));return list.length?'<div class="se-roster-group"><h4>'+esc(pos)+' <span>'+list.length+'</span></h4><div class="se-list">'+list.map(p=>basketRosterPerson(p,t)).join("")+'</div></div>':"";}).join("");
 return out+'<p class="se-note">Lista do fornecedor: pode estar desatualizada. A participação num jogo não confirma o contrato atual; a ausência não significa saída.</p>';
}
function basketRosterPerson(p,t,prefix=""){return '<button type="button" class="se-person"'+playerAttr(p,t,"basketball")+'>'+pic(p.logo,p.name)+'<span><b>'+esc(p.name)+'</b><small>'+esc([prefix,...basketMeta(p)].filter(Boolean).join(" · ")||"Posição não indicada")+'</small></span><span aria-hidden="true">›</span></button>';}
async function loadBasketRoster(s){if(s.basketRosterLoading)return;s.basketRosterLoading=true;draw();const t=s.data?.team||{slug:s.slug,name:s.name};
 try{for(const r of basketRecent(s.data?.matches,t,3)){try{const d=await basketMatchDetail(r.m,t);if(d){s.basketRoster=d;break;}}catch{}}if(!s.basketRoster)s.basketRosterError=true;}finally{s.basketRosterLoading=false;if(current()===s&&s.tab==="squad")draw();}
}

function heading(t,tab){return '<div class="se-section-head"><h3>'+esc(t)+'</h3>'+(tab?'<button type="button" data-se-tab="'+tab+'">Ver todos ›</button>':'')+'</div>'}
/* Individual performance: show only reported numbers and ratios from the same scope. */
const footballMetrics=[["Jogos",["matches","appearances","games_played"]],["Golos",["goals","goals_total"]],["Assistências",["assists","assists_total"]],["Minutos",["minutes","minutes_played"]],["Avaliação",["rating","average_rating"]],["Remates",["shots","total_shots"]],["Remates à baliza",["shots_on_target"]],["Cartões amarelos",["yellow_cards"]],["Cartões vermelhos",["red_cards"]],["Defesas",["saves","goalkeeper_saves"]],["Desarmes",["tackles"]],["Interceções",["interceptions"]]];
const basketballMetrics=[["Jogos",["matches","appearances","games_played"]],["Pontos",["points","points_total"]],["Assistências",["assists","assists_total"]],["Ressaltos",["rebounds","total_rebounds"]],["Minutos",["minutes","minutes_played"]],["Avaliação",["rating","average_rating"]],["Roubos de bola",["steals"]],["Desarmes de lançamento",["blocks"]]];
function statNumber(v,keys){
 for(const key of keys){const raw=v?.[key];if(typeof raw!=="number"&&typeof raw!=="string")continue;
  const t=String(raw).trim();if(!/^\d+(?:[.,]\d+)?$/.test(t))continue;
  const n=Number(t.replace(",","."));if(Number.isFinite(n)&&n>=0)return n;
 }
 return null;
}
const fmtStat=(n,d=0)=>n.toLocaleString("pt-PT",{maximumFractionDigits:d,minimumFractionDigits:0});
function metricCard(label,value,cls=""){return '<div class="se-perf-metric '+cls+'"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';}
function metricBars(rows,kind=""){
 const max=Math.max(1,...rows.map(r=>r.value));
 return '<div class="se-perf-bars '+kind+'">'+rows.map(r=>'<div class="se-perf-bar-row"><div class="se-perf-bar-label"><span>'+esc(r.label)+'</span><b>'+esc(fmtStat(r.value,2))+'</b></div><div class="se-perf-track" aria-hidden="true"><span class="'+(r.secondary?'is-secondary':'')+'" style="width:'+Math.min(100,r.value/max*100).toFixed(2)+'%"></span></div></div>').join("")+'</div>';
}
function performanceStats(s){
 const v=s.data?.stats||{},football=s.sport==="football",defs=football?footballMetrics:basketballMetrics;
 const rows=defs.map(([label,keys])=>({label,value:statNumber(v,keys)})).filter(r=>r.value!==null&&(r.label!=="Avaliação"||r.value>0));
 const actual=str(v.team),t=s.team||{},slug=v.team_slug||((!actual||norm(actual)===norm(t.name))?t.slug:""),competition=str(v.competition),season=str(v.season||v.season_name||v.year);
 let out='<div class="se-performance">';
 if(actual){
  const logo=v.team_logo||(norm(actual)===norm(t.name)?t.logo:""),inside=pic(logo,actual)+'<span><small>Equipa da estatística</small><b>'+esc(actual)+'</b></span>';
  out+=valid(slug)?'<button class="se-perf-club" type="button"'+teamAttr({slug,name:actual,logo},s.sport)+'>'+inside+'<span aria-hidden="true">›</span></button>':'<div class="se-perf-club">'+inside+'</div>';
 }
 out+='<div class="se-perf-heading"><h3>'+esc(competition||"Estatísticas disponíveis")+'</h3>'+(season?'<span>'+esc(season)+'</span>':'')+'</div>';
 if(!rows.length)out+=empty("Estatísticas individuais não disponíveis","A fonte não publicou números para este perfil.");
 else{
  out+='<div class="se-perf-grid">'+rows.map(r=>metricCard(r.label,fmtStat(r.value,2),r.label==="Avaliação"?"is-rating":r.label==="Golos"?"is-goals":"")).join("")+'</div>';
  if(football){
   const goals=statNumber(v,footballMetrics[1][1]),assists=statNumber(v,footballMetrics[2][1]),games=statNumber(v,footballMetrics[0][1]),minutes=statNumber(v,footballMetrics[3][1]);
   const contributions=[{label:"Golos",value:goals},{label:"Assistências",value:assists,secondary:true}].filter(r=>r.value!==null);
   if(contributions.length){
    const both=goals!==null&&assists!==null,total=both?goals+assists:null,derived=[];
    if(both&&minutes!==null&&minutes>0)derived.push(metricCard("G + A / 90 min",fmtStat(total*90/minutes,2)));
    if(minutes!==null&&games!==null&&games>0)derived.push(metricCard("Min / jogo",fmtStat(minutes/games,1)));
    out+='<div class="se-perf-panel"><div class="se-perf-panel-head"><h3>Contributo ofensivo</h3>'+(both?'<div class="se-perf-total"><strong>'+esc(fmtStat(total,2))+'</strong><span>G + A</span></div>':'')+'</div>'+metricBars(contributions)+(derived.length?'<div class="se-perf-derived">'+derived.join("")+'</div>':'')+'</div>';
   }
  }
  out+='<p class="se-perf-note">Números da competição apresentada pela fonte, não totais de carreira.</p>';
 }
 if(football&&valid(slug))out+=playerFormPanel(s);
 if(historyRows(s).length)out+=heading("Por época / competição","career")+history(s);
 return out+'</div>';
}
function formPlayerSlug(p){return str(p?.player_slug||p?.slug||p?.player?.slug);}
function playerFormIdentity(rows,s){
 const unique=rows.filter(p=>valid(formPlayerSlug(p))&&formPlayerSlug(p).toLowerCase()===s.slug.toLowerCase());
 if(unique.length===1)return unique[0];if(unique.length>1)return null;
 const name=norm(s.data?.player?.name||s.name);
 const matches=rows.filter(p=>name&&norm(p.name||p.player_name||p.player||p.full_name)===name);
 return matches.length===1&&!valid(formPlayerSlug(matches[0]))?matches[0]:null;
}
function playerMatchRating(payload,slug,s,fixture){
 const m=payload?.match||payload?.data?.match||payload?.data||payload,l=m?.lineups;
 if(!l||!(l.confirmed===true||l.confirmed===1||l.confirmed==="true"))return null;
 const side=m.home_slug===slug?"home":m.away_slug===slug?"away":"";
 if(!side)return null;
 const rows=[...list(l[side+"_xi"]),...list(l[side+"_subs"])];
 const p=playerFormIdentity(rows,s);if(!p)return null;
 const rating=statNumber(p,["rating","match_rating","player_rating"]);
 if(rating===null||rating<=0||rating>10)return null;
 return {rating,time:m.time||fixture.time,opponent:str(side==="home"?m.away||fixture.away:m.home||fixture.home)||"Adversário"};
}
function playerFormPanel(s){
 let panel='<div class="se-perf-panel se-form-panel"><div class="se-perf-panel-head"><div><h3>Forma recente</h3><p>Até 5 jogos terminados da equipa associada</p></div></div>';
 if(s.formLoading)return panel+'<div class="se-loading" role="status"><i></i> A consultar avaliações…</div></div>';
 if(s.formError)return panel+'<p class="se-perf-note" role="status">Não foi possível consultar as avaliações agora.</p><button class="se-form-action" type="button" data-se-player-form>↻ Tentar novamente</button></div>';
 if(!s.formData)return panel+'<button class="se-form-action" type="button" data-se-player-form>Consultar avaliações recentes <span aria-hidden="true">›</span></button></div>';
 const {rows,attempted,failed}=s.formData;
 if(!rows.length)return panel+empty("Sem avaliações individuais disponíveis",attempted?"Não foram encontradas avaliações confirmadas do jogador nos "+attempted+" encontros consultados.":"Não existem jogos terminados recentes da equipa na fonte.")+(failed?'<p class="se-perf-note">'+failed+' encontro(s) não puderam ser consultados.</p><button class="se-form-action" type="button" data-se-player-form>↻ Tentar novamente</button>':"")+'</div>';
 const average=rows.reduce((sum,r)=>sum+r.rating,0)/rows.length;
 const items=rows.map(r=>'<div class="se-form-row"><div class="se-form-meta"><span><strong>'+esc(r.opponent)+'</strong><small>'+esc(date(r.time))+'</small></span><b>'+esc(fmtStat(r.rating,2))+'</b></div><div class="se-perf-track" aria-hidden="true"><span style="width:'+(r.rating*10).toFixed(1)+'%"></span></div></div>').join("");
 return panel+'<div class="se-form-average"><div><small>Média das avaliações disponíveis</small><strong>'+esc(fmtStat(average,2))+'<span> / 10</span></strong></div><span>'+rows.length+' / '+attempted+' jogos</span></div><div class="se-form-rows">'+items+'</div><p class="se-perf-note">Apenas avaliações identificadas nos alinhamentos confirmados; jogos sem avaliação não contam para a média.'+(failed?' '+failed+' encontro(s) não puderam ser consultados.':'')+'</p></div>';
}
async function loadPlayerForm(s){
 if(s.kind!=="player"||s.sport!=="football"||s.formLoading)return;
 const st=s.data?.stats||{},actual=str(st.team),slug=st.team_slug||((!actual||norm(actual)===norm(s.team?.name))?s.team?.slug:"");
 if(!valid(slug)||!valid(s.slug))return;
 s.formLoading=true;s.formError="";if(current()===s&&s.tab==="stats")draw();
 try{
  const team=await get("team",s.sport,slug);
  const games=list(team.matches).filter(m=>status(m)==="finished"&&Number.isFinite(Date.parse(m.time))&&Date.parse(m.time)<=Date.now()+60000&&Date.parse(m.time)>=Date.now()-60*86400000).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
  const seen=new Set(),recent=[];
  for(const m of games){const id=String(m.id||m.match_id||String(m.url||"").split("/").filter(Boolean).at(-1)||"");
   if(!valid(id)||seen.has(id))continue;seen.add(id);recent.push({id,m});if(recent.length===5)break;
  }
  const results=await Promise.allSettled(recent.map(async ({id,m})=>{
   const r=await fetch("/api/live-detail?"+new URLSearchParams({sport:s.sport,id}),{signal:AbortSignal.timeout(10500)});
   if(!r.ok)throw Error("Avaliação indisponível");
   return playerMatchRating(await r.json(),slug,s,m);
  }));
  const rows=results.filter(r=>r.status==="fulfilled"&&r.value).map(r=>r.value).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
  s.formData={rows,attempted:recent.length,failed:results.filter(r=>r.status==="rejected").length};
 }catch(e){s.formError=e.message||"Erro na consulta";}finally{s.formLoading=false;if(current()===s&&s.tab==="stats")draw();}
}
function historyRows(s){const d=s.data||{},rows=[...list(d.career),...list(d.season_stats)];if(!rows.length&&d.season_stats&&typeof d.season_stats==="object"&&!Array.isArray(d.season_stats)){for(const [season,value] of Object.entries(d.season_stats)){for(const row of Array.isArray(value)?list(value):value&&typeof value==="object"?[value]:[]){if(row.team||row.club||row.competition)rows.push({...row,season:row.season||season});}}}return rows;}

function careerDate(x){if(!x?.label)return "—";const p=x.label.split("-");return p.length===3?p[2]+"/"+p[1]+"/"+p[0]:p.length===2?p[1]+"/"+p[0]:p[0];}
function wdPeriod(r){if(r.start&&r.end)return r.start.year===r.end.year?r.start.year:r.start.year+" – "+r.end.year;if(r.start)return "Desde "+r.start.year;if(r.end)return "Até "+r.end.year;return "Período não indicado";}
const careerTeamKey=v=>norm(str(v).replace(/\b(?:football club|futebol clube|futebol club|f\.?\s*c\.?|a\.?\s*f\.?\s*c\.?)$/i,"").trim());
function careerLabel(r){const canonical=norm(r.team);const common={olympiquedemarseille:"Marseille",olympiquegymnasteclubdenicecotedazur:"OGC Nice",associationsportivedesaintetienneloire:"Saint-Étienne"};if(!r.national&&common[canonical])return common[canonical];let name=str(!r.national&&r.short&&r.short.length>3?r.short:r.team).trim();if(r.national){name=name.replace(/^(sele[cç][aã]o)\s+de\s+futebol\s+(sub[ -]?\d+)\s+(?:da|do|de)\s+(.+)$/i,(_,a,b,c)=>c+" · "+b.replace(/sub/i,"Sub").replace(/Sub\s*(\d+)/,"Sub-$1")).replace(/\s+de futebol(?=\s+sub|$)/i,"");}else name=name.replace(/\s+(?:football club|futebol club[e]?|f\.?\s*c\.?)$/i,"").trim();return name.charAt(0).toUpperCase()+name.slice(1)||str(r.team);}
// Match only corroborated team names or provider IDs, never a guessed crest.
const VERIFIED_UEFA_CAREER={"arsenal":"52280","chelsea":"52914","bayer04leverkusen":"50109","bayerleverkusen":"50109"};
function careerLogo(s,r){
 const name=careerLabel(r),key=careerTeamKey(r.team),st=s.data?.stats||{},t=s.team||{},candidates=[];
 const add=logo=>{try{const u=new URL(logo,location.origin);if(logo&&u.protocol==="https:"&&!candidates.includes(u.href))candidates.push(u.href);}catch{}};add(r.logo);
 if(careerTeamKey(st.team||t.name)===key)add(st.team_logo||(careerTeamKey(t.name)===key?t.logo:""));
 if(!r.national)for(const e of document.querySelectorAll("[data-sb-team][data-sb-name][data-sb-logo]")){if(careerTeamKey(e.dataset.sbName)===key)add(e.dataset.sbLogo);}
 const uefa=String(s.sport==="football"?(r.uefaId||(!r.national&&VERIFIED_UEFA_CAREER[key])||""):"");
 if(/^[1-9]\d{0,6}$/.test(uefa))add("https://img.uefa.com/imgml/TP/teams/logos/70x70/"+uefa+".png");
 const file=typeof r.image==="string"?r.image:"";
 if(file&&file.length<250)add("https://commons.wikimedia.org/wiki/Special:FilePath/"+encodeURIComponent(file)+"?width=72");
 const espn=String(r.espnId||"");
 if(s.sport==="football"&&/^[1-9]\d{0,8}$/.test(espn))add("https://a.espncdn.com/i/teamlogos/soccer/500/"+espn+".png");
 const img=candidates.length?'<img src="'+esc(candidates[0])+'" data-se-crest-fallback="'+esc(JSON.stringify(candidates.slice(1)))+'" alt="" loading="lazy" decoding="async">':"";
 const initials=name.split(/\s+/).slice(0,2).map(w=>w.charAt(0)).join("").toUpperCase();
 return '<span class="se-career-logo'+(r.national?' is-national':'')+'" aria-hidden="true"><span>'+esc(initials||"—")+'</span>'+img+'</span>';
}
function wdCredit(s){const id=s.careerData?.id;return '<p class="se-note">Fonte complementar: '+(/^Q[1-9]\d*$/.test(id||"")?'<a href="https://www.wikidata.org/wiki/'+esc(id)+'" target="_blank" rel="noopener">Wikidata</a>':'Wikidata')+'. Os totais históricos podem não incluir todas as competições. Imagens: SportScore / '+(s.sport==="football"?"UEFA / ESPN / ":"")+'<a href="https://commons.wikimedia.org/" target="_blank" rel="noopener">Wikimedia Commons</a>.</p>';}
function wdBusy(s){if(s.careerLoading||!s.careerData&&!s.careerError)return '<div class="se-loading" role="status"><i></i> A consultar historial complementar…</div>';if(s.careerError)return empty("Historial temporariamente indisponível","Não foi possível consultar a fonte complementar.")+'<button type="button" class="se-retry" data-se-career-retry>↻ Tentar novamente</button>';return empty("Historial não encontrado","Não foi possível identificar um registo inequívoco para este jogador.");}
// The current club can have an earlier contract start than later loan spells.
function wdCurrentClub(s,rows){
 const target=careerTeamKey(s.data?.stats?.team||s.team?.name);
 const candidates=rows.filter(r=>!r.national&&!r.end&&(r.current===true||!!target&&[r.team,r.short].some(v=>careerTeamKey(v)===target)));
 return candidates.sort((a,b)=>Number(b.matches!=null)+Number(b.goals!=null)-Number(a.matches!=null)-Number(a.goals!=null)||(b.start?.label||"").localeCompare(a.start?.label||""))[0]||null;
}
function wdOrdered(s,rows){
 const current=wdCurrentClub(s,rows);
 const sameIncomplete=r=>current&&r!==current&&!r.end&&!r.national&&r.matches==null&&r.goals==null&&(r.teamId&&r.teamId===current.teamId||careerTeamKey(r.team)===careerTeamKey(current.team));
 return {current,rows:rows.filter(r=>!sameIncomplete(r)).slice().sort((a,b)=>Number(b===current)-Number(a===current)||(b.end?.label||b.start?.label||"").localeCompare(a.end?.label||a.start?.label||"")||(b.start?.label||"").localeCompare(a.start?.label||""))};
}
function wdLastLoan(current,rows){
 if(!current?.start)return null;
 return rows.filter(r=>r.loan&&!r.national&&r.end?.label&&r.end.label>=current.start.label&&r!==current).sort((a,b)=>b.end.label.localeCompare(a.end.label))[0]||null;
}
function wdHistory(s){
 const raw=list(s.careerData?.rows);if(!raw.length)return wdBusy(s);
 const {current,rows}=wdOrdered(s,raw);
 if(s.sport==="basketball"){const group=(title,rs)=>rs.length?'<div class="se-career-section"><h3>'+esc(title)+'</h3><div class="se-career-sheet">'+rs.map(r=>'<article class="se-basket-career-line'+(r===current?' is-current':'')+'">'+careerLogo(s,r)+'<div class="se-career-name"><strong>'+esc(str(r.team))+'</strong><small>'+esc(wdPeriod(r))+(r===current?' · Equipa associada':"")+'</small></div>'+(r.matches!=null?'<span>'+esc(r.matches)+' J</span>':"")+'</article>').join("")+'</div></div>':"";return '<div class="se-career-content">'+group("Equipas",rows.filter(r=>!r.national))+group("Seleções",rows.filter(r=>r.national))+'</div>'+wdCredit(s);}
 const table=(title,rs)=>'<div class="se-career-section"><h3>'+esc(title)+'</h3><div class="se-career-sheet"><div class="se-career-head"><span>Equipa / período</span><span>Jogos</span><span>Golos</span></div>'+rs.map(r=>'<article class="se-career-line'+(r===current?' is-current':'')+'"><div class="se-career-team">'+careerLogo(s,r)+'<div class="se-career-name"><strong title="'+esc(r.team)+'">'+esc(careerLabel(r))+'</strong><small>'+esc(wdPeriod(r))+(r===current?' · <span class="se-current-label">Atual</span>':r.loan?' · <span class="se-loan-label">Empréstimo</span>':'')+'</small>'+(r.asOf?'<small class="se-career-date">Dados até '+esc(careerDate(r.asOf))+'</small>':'')+'</div></div><b class="se-career-value">'+esc(r.matches??"—")+'</b><b class="se-career-value se-career-goals">'+esc(r.goals??"—")+'</b></article>').join("")+'</div></div>';
 const clubs=rows.filter(r=>!r.national),nation=rows.filter(r=>r.national);
 return '<div class="se-career-content">'+(clubs.length?table("Clubes",clubs):"")+(nation.length?table("Seleções",nation):"")+'</div>'+wdCredit(s);
}
function wdTransfers(s){
 const raw=list(s.careerData?.rows).filter(r=>!r.national);if(!raw.length)return wdBusy(s);
 const {current,rows}=wdOrdered(s,raw);
 const lastLoan=wdLastLoan(current,rows);
 const past=rows.filter(r=>r!==current&&r.start).sort((a,b)=>b.start.label.localeCompare(a.start.label)||(b.end?.label||"").localeCompare(a.end?.label||""));
 const active=current?'<div class="se-current-club"><span class="se-current-label">'+(s.sport==="basketball"?"Equipa associada":"Clube atual")+'</span><div class="se-career-team">'+careerLogo(s,current)+'<div class="se-career-name"><strong>'+esc(careerLabel(current))+'</strong><small>'+(current.start?'Vínculo desde '+esc(careerDate(current.start)):'Data de entrada não indicada')+'</small>'+(lastLoan?'<small>Último empréstimo terminou '+esc(careerDate(lastLoan.end))+'</small>':'')+'</div></div></div>':"";
 const history=past.length?'<div class="se-career-sheet se-move-sheet">'+past.map(r=>'<article class="se-move-line"><time>'+esc(careerDate(r.start))+'</time><div class="se-career-team">'+careerLogo(s,r)+'<div class="se-career-name"><strong title="'+esc(r.team)+'">'+esc(careerLabel(r))+'</strong><small>'+(r.loan?'<span class="se-loan-label">Empréstimo</span>':'Entrada registada')+(r.loan&&r.end?' · Até '+esc(careerDate(r.end)):'')+'</small></div></div></article>').join("")+'</div>':"";
 return '<div class="se-career-content">'+active+(history?'<div class="se-career-section"><h3>Histórico de entradas</h3>'+history+'</div>':"")+'<p class="se-note se-career-intro">O historial não confirma todos os tipos, valores ou datas de transferência.</p></div>'+wdCredit(s);
}
async function loadCareer(s,force=false){
 if(s.kind!=="player"||s.careerLoading||(!force&&(s.careerData||s.careerError)))return;
 const native=s.tab==="career"?historyRows(s).length:list(s.data?.transfers).length;
 if(native)return;
 const player=s.data?.player||{},name=str(player.name||s.name),club=str(s.data?.stats?.team||s.team?.name),raw=str(player.birth_date||player.date_of_birth||player.birthdate||player.birthday),birth=/^\d{4}-\d{2}-\d{2}/.test(raw)?raw.slice(0,10):"";
 if(!name||(!club&&!birth)){s.careerData={status:"unmatched",rows:[]};if(current()===s)draw();return;}
 s.careerLoading=true;s.careerError="";if(current()===s)draw();
 try{const r=await fetch("/api/player-career?"+new URLSearchParams({name,club,birth,sport:s.sport}),{signal:AbortSignal.timeout(21000)}),p=await r.json();if(!r.ok||!p.data)throw Error(p.error||"Dados não disponíveis");s.careerData=p.data;}
 catch(e){s.careerError=e.message||"Erro na consulta";}finally{s.careerLoading=false;if(current()===s&&["career","transfers"].includes(s.tab))draw();}
}

function nativeCareerTeam(s,team,logo="",detail=""){const name=str(team)||"—",r={team:name,logo:logo||(typeof team==="object"&&team?team.logo||team.image||team.badge:"")};return '<span class="se-career-team se-native-team">'+careerLogo(s,r)+'<span class="se-career-name"><strong>'+esc(careerLabel(r))+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</span></span>';}
function history(s){const rows=historyRows(s).slice().sort((a,b)=>String(b.season||b.year||"").localeCompare(String(a.season||a.year||""),undefined,{numeric:true}));if(!rows.length)return wdHistory(s);if(s.sport==="basketball")return '<div class="se-table-wrap"><table class="se-table"><thead><tr><th>Época / equipa</th><th>Competição</th><th>J</th><th>PTS</th><th>RES</th><th>AST</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+nativeCareerTeam(s,r.team||r.club||r.team_name,r.team_logo||r.club_logo,str(r.season||r.year))+'</td><td>'+esc(str(r.competition||r.league)||"—")+'</td>'+[r.matches??r.appearances??r.games,r.points??r.pts,r.rebounds??r.reb,r.assists??r.ast].map(v=>'<td>'+esc(v??"—")+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';return '<div class="se-table-wrap"><table class="se-table"><thead><tr><th>Época / clube</th><th>Competição</th><th>J</th><th>G</th><th>A</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+nativeCareerTeam(s,r.team||r.club||r.team_name,r.team_logo||r.club_logo,str(r.season||r.year))+'</td><td>'+esc(str(r.competition||r.league)||"—")+'</td><td>'+esc(r.matches??r.appearances??"—")+'</td><td>'+esc(r.goals??"—")+'</td><td>'+esc(r.assists??"—")+'</td></tr>').join("")+'</tbody></table></div>';}
function transfers(s){const rows=list(s.data?.transfers).slice().sort((a,b)=>String(b.date||b.season||"").localeCompare(String(a.date||a.season||""),undefined,{numeric:true}));if(!rows.length&&s.kind==="player")return wdTransfers(s);return rows.length?'<div class="se-list">'+rows.map(r=>'<div class="se-transfer"><small>'+esc(r.date||r.season||"")+'</small><strong>'+esc(str(r.player||r.player_name||""))+'</strong><div class="se-native-transfer">'+nativeCareerTeam(s,r.from_team||r.from||r.club_from,r.from_logo||r.from_team_logo)+'<span aria-hidden="true">→</span>'+nativeCareerTeam(s,r.to_team||r.to||r.club_to,r.to_logo||r.to_team_logo)+'</div>'+(r.fee?'<small>'+esc(r.fee)+'</small>':'')+'</div>').join("")+'</div>':empty("Transferências não disponíveis","A fonte de dados atual não disponibiliza o histórico de transferências deste perfil.");}
const tabsTeam=[["overview","Resumo"],["results","Resultados"],["calendar","Calendário"],["squad","Plantel"],["transfers","Transferências"]],tabsPlayer=[["stats","Estatísticas"],["career","Carreira"],["games","Jogos da equipa"],["transfers","Transferências"]];
/* Confirmed matchday squads are newer evidence than the provider's general squad.
Do not infer that an absent player has left, or that a historical call-up is a current contract. */
const positionLabel=p=>({G:"Guarda-redes",GK:"Guarda-redes",D:"Defesa",DF:"Defesa",M:"Médio",MF:"Médio",F:"Avançado",FW:"Avançado",Goalkeeper:"Guarda-redes",Defender:"Defesa",Midfielder:"Médio",Forward:"Avançado"})[p.position_code||p.position]||str(p.position);
const playerKey=p=>valid(p.slug)?p.slug.toLowerCase():norm(p.name);
function confirmedRoster(payload,slug){
 const m=payload?.match||payload?.data?.match||payload?.data||payload;
 const l=m?.lineups;if(!l||!(l.confirmed===true||l.confirmed===1||l.confirmed==="true"))return null;
 const side=m.home_slug===slug?"home":m.away_slug===slug?"away":"";
 if(!side)return null;
 const starters=list(l[side+"_xi"]),subs=list(l[side+"_subs"]);
 if(!starters.length)return null;
 const rows=[...starters.map(p=>({...p,role:"Titular"})),...subs.map(p=>({...p,role:"Suplente"}))].filter(p=>p.name);
 return {time:m.time,opponent:side==="home"?m.away:m.home,rows};
}
async function recentRoster(s,force=false){
 if(s.sport!=="football"||!s.data||s.rosterLoading)return;
 const slug=s.data.team?.slug||s.slug,key=s.sport+"|"+slug,previous=rosterCache.get(key);
 if(!force&&previous&&Date.now()-previous.at<120000){s.roster=previous.data;if(current()===s&&s.tab==="squad")draw();return;}
 if(!force&&s.roster&&Date.now()-s.rosterAt<120000){if(current()===s&&s.tab==="squad")draw();return;}
 s.rosterLoading=true;
 if(current()===s&&s.tab==="squad")draw();
 try{
  let req=rosterPending.get(key);
  if(!req){
   const games=list(s.data.matches).filter(m=>["live","finished"].includes(status(m))&&Number.isFinite(Date.parse(m.time))&&Date.parse(m.time)<=Date.now()+60000&&Date.parse(m.time)>=Date.now()-45*86400000).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time)).slice(0,3);
   req=Promise.allSettled(games.map(async m=>{
    const id=String(m.id||m.match_id||String(m.url||"").split("/").filter(Boolean).at(-1)||"");
    if(!valid(id))return null;
    const response=await fetch("/api/live-detail?"+new URLSearchParams({sport:s.sport,id}),{signal:AbortSignal.timeout(10500)});
    if(!response.ok)throw Error("Alinhamento não disponível");
    const result=confirmedRoster(await response.json(),slug);
    return result;
   })).then(results=>{
    const records=results.filter(x=>x.status==="fulfilled"&&x.value).map(x=>x.value).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
    const data={records,attempted:games.length,failed:results.filter(x=>x.status==="rejected").length};
    if(rosterCache.size>=60)rosterCache.delete(rosterCache.keys().next().value);
    if(records.length)rosterCache.set(key,{data,at:Date.now()});return data;
   }).finally(()=>rosterPending.delete(key));
   rosterPending.set(key,req);
  }
  s.roster=await req;s.rosterAt=Date.now();
 }catch(e){if(!s.roster)s.roster={records:[],attempted:0,failed:1};}finally{s.rosterLoading=false;if(current()===s&&s.tab==="squad")draw();}
}
const ROSTER_POSITIONS=["Guarda-redes","Defesa","Médio","Avançado","Outros"];
const rosterPosition=p=>{const label=positionLabel(p);return ROSTER_POSITIONS.includes(label)?label:"Outros";};
function rosterFilter(players,query,position){
 const q=norm(query);
 return players.filter(p=>{
  const number=String(p.number??p.shirt_number??p.jersey_number??"");
  return (!position||rosterPosition(p)===position)&&(!q||norm(p.name).includes(q)||(number!==""&&number===q));
 });
}
function rosterList(players,team,sport,mode){
 const groups=new Map(),order=ROSTER_POSITIONS;
 for(const p of players){const group=sport==="football"?rosterPosition(p):(positionLabel(p)||"Outros");if(!groups.has(group))groups.set(group,[]);groups.get(group).push(p);}
 for(const rows of groups.values())rows.sort((a,b)=>{if(mode==="latest"&&a.role!==b.role)return a.role==="Titular"?-1:1;const number=p=>{const v=p.number??p.shirt_number??p.jersey_number;return v!=null&&v!==""&&Number.isFinite(Number(v))?Number(v):999;};return number(a)-number(b)||str(a.name).localeCompare(str(b.name),"pt",{sensitivity:"base"});});
 return [...groups].sort(([a],[b])=>(order.indexOf(a)<0?9:order.indexOf(a))-(order.indexOf(b)<0?9:order.indexOf(b))).map(([label,rows])=>'<div class="se-roster-group"><h4>'+esc(label)+' <span>'+rows.length+'</span></h4><div class="se-list">'+rows.map(p=>'<button type="button" class="se-person"'+playerAttr(p,team,sport)+'>'+pic(p.logo,p.name)+'<span><b>'+esc(p.name)+'</b><small>'+esc(mode==="latest"?[p.role,p.number!=null?"N.º "+p.number:""].filter(Boolean).join(" · "):mode==="recent"?["Convocado",date(p.lastSeen),p.number!=null?"N.º "+p.number:""].filter(Boolean).join(" · "):["Presença atual não confirmada",(p.number??p.shirt_number??p.jersey_number)!=null?"N.º "+(p.number??p.shirt_number??p.jersey_number):""].filter(Boolean).join(" · "))+'</small></span><span aria-hidden="true">›</span></button>').join("")+'</div></div>').join("");
}
function rosterResults(s,team){
 const raw=list(s.data?.squad),records=s.roster?.records||[],latest=records[0],seen=new Set(),recent=[];
 const getInfo=p=>{
  const byKey=raw.find(r=>playerKey(r)===playerKey(p));if(byKey)return byKey;
  const name=norm(p.name),byName=raw.filter(r=>name&&norm(r.name)===name&&(!valid(p.slug)||!valid(r.slug)));
  return byName.length===1?byName[0]:{};
 };
 const enrich=p=>{const base=getInfo(p);return {...base,...p,number:p.number??p.shirt_number??p.jersey_number??base.number??base.shirt_number??base.jersey_number,position_code:p.position_code||p.position||base.position_code||base.position,logo:p.logo||base.logo||"",slug:p.slug||base.slug||""};};
 const newest=latest?latest.rows.map(enrich).filter(p=>{const k=playerKey(p);if(!k||seen.has(k))return false;seen.add(k);return true;}):[];
 for(const rec of records.slice(1))for(const p of rec.rows){const row=enrich(p),k=playerKey(row);if(!k||seen.has(k))continue;seen.add(k);recent.push({...row,lastSeen:rec.time});}
 const unverified=raw.filter(p=>!seen.has(playerKey(p)));
 const query=s.rosterQuery||"",position=s.rosterPosition||"",filtering=!!(norm(query)||position);
 const confirmed=rosterFilter(newest,query,position),other=rosterFilter(recent,query,position),uncertain=rosterFilter(unverified,query,position);
 const all=newest.length+recent.length+unverified.length,visible=confirmed.length+other.length+uncertain.length;
 let out=filtering?'<p class="se-roster-count" role="status">'+visible+' de '+all+' jogadores</p>':"";
 if(filtering&&!visible){return out+empty("Nenhum jogador encontrado","Experimenta outro nome, número ou posição.")+(s.rosterLoading?'<p class="se-note">A verificar convocatórias…</p>':"");}
 if(!filtering||confirmed.length)out+=heading("Convocatória mais recente");
 if(latest&&(!filtering||confirmed.length))out+='<div class="se-roster-match"><span>Confirmada · '+esc(date(latest.time))+'</span><strong>vs '+esc(latest.opponent)+'</strong><span>'+newest.length+' jogadores</span></div>'+rosterList(confirmed,team,s.sport,"latest");
 else if(!filtering&&s.rosterLoading)out+='<div class="se-loading" role="status"><i></i> A verificar alinhamentos recentes…</div>';
 else if(!filtering)out+=empty("Sem convocatória recente confirmada","Não é possível verificar o plantel atual através dos jogos disponíveis.");
 if(other.length)out+=heading("Outros convocados recentes")+rosterList(other,team,s.sport,"recent");
 if(latest)out+='<p class="se-note">Verificado em '+records.length+' jogo'+(records.length===1?"":"s")+' com alinhamento confirmado nos últimos 45 dias. Uma convocatória não confirma o plantel inscrito, nem uma ausência significa saída do clube.</p>';
 if(s.rosterLoading&&latest)out+='<p class="se-note" role="status">A atualizar convocatórias…</p>';
 if(!s.rosterLoading)out+='<button type="button" class="se-retry" data-se-roster-refresh>↻ Atualizar convocatórias</button>';
 if(uncertain.length)out+='<details class="se-roster-unverified"'+(filtering||s.rosterUnverifiedOpen?' open':'')+'><summary>Lista do fornecedor por confirmar <span>'+uncertain.length+'</span></summary><p class="se-note">Pode estar desatualizada; estes jogadores não constam dos alinhamentos recentes verificados.</p>'+rosterList(uncertain,team,s.sport,"unverified")+'</details>';
 return out;
}
function rosterView(s,team){
 return '<div class="se-roster-controls"><label class="se-roster-search"><span class="se-roster-search-icon" aria-hidden="true"></span><input type="search" data-se-roster-search aria-label="Pesquisar jogador por nome ou número" placeholder="Pesquisar jogador…" autocomplete="off" value="'+esc(s.rosterQuery||"")+'"></label><label class="se-roster-select"><span class="se-sr-only">Posição</span><select data-se-roster-position aria-label="Filtrar por posição"><option value="">Todas as posições</option>'+ROSTER_POSITIONS.map(p=>'<option value="'+esc(p)+'"'+(s.rosterPosition===p?' selected':'')+'>'+esc(p)+'</option>').join("")+'</select></label></div><div class="se-roster-results">'+rosterResults(s,team)+'</div>';
}
function updateRosterFilters(e){
 const s=current(),target=e.target;if(!s||s.kind!=="team"||s.tab!=="squad"||!overlay?.contains(target))return;
 if(target.matches("[data-se-roster-search]"))s.rosterQuery=target.value;
 else if(target.matches("[data-se-roster-position]"))s.rosterPosition=target.value;
 else return;
 const t=s.data?.team||{},result=overlay.querySelector(".se-roster-results");
 if(result){const team={name:t.name||s.name,logo:t.logo||s.logo,slug:t.slug||s.slug};if(s.sport==="basketball"){const raw=list(s.data?.squad),q=norm(s.rosterQuery),pos=s.rosterPosition||"";result.innerHTML=basketRosterRows(s,team,raw.filter(p=>(!pos||basketPosition(p)===pos)&&(!q||norm(p.name).includes(q)||String(p.number??p.jersey_number??"")===q)),raw.length);}else result.innerHTML=rosterResults(s,team);}
}
document.addEventListener("input",e=>{if(e.target.matches?.("[data-se-roster-search]"))updateRosterFilters(e);});
document.addEventListener("change",e=>{if(e.target.matches?.("[data-se-roster-position]"))updateRosterFilters(e);});
function draw(){const s=current();if(!s||!overlay)return;const d=s.data||{},entity=s.kind==="team"?d.team:d.player,name=entity?.name||s.name,logo=entity?.logo||s.logo,t=s.team||{},stats=d.stats||{},tabs=s.sport==="basketball"?(s.kind==="team"?[...tabsTeam.slice(0,4),["standings","Classificação"],tabsTeam[4]]:[["stats","Estatísticas"],["games","Jogos"],["career","Carreira"],["transfers","Transferências"]]):s.kind==="team"?tabsTeam:tabsPlayer;
overlay.dataset.kind=s.kind;overlay.dataset.sport=s.sport;overlay.querySelector(".se-back").hidden=stack.length<2;overlay.querySelector(".se-head-label").textContent=s.kind==="team"?(s.sport==="basketball"?"Equipa":"Clube"):"Jogador";
overlay.querySelector(".se-hero").innerHTML=pic(logo,name)+"<div><h2>"+esc(name)+'</h2><p>'+esc(s.kind==="team"?str(entity?.country):[str(stats.team||t.name),str(stats.competition)].filter(Boolean).join(" · "))+'</p></div>';
if(s.kind==="team"&&valid(entity?.slug||s.slug)){const hero=overlay.querySelector(".se-hero");hero.insertAdjacentHTML("beforeend",window.SBHub?.followButton({slug:entity?.slug||s.slug,name,logo,sport:s.sport})||"");}
overlay.querySelector(".se-tabs").innerHTML=tabs.map(([id,label])=>'<button type="button" data-se-tab="'+id+'" aria-label="'+esc(label)+'" aria-pressed="'+(s.tab===id)+'">'+(s.kind==="player"&&id==="games"?"Jogos":s.kind==="player"&&id==="transfers"?'<span class="se-tab-full">Transferências</span><span class="se-tab-short" aria-hidden="true">Transf.</span>':label)+'</button>').join("");
const body=overlay.querySelector(".se-body");s.matchRows=[];
if(s.loading){body.innerHTML='<div class="se-loading" role="status"><i></i> A carregar '+(s.kind==="team"?"clube":"jogador")+'…</div>';return;}
if(s.error){body.innerHTML=empty("Não foi possível carregar",s.error)+'<button class="se-retry" type="button" data-se-retry>Tentar novamente</button>';return;}
if(s.kind==="team"){
const team={name,logo,slug:entity?.slug||s.slug};
if(s.tab==="standings"&&s.sport==="basketball")body.innerHTML=basketStandings(s,team);
if(s.tab==="overview")body.innerHTML=s.sport==="basketball"?basketTeamOverview(s,team):teamSummary(s,team)+heading("Últimos resultados","results")+matches(s,"finished",4)+heading("Próximos jogos","calendar")+matches(s,"upcoming",4);
if(s.tab==="results")body.innerHTML=heading("Resultados recentes")+matches(s,"finished");
if(s.tab==="calendar")body.innerHTML=heading("Calendário e jogos em direto")+matches(s,"upcoming");
if(s.tab==="squad"){if(s.sport==="football"){
 const existing=body.querySelector(".se-roster-results"),focused=body.contains(document.activeElement)&&document.activeElement?.matches("[data-se-roster-search],[data-se-roster-position]");
 if(existing&&focused){existing.innerHTML=rosterResults(s,team);return;}
 body.innerHTML=rosterView(s,team);
 }else{body.innerHTML=basketRosterView(s,team);}}
if(s.tab==="transfers")body.innerHTML=heading("Transferências")+transfers(s);
}else{
if(s.tab==="stats")body.innerHTML=s.sport==="basketball"?basketPlayerOverview(s):playerQuickLinks(s,t)+performanceStats(s);
if(s.tab==="career")body.innerHTML=(list(s.careerData?.rows).length?"":heading("Carreira"))+history(s);
if(s.tab==="transfers")body.innerHTML=heading("Transferências")+transfers(s);
if(s.tab==="games"&&s.sport==="basketball")body.innerHTML=basketPlayerLogs(s)+(s.teamData?heading("Calendário da equipa")+matches({data:s.teamData,matchRows:s.matchRows},"upcoming",5):"");
else if(s.tab==="games"){if(s.teamLoading)body.innerHTML='<div class="se-loading"><i></i> A carregar jogos da equipa…</div>';else if(s.teamError)body.innerHTML=empty("Calendário não disponível",s.teamError);else if(s.teamData){const temp={data:s.teamData,matchRows:s.matchRows};body.innerHTML='<p class="se-note">Jogos da equipa atual; não confirmam que o jogador tenha participado.</p>'+heading("Últimos resultados")+matches(temp,"finished")+heading("Próximos jogos")+matches(temp,"upcoming");}else body.innerHTML=empty("Equipa não identificada","Não foi possível associar este jogador a um clube com segurança.");}
}
body.insertAdjacentHTML("beforeend",'<p class="se-note">Dados: SportScore · cobertura variável por competição.</p>');
}
function create(){overlay=document.createElement("section");overlay.id="sbEntityOverlay";overlay.innerHTML='<div class="se-dialog" role="dialog" aria-modal="true" aria-label="Ficha desportiva"><div class="se-top"><button class="se-back" type="button" data-se-back aria-label="Voltar">‹ Voltar</button><span class="se-head-label"></span><button class="se-close" type="button" data-se-close aria-label="Fechar ficha">×</button></div><div class="se-hero"></div><div class="se-tabs" aria-label="Secções do perfil"></div><div class="se-body" aria-live="polite"></div></div>';overlay.addEventListener("error",e=>{if(e.target.matches?.(".se-career-logo img")){const image=e.target;let next=[];try{next=JSON.parse(image.dataset.seCrestFallback||"[]");}catch{}if(next.length){image.dataset.seCrestFallback=JSON.stringify(next.slice(1));image.src=next[0];}else image.remove();}else if(e.target.matches?.("img.se-image")){const image=e.target,span=document.createElement("span");span.className=image.className+" se-initial";span.textContent=(image.dataset.seInitial||"SB");image.replaceWith(span);}},true);document.body.append(overlay);}
function open(s,trigger){if(!overlay){focus=trigger;oldOverflow=document.body.style.overflow;document.body.style.overflow="hidden";create();}else if(current()){current().scroll=overlay.querySelector(".se-body").scrollTop;current().rosterUnverifiedOpen=!!overlay.querySelector(".se-roster-unverified[open]");current().returnPlayer=trigger?.dataset?.sbPlayer||"";current().returnName=trigger?.dataset?.sbName||"";}stack.push(s);s.loading=true;draw();overlay.querySelector(".se-body").scrollTop=0;overlay.querySelector(".se-close").focus({preventScroll:true});load(s);}
function basketCandidateSlug(name){return str(name).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");}
async function load(s,force=false){s.loading=true;s.error="";if(current()===s)draw();try{
 if(s.kind==="player"&&!valid(s.slug)){
  if(!valid(s.team?.slug))throw Error("A fonte não indicou o identificador deste jogador.");
  let found=[];try{const team=await get("team",s.sport,s.team.slug);found=list(team.squad).filter(p=>norm(p.name)===norm(s.name)&&valid(p.slug));}catch(e){if(s.sport!=="basketball")throw e;}
  if(found.length===1){s.slug=found[0].slug;s.logo=found[0].logo||s.logo;s.hint={...found[0],...Object.fromEntries(Object.entries(s.hint||{}).filter(([,v])=>v!=null&&v!==""))};}
  else if(s.sport==="basketball"&&!found.length&&s.logo&&valid(basketCandidateSlug(s.name))){
    const candidate=basketCandidateSlug(s.name),profile=await get("player","basketball",candidate,force),p=profile.player;
    if(norm(p.name)!==norm(s.name)||!p.logo||p.logo!==s.logo)throw Error("Não foi possível confirmar a identidade do jogador.");
    s.slug=candidate;s.data=profile;
  }else throw Error("O jogador não foi identificado de forma inequívoca no plantel.");
 }
 s.data=s.data&&!force?s.data:await get(s.kind,s.sport,s.slug,force);
 if(s.kind==="player"&&s.sport==="basketball"&&s.name&&norm(s.data.player?.name)!==norm(s.name))throw Error("A ficha encontrada não corresponde ao jogador.");
 if(s.kind==="team"){const team=s.data.team||{};window.SBHub?.indexPlayers(s.data.squad,{name:team.name||s.name,slug:team.slug||s.slug,logo:team.logo||s.logo,sport:s.sport});}
 }catch(e){s.error=e.message||"Tenta novamente.";}finally{s.loading=false;if(current()===s){if(s.kind==="team"&&s.tab==="squad"&&s.data&&s.sport==="football")recentRoster(s);else {draw();if(["career","transfers"].includes(s.tab))loadCareer(s);}}}}

async function teamGames(s){if(s.teamData||s.teamLoading)return;const st=s.data?.stats||{},name=str(st.team),slug=st.team_slug||(norm(name)===norm(s.team?.name)?s.team?.slug:"");if(!valid(slug)){draw();return;}s.teamLoading=true;s.teamError="";draw();try{s.teamData=await get("team",s.sport,slug);}catch(e){s.teamError=e.message;}finally{s.teamLoading=false;if(current()===s&&s.tab==="games")draw();}}
function close(){if(!overlay)return;overlay.remove();overlay=null;stack.length=0;document.body.style.overflow=oldOverflow;if(focus?.isConnected)focus.focus({preventScroll:true});focus=null;}
function back(){if(stack.length<2)return close();stack.pop();draw();const previous=current(),body=overlay.querySelector(".se-body");body.scrollTop=previous.scroll||0;const trigger=[...body.querySelectorAll("[data-sb-player]")].find(x=>x.dataset.sbPlayer===previous.returnPlayer&&x.dataset.sbName===previous.returnName&&x.getClientRects().length);(trigger||overlay.querySelector(".se-close")).focus({preventScroll:true});}
function entity(el){const d=el.dataset,sport=d.sbSport==="basketball"?"basketball":"football";if("sbTeam" in d&&valid(d.sbTeam)){open({kind:"team",sport,slug:d.sbTeam,name:d.sbName,logo:d.sbLogo,tab:d.sbTab==="transfers"?"transfers":"overview"},el);return true;}if("sbPlayer" in d){open({kind:"player",sport,slug:d.sbPlayer,name:d.sbName,logo:d.sbLogo,team:{slug:d.sbTeamSlug,name:d.sbTeamName,logo:d.sbTeamLogo},hint:{position:d.sbPosition,height_cm:d.sbHeight,age:d.sbAge,weight_kg:d.sbWeight,country:d.sbCountry,number:d.sbNumber},tab:"stats"},el);return true;}return false;}
document.addEventListener("click",e=>{const el=e.target.closest("[data-sb-team],[data-sb-player]");if(el&&!el.disabled){if(entity(el)){e.preventDefault();e.stopImmediatePropagation();return;}}if(!overlay)return;const b=e.target.closest("button");if(e.target===overlay||b?.hasAttribute("data-se-close")){e.preventDefault();e.stopImmediatePropagation();close();return;}if(!b||!overlay.contains(b))return;e.preventDefault();e.stopImmediatePropagation();const s=current();if(b.hasAttribute("data-se-back"))return back();if(b.hasAttribute("data-se-retry"))return load(s,true);if(b.hasAttribute("data-se-roster-refresh"))return recentRoster(s,true);if(b.hasAttribute("data-se-career-retry"))return loadCareer(s,true);if(b.hasAttribute("data-se-player-form"))return loadPlayerForm(s);if(b.hasAttribute("data-se-basket-logs"))return loadBasketLogs(s,true);if(b.hasAttribute("data-se-basket-table"))return loadBasketTable(s,true);if(b.hasAttribute("data-se-basket-roster"))return loadBasketRoster(s);if(b.dataset.seBasketCount){s.basketFormCount=Number(b.dataset.seBasketCount);draw();return;}if(b.dataset.seTab){s.tab=b.dataset.seTab;draw();overlay.querySelector(".se-body").scrollTop=0;if(s.tab==="games"){if(s.sport==="basketball")loadBasketLogs(s);else teamGames(s);}if(s.tab==="standings"&&s.sport==="basketball")loadBasketTable(s);if(s.tab==="squad"&&s.sport==="football")recentRoster(s);if(["career","transfers"].includes(s.tab))loadCareer(s);return;}if(b.dataset.seMatch!==undefined){const m=s.matchRows[Number(b.dataset.seMatch)];if(m&&window.SBOpenEntityMatch){close();window.SBOpenEntityMatch(m,s.sport);}}},true);
document.addEventListener("keydown",e=>{if(overlay&&e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();stack.length>1?back():close();return;}if(overlay&&e.key==="Tab"){const items=[...overlay.querySelectorAll("button:not([disabled]),input:not([disabled]),select:not([disabled]),summary,[tabindex='0']")].filter(x=>x.getClientRects().length);if(items.length){if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus();}}}if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-sb-player][role=button]")){e.preventDefault();e.stopImmediatePropagation();entity(e.target);}},true);
})();