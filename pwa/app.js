(()=>{
'use strict';
const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
if(installed)document.documentElement.classList.add('sb-app-mode');
const el=id=>document.getElementById(id);
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f;}catch{return f;}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
const state={watch:read('sb_app_match_watch_v1',[]),prefs:read('sb_app_alert_prefs_v1',{goals:true,vip:true}),scores:read('sb_app_match_scores_v1',{}),match:null,baseline:null,timer:null,polling:false};
if(!Array.isArray(state.watch))state.watch=[];state.watch=state.watch.filter(x=>x&&typeof x.key==='string'&&typeof x.home==='string'&&typeof x.away==='string').slice(0,5);
let favorites=read('sb_match_favorites_v1',state.watch);if(!Array.isArray(favorites))favorites=state.watch.slice();favorites=favorites.filter(x=>x&&typeof x.key==='string'&&typeof x.home==='string'&&typeof x.away==='string');
const icons={home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z"/>',games:'<circle cx="12" cy="12" r="9"/><path d="m12 7 4 3-1.5 4.5h-5L8 10zM12 7V3m4 7 4 1m-5.5 3.5 2.5 4m-7.5-4-2.5 4M8 10l-4 1"/>',picks:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6m-6 4h3"/>',vip:'<path d="m3 7 5 5 4-7 4 7 5-5-2 12H5z"/>',more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[k]+'</svg>';
function currentTab(){const p=location.pathname;if(/^\/(?:jogos|live)(?:\.html)?\/?$/.test(p))return'games';if(/^\/profile(?:\.html)?\/?$/.test(p))return'more';if(location.hash==='#predictions')return'picks';if(location.hash==='#vip')return'vip';return !location.hash||location.hash==='#home'?'home':'more';}
function paintDock(){const current=currentTab();el('sbAppDock')?.querySelectorAll('[data-app-tab]').forEach(n=>{if(n.dataset.appTab===current)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});}
function toast(title,message){const host=el('sbAppToast');if(!host||document.hidden)return;el('sbAppToastTitle').textContent=title;el('sbAppToastText').textContent=message;host.hidden=false;clearTimeout(state.timer);state.timer=setTimeout(()=>host.hidden=true,6500);}
function keyOf(m){const id=String(m.matchId||m.id||''),slug=String(m.matchSlug||m.slug||'');if(id&&!/^[a-zA-Z0-9_-]{1,100}$/.test(id))return'';if(!id&&!/^[a-zA-Z0-9_-]{1,160}$/.test(slug))return'';const sport=m.matchSport||m.sport||'football';return ['football','basketball'].includes(sport)?sport+':'+(id||slug):'';}
function makeMatch(m){const key=keyOf(m);if(!key)return null;return {key,sport:m.matchSport||m.sport||'football',competition:String(m.competition||'').slice(0,120),id:String(m.matchId||m.id||''),slug:String(m.matchSlug||m.slug||''),home:String(m.home||'Equipa da casa').slice(0,100),away:String(m.away||'Equipa visitante').slice(0,100)};}
const isFollowing=k=>state.watch.some(x=>x.key===k);
function paintFollow(){const b=el('sbAppFollowMatch');if(!b)return;b.hidden=!state.match;const active=!!state.match&&isFavorite(state.match.key);b.setAttribute('aria-pressed',String(active));b.textContent=active?'★ Favorito':'☆ Favorito';}
function paintWatch(){const list=el('sbAppWatchList');if(!list)return;list.replaceChildren();if(!state.watch.length){const p=document.createElement('p');p.className='sb-app-note';p.textContent='Toca na estrela de um jogo de futebol para o guardar.';list.append(p);return;}for(const m of state.watch){const row=document.createElement('div');row.className='sb-app-watch-row';const label=document.createElement('span');label.textContent=m.home+' – '+m.away;const b=document.createElement('button');b.type='button';b.textContent='Remover';b.onclick=()=>unfollow(m.key);row.append(label,b);list.append(row);}}
function persist(){save('sb_app_match_watch_v1',state.watch);save('sb_app_match_scores_v1',state.scores);paintWatch();paintFollow();refreshFavorites();}
function unfollow(k){state.watch=state.watch.filter(x=>x.key!==k);delete state.scores[k];favorites=favorites.filter(x=>x.key!==k);save('sb_match_favorites_v1',favorites);persist();}
function follow(){if(state.match)toggleFavorite(state.match,state.baseline);}
function score(a,b){if(a===null||b===null||a===undefined||b===undefined||a===''||b==='')return null;const x=Number(a),y=Number(b);return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<=99&&y<=99?[x,y]:null;}
function observe(m,a,b,status){if((m.matchSport||m.sport||'football')!=='football')return;const key=keyOf(m),next=score(a,b);if(!key||!next)return;if(state.match?.key===key)state.baseline=next;if(!isFollowing(key))return;const previous=state.scores[key];state.scores[key]=next;save('sb_app_match_scores_v1',state.scores);if(!Array.isArray(previous)||!state.prefs.goals||!['live','finished'].includes(status))return;if(next[0]+next[1]>previous[0]+previous[1]){const data=state.watch.find(x=>x.key===key);toast('⚽ Atualização do marcador',data.home+' '+next[0]+' – '+next[1]+' '+data.away);}}
function field(o,keys){for(const k of keys)if(o?.[k]!==undefined&&o[k]!==null&&o[k]!=='')return o[k];return null;}
async function poll(){if(!installed||document.hidden||state.polling||!state.prefs.goals||!state.watch.length)return;state.polling=true;try{for(const m of state.watch){if(!isFollowing(m.key)||document.hidden||m.finished)continue;try{const params=new URLSearchParams({sport:'football'});if(m.id)params.set('id',m.id);if(m.slug)params.set('slug',m.slug);const r=await fetch('/api/live-detail?'+params,{cache:'no-store'});if(!r.ok)continue;const data=await r.json(),root=data.match||data.fixture||data.data?.match||data.data||data;const raw=String(field(root,['status','status_type','state','fixture_status','status_text','status_label'])||'').toLowerCase().replace(/[ -]+/g,'_');const status=['live','inplay','in_play','in_progress','1h','2h','ht','halftime','half_time','extra_time','penalties','live_now'].includes(raw)?'live':['finished','ft','ended','complete','completed','after_extra_time','after_penalties','aet','full_time'].includes(raw)?'finished':'';if(status){observe(m,field(root,['home_score','score_home','home_goals']),field(root,['away_score','score_away','away_goals']),status);if(status==='finished'){m.finished=true;save('sb_app_match_watch_v1',state.watch);}}}catch{}}}finally{state.polling=false;}}
function prefsChanged(){state.prefs.goals=el('sbAppGoals').checked;state.prefs.vip=el('sbAppVip').checked;save('sb_app_alert_prefs_v1',state.prefs);if(state.prefs.goals)poll();}
function build(){setupFavorites();if(!installed||el('sbAppDock'))return;const dock=document.createElement('nav');dock.id='sbAppDock';dock.setAttribute('aria-label','Navegação da aplicação');const root=location.pathname==='/'||location.pathname==='/index.html'?'':'/';dock.innerHTML='<a href="'+root+'#home" data-app-tab="home">'+icon('home')+'<span>Início</span></a><a href="/jogos" data-app-tab="games">'+icon('games')+'<span>Jogos</span></a><a href="'+root+'#predictions" data-app-tab="picks">'+icon('picks')+'<span>Prognósticos</span></a><a href="'+root+'#vip" data-app-tab="vip">'+icon('vip')+'<span>VIP</span></a><button type="button" id="sbAppMoreBtn" data-app-tab="more" aria-haspopup="dialog">'+icon('more')+'<span>Mais</span></button>';document.body.append(dock);
const more=document.createElement('dialog');more.id='sbAppMore';more.setAttribute('aria-labelledby','sbAppMoreTitle');more.innerHTML='<div class="sb-app-sheet-head"><h2 id="sbAppMoreTitle">Mais opções</h2><button type="button" id="sbAppMoreClose" aria-label="Fechar menu">×</button></div><div class="sb-app-menu-links"><a href="'+root+'#communityMembers">Comunidade</a><a href="'+root+'#results">Resultados</a><a href="'+root+'#stats">Estatísticas</a><a href="'+root+'#news">Última hora</a><a href="/profile">O meu perfil</a></div><div class="sb-app-alert-panel"><h3>Alertas na aplicação</h3><label class="sb-app-pref">Golos dos jogos seguidos<input id="sbAppGoals" type="checkbox"></label><label class="sb-app-pref">Novos prognósticos VIP<input id="sbAppVip" type="checkbox"></label><p class="sb-app-note">Os alertas funcionam enquanto tens a aplicação aberta. Para receber com a aplicação fechada, precisamos de ativar o serviço push.</p><h3>Jogos com alertas (até 5)</h3><a href="/jogos#favoritos">Todos os jogos favoritos</a><div id="sbAppWatchList"></div></div>';document.body.append(more);
const alert=document.createElement('div');alert.id='sbAppToast';alert.hidden=true;alert.setAttribute('role','status');alert.setAttribute('aria-live','polite');alert.innerHTML='<div><strong id="sbAppToastTitle"></strong><span id="sbAppToastText"></span></div><button type="button" aria-label="Fechar alerta">×</button>';document.body.append(alert);alert.querySelector('button').onclick=()=>alert.hidden=true;
el('sbAppMoreBtn').onclick=()=>{paintWatch();more.showModal();};el('sbAppMoreClose').onclick=()=>more.close();more.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>more.close()));
el('sbAppGoals').checked=!!state.prefs.goals;el('sbAppVip').checked=!!state.prefs.vip;el('sbAppGoals').onchange=prefsChanged;el('sbAppVip').onchange=prefsChanged;paintDock();paintWatch();paintFollow();
try{if(!sessionStorage.getItem('sb_app_opened_v1')){sessionStorage.setItem('sb_app_opened_v1','1');const splash=document.createElement('div');splash.id='sbAppSplash';splash.setAttribute('aria-hidden','true');splash.innerHTML='<div><img src="/pwa/icon-192.png" alt=""><strong>SUPER <span>BETS</span></strong></div>';document.body.append(splash);setTimeout(()=>splash.remove(),650);}}catch{}
}

