/* SUPER BETS — historical form, not a match prediction. Pure calculations + HTML. */
(function(root){
"use strict";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const integer=v=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v:typeof v==="string"&&/^\d+$/.test(v.trim())&&Number.isSafeInteger(Number(v))?Number(v):null;
const valid=r=>r&&integer(r.home)!==null&&integer(r.away)!==null;
const total=r=>valid(r)?Number(r.home)+Number(r.away):null;
const forTeam=(r,side)=>valid(r)&&["home","away"].includes(side)?{gf:Number(r[side]),ga:Number(r[side==="home"?"away":"home"])}:null;
const records=(list,side)=>list.map(r=>({...r,team:forTeam(r,r.side||side)}));
const fraction=(rows,fn)=>{const vals=rows.map(fn).filter(v=>v===true||v===false);return {n:vals.filter(Boolean).length,d:vals.length};};
const streak=(rows,fn)=>{let n=0;for(const row of rows){const yes=fn(row);if(yes!==true)break;n++;}return {n,known:rows.length>0&&(fn(rows[0])===true||fn(rows[0])===false),capped:n>0&&n===rows.length};};
const overall=r=>valid(r)?{home:Number(r.home),away:Number(r.away),total:total(r)}:null;
const g=(r,fn)=>r.team?fn(r.team):null;
const allGoals=(r,fn)=>{const s=overall(r);return s?fn(s):null;};
const teamMetrics=[
 ["Vitórias",r=>g(r,s=>s.gf>s.ga)],
 ["Sem derrotas",r=>g(r,s=>s.gf>=s.ga)],
 ["Marcou pelo menos um golo",r=>g(r,s=>s.gf>0)],
 ["Sofreu pelo menos um golo",r=>g(r,s=>s.ga>0)],
 ["Sem sofrer golos",r=>g(r,s=>s.ga===0)],
 ["Ambas marcam",r=>allGoals(r,s=>s.home>0&&s.away>0)],
 ["Mais de 2,5 golos",r=>allGoals(r,s=>s.total>=3)],
 ["Mais de 1,5 golos",r=>allGoals(r,s=>s.total>=2)]
];
const detailMetrics=[
 ["Primeira equipa a marcar",r=>r.first===null||r.first===undefined?null:r.first===r.side],
 ["Primeira equipa a sofrer",r=>r.first===null||r.first===undefined?null:r.first!=="none"&&r.first!==r.side],
 ["Mais de 4,5 cartões registados",r=>integer(r.cards)===null?null:Number(r.cards)>=5],
 ["Mais de 10,5 cantos",r=>integer(r.corners)===null?null:Number(r.corners)>=11]
];
function summary(rows){const scores=rows.map(r=>r.team).filter(Boolean);return {n:scores.length,gf:scores.reduce((a,s)=>a+s.gf,0),ga:scores.reduce((a,s)=>a+s.ga,0),w:streak(rows,r=>g(r,s=>s.gf>s.ga)),unbeaten:streak(rows,r=>g(r,s=>s.gf>=s.ga)),scored:streak(rows,r=>g(r,s=>s.gf>0)),conceded:streak(rows,r=>g(r,s=>s.ga>0))};}
function calc({home=[],away=[],h2h=[]}){
 const left=records(home,"home"),right=records(away,"away"),direct=records(h2h,"home");
 const comparable=metrics=>metrics.map(([label,fn])=>({label,home:fraction(left,fn),away:fraction(right,fn)}));
 return {left:summary(left),right:summary(right),rows:comparable(teamMetrics),detail:comparable(detailMetrics),direct:[
  {label:"Vitórias da equipa da casa deste encontro",...fraction(direct,r=>g(r,s=>s.gf>s.ga))},
  {label:"Empates",...fraction(direct,r=>g(r,s=>s.gf===s.ga))},
  {label:"Vitórias da equipa visitante deste encontro",...fraction(direct,r=>g(r,s=>s.gf<s.ga))},
  {label:"Ambas marcam",...fraction(direct,r=>allGoals(r,s=>s.home>0&&s.away>0))},
  {label:"Mais de 2,5 golos",...fraction(direct,r=>allGoals(r,s=>s.total>=3))}
 ]};
}
const crest=(team)=>'<span class="sb-series-crest">'+(/^https:\/\//i.test(String(team.logo||""))?'<img src="'+esc(team.logo)+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">':'')+'<span aria-hidden="true">'+esc(String(team.name||"").split(/\s+/).slice(0,2).map(p=>p[0]||"").join("").toUpperCase()||"—")+'</span></span>';
const ratio=(r,side)=>'<span class="sb-series-ratio '+side+'" aria-label="'+esc(r.d?r.n+" de "+r.d+" jogos com dados":"Sem dados")+'"><strong>'+(r.d?r.n+'<small>/'+r.d+'</small>':'—')+'</strong><span class="sb-series-mini" aria-hidden="true"><i style="width:'+(r.d?Math.round(r.n/r.d*100):0)+'%"></i></span></span>';
const compare=(rows)=>rows.map(r=>'<div class="sb-series-row">'+ratio(r.home,"left")+'<span>'+esc(r.label)+'</span>'+ratio(r.away,"right")+'</div>').join("");
const teamHead=t=>'<span class="sb-series-team">'+crest(t)+'<b>'+esc(t.name)+'</b></span>';
const seq=s=>s.known?(s.capped?"≥ ":"")+s.n:"—";
const streakCard=(team,s,side)=>'<article class="sb-series-streak '+side+'">'+teamHead(team)+'<small>'+s.n+' '+(s.n===1?"jogo analisado":"jogos analisados")+'</small><div class="sb-series-streak-main"><span>Sem perder</span><strong>'+seq(s.unbeaten)+'</strong><small>jogos</small></div><div class="sb-series-streak-minis"><span><small>A marcar</small><b>'+seq(s.scored)+'</b></span><span><small>A sofrer</small><b>'+seq(s.conceded)+'</b></span><span><small>Vitórias seguidas</small><b>'+seq(s.w)+'</b></span></div></article>';
function render({teams,history,detailHistory,limit=5,pending=false,progress=null}){
 const m=calc(history),d=calc(detailHistory),[home,away]=teams,loading=!!progress?.loading,started=!!progress?.started;
 const detailedAvailable=d.detail.some(r=>r.home.d||r.away.d);
 const header='<div class="sb-series-table-head">'+teamHead(home)+'<span>Últimos '+limit+' jogos</span>'+teamHead(away)+'</div>';
 const counts='<p class="sb-series-sample">'+esc(home.name)+' · '+history.home.length+'/'+limit+' jogos disponíveis <span>·</span> '+esc(away.name)+' · '+history.away.length+'/'+limit+'</p>';
 const direct=history.h2h.length?'<div class="sb-series-direct-grid">'+m.direct.map((r,i)=>'<div class="sb-series-direct-row"><span>'+(i===0?crest(home)+esc(home.name)+" · vitórias":i===2?crest(away)+esc(away.name)+" · vitórias":esc(r.label))+'</span>'+ratio(r,"left")+'</div>').join("")+'</div>':'<p class="sb-series-empty">Ainda não foram encontrados confrontos diretos anteriores no histórico disponível.</p>';
 const detailButton=loading?'<span class="sb-series-loading" role="status">A consultar '+progress.done+'/'+progress.total+' jogos…</span>':(!started||progress?.failed||progress?.eligible?'<button type="button" class="sb-series-detail-btn" data-mc-series-details '+(pending||!progress?.eligible?'disabled':'')+'>'+(started?'Consultar dados em falta':'Consultar detalhes')+' <span aria-hidden="true">↗</span></button>':'<span class="sb-series-loading">Consulta concluída</span>');
 return '<div class="sb-series-view"><section class="sb-series-panel sb-series-streaks"><header><div><h3>Séries atuais</h3><p>Sequências nos jogos terminados disponíveis, do mais recente para o mais antigo.</p></div></header><div class="sb-series-streak-grid">'+streakCard(home,m.left,"left")+streakCard(away,m.right,"right")+'</div><p class="sb-series-note">≥ indica que toda a amostra disponível confirma a série; a sequência pode ser maior.</p></section>'+
 '<section class="sb-series-panel"><header><div><h3>Tendências das equipas</h3><p>Frequência observada no histórico, não uma previsão.</p></div></header>'+counts+header+'<div class="sb-series-table">'+compare(m.rows)+'</div></section>'+
 '<section class="sb-series-panel"><header><div><h3>Confrontos diretos</h3><p>Últimos '+limit+' encontros encontrados entre estas equipas.</p></div><span class="sb-series-count">'+history.h2h.length+'/'+limit+'</span></header>'+direct+'</section>'+
 '<section class="sb-series-panel"><header class="sb-series-detail-header"><div><h3>Primeiro golo, cartões e cantos</h3><p>Ocorrências e estatísticas dos últimos 5 jogos disponíveis de cada equipa.</p></div>'+detailButton+'</header><div class="sb-series-table-head">'+teamHead(home)+'<span>Jogos com dados</span>'+teamHead(away)+'</div><div class="sb-series-table">'+compare(d.detail)+'</div><p class="sb-series-note">'+(detailedAvailable?'Cada denominador conta apenas os jogos com informação confirmada. ':'— significa que a fonte ainda não devolveu dados. ')+'Cartões: total oficial ou amarelos/vermelhos da cronologia publicada, que pode ser incompleta. Cantos: total do encontro. '+(progress?.failed?'Alguns detalhes não puderam ser carregados.':'')+'</p></section>'+
 '<p class="sb-series-note sb-series-footer">Fonte: SportScore · Resultados anteriores a este encontro e disponíveis na fonte. Frequências históricas não garantem resultados futuros.</p></div>';
}
const api={integer,calc,render};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.SBMatchSeries=api;
})(typeof window!=="undefined"?window:globalThis);