const isFavorite=k=>favorites.some(x=>x.key===k);
let favoriteObserver=null, favoritesOpen=location.hash==='#favoritos', favoriteQueued=false;
function toggleFavorite(m,baseline){
 if(!m)return;
 if(isFavorite(m.key)){unfollow(m.key);return;}
 favorites.push(m);save('sb_match_favorites_v1',favorites);
 if((m.sport||'football')==='football'&&state.watch.length<5&&!isFollowing(m.key)){state.watch.push(m);if(baseline)state.scores[m.key]=baseline;}
 persist();toast('Jogo guardado',m.home+' – '+m.away);
}
function star(m,baseline){
 const b=document.createElement('button');b.type='button';b.className='sb-match-star';b.dataset.favoriteKey=m.key;
 b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();toggleFavorite(m,baseline);});
 paintStar(b,m.key);return b;
}
function paintStar(b,k){const active=isFavorite(k);b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',active?'Retirar dos favoritos':'Adicionar aos favoritos');b.title=active?'Retirar dos favoritos':'Adicionar aos favoritos';b.textContent=active?'★':'☆';}
function buildFavoritesPanel(box){
 const panel=document.createElement('details');panel.id='sbMatchFavorites';panel.open=favoritesOpen;
 const summary=document.createElement('summary');summary.innerHTML='<span class="sb-fav-heading"><span aria-hidden="true">★</span> Jogos favoritos</span><span class="sb-fav-count"></span><span class="sb-fav-chevron" aria-hidden="true">⌄</span>';
 panel.append(summary);panel.addEventListener('toggle',()=>{favoritesOpen=panel.open;});
 const list=document.createElement('div');list.className='sb-fav-list';panel.append(list);box.prepend(panel);return panel;
}
function paintFavoritePanel(panel){
 panel.querySelector('.sb-fav-count').textContent=String(favorites.length);
 const list=panel.querySelector('.sb-fav-list');list.replaceChildren();
 if(!favorites.length){const p=document.createElement('p');p.className='sb-fav-empty';p.textContent='Toca na estrela ao lado de qualquer jogo para o guardar aqui.';list.append(p);return;}
 for(const m of [...favorites].reverse()){
 const row=document.createElement('div');row.className='sb-fav-saved-row';
 const b=document.createElement('button');b.type='button';b.className='sb-fav-open match-open';
 Object.assign(b.dataset,{matchId:m.id||'',matchSlug:m.slug||'',matchSport:m.sport||'football',home:m.home,away:m.away,competition:m.competition||'',score:'—'});
 const names=document.createElement('strong');names.textContent=m.home+' – '+m.away;const small=document.createElement('small');small.textContent=m.competition||((m.sport||'football')==='football'?'Futebol':'Basquetebol');b.append(names,small);
 row.append(b,star(m,null));list.append(row);
 }
}
function refreshFavorites(){
 const box=el('matches');if(!box)return;
 if(favoriteObserver)favoriteObserver.disconnect();
 try{
 let panel=el('sbMatchFavorites');if(!panel)panel=buildFavoritesPanel(box);
 paintFavoritePanel(panel);
 for(const btn of box.querySelectorAll('button.fixture-card.match-open')){
 if(btn.parentElement.classList.contains('sb-fav-fixture-row'))continue;
 const m=makeMatch(btn.dataset);if(!m||btn.disabled)continue;
 const n=String(btn.dataset.score||'').match(/^(\d+)\s*[:–-]\s*(\d+)$/);
 const wrap=document.createElement('div');wrap.className='sb-fav-fixture-row';btn.before(wrap);wrap.append(btn,star(m,n?score(n[1],n[2]):null));
 }
 for(const b of box.querySelectorAll('.sb-match-star'))paintStar(b,b.dataset.favoriteKey);
 }finally{if(favoriteObserver)favoriteObserver.observe(box,{childList:true,subtree:true});}
}
function setupFavorites(){
 const box=el('matches');if(!box)return;
 const followButton=el('sbAppFollowMatch');if(followButton){followButton.classList.remove('sb-app-only');followButton.classList.add('sb-fav-detail');followButton.addEventListener('click',follow);}
 favoriteObserver=new MutationObserver(records=>{if(!records.some(r=>r.type==='childList'&&([...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1))))return;if(favoriteQueued)return;favoriteQueued=true;requestAnimationFrame(()=>{favoriteQueued=false;refreshFavorites();});});
 refreshFavorites();if(favoritesOpen)requestAnimationFrame(()=>el('sbMatchFavorites')?.scrollIntoView({block:'start'}));
 window.addEventListener('storage',e=>{if(e.key==='sb_match_favorites_v1'){favorites=read('sb_match_favorites_v1',[]);if(!Array.isArray(favorites))favorites=[];state.watch=read('sb_app_match_watch_v1',[]);refreshFavorites();paintFollow();paintWatch();}});
}

window.SBApp={setMatch(m){state.match=makeMatch(m);state.baseline=null;const n=String(m?.score||'').match(/^(\d+)\s*[:–-]\s*(\d+)$/);if(n)state.baseline=score(n[1],n[2]);paintFollow();},clearMatch(){state.match=null;state.baseline=null;paintFollow();},observeMatch:observe,vipPublished(n){if(installed&&state.prefs.vip&&n>0)toast('Novos prognósticos VIP',n===1?'Uma nova previsão VIP está disponível.':n+' novas previsões VIP disponíveis.');}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build,{once:true});else build();
window.addEventListener('hashchange',()=>{paintDock();if(location.hash==='#favoritos'){favoritesOpen=true;const panel=el('sbMatchFavorites');if(panel){panel.open=true;panel.scrollIntoView({block:'start'});}}});document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});setInterval(poll,60000);
})();