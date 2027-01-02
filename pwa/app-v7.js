(()=>{
'use strict';
const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const rootHtml=document.documentElement;
const mobilePage=/^\/(?:index\.html|jogos(?:\.html)?|live(?:\.html)?|profile(?:\.html)?)?\/?$/.test(location.pathname);
const phoneMedia=matchMedia('(max-width: 720px)');
const mobileWeb=()=>!installed&&mobilePage&&phoneMedia.matches;
if(installed)rootHtml.classList.add('sb-app-mode');
let closeOnResize=()=>{};
function syncNavMode(){
 rootHtml.classList.toggle('sb-mobile-nav',mobileWeb()&&!!document.getElementById('sbAppDock'));
 if(!installed&&!mobileWeb())closeOnResize();
}
const el=id=>document.getElementById(id);
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f;}catch{return f;}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
const state={watch:read('sb_app_match_watch_v1',[]),prefs:read('sb_app_alert_prefs_v1',{goals:true,vip:true}),scores:read('sb_app_match_scores_v1',{}),match:null,baseline:null,timer:null,polling:false};
if(!Array.isArray(state.watch))state.watch=[];state.watch=state.watch.filter(x=>x&&typeof x.key==='string'&&typeof x.home==='string'&&typeof x.away==='string').slice(0,5);
let favorites=read('sb_match_favorites_v1',state.watch);if(!Array.isArray(favorites))favorites=state.watch.slice();favorites=favorites.filter(x=>x&&typeof x.key==='string'&&typeof x.home==='string'&&typeof x.away==='string');
let favoriteKeys=new Set(favorites.map(x=>x.key));
const icons={home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z"/>',games:'<circle cx="12" cy="12" r="9"/><path d="m12 7 4 3-1.5 4.5h-5L8 10zM12 7V3m4 7 4 1m-5.5 3.5 2.5 4m-7.5-4-2.5 4M8 10l-4 1"/>',picks:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6m-6 4h3"/>',news:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',vip:'<path d="m3 7 5 5 4-7 4 7 5-5-2 12H5z"/>',more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[k]+'</svg>';
function currentTab(){const p=location.pathname;if(/^\/(?:jogos|live)(?:\.html)?\/?$/.test(p))return'games';if(/^\/profile(?:\.html)?\/?$/.test(p))return'more';if(location.hash==='#predictions')return'picks';if(location.hash==='#news')return'news';return !location.hash||location.hash==='#home'?'home':'more';}
function paintDock(){const current=currentTab();el('sbAppDock')?.querySelectorAll('[data-app-tab]').forEach(n=>{if(n.dataset.appTab==='games'){const target=window.SBInstall?.calendarHref?.()||'/jogos';if(n.getAttribute('href')!==target)n.setAttribute('href',target);}if(n.dataset.appTab===current)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});}
function toast(title,message){const host=el('sbAppToast');if(!host||document.hidden)return;el('sbAppToastTitle').textContent=title;el('sbAppToastText').textContent=message;host.hidden=false;clearTimeout(state.timer);state.timer=setTimeout(()=>host.hidden=true,6500);}
function keyOf(m){const id=String(m.matchId||m.id||''),slug=String(m.matchSlug||m.slug||'');if(id&&!/^[a-zA-Z0-9_-]{1,100}$/.test(id))return'';if(!id&&!/^[a-zA-Z0-9_-]{1,160}$/.test(slug))return'';const sport=m.matchSport||m.sport||'football';return ['football','basketball'].includes(sport)?sport+':'+(id||slug):'';}
function makeMatch(m){const key=keyOf(m);if(!key)return null;return {key,sport:m.matchSport||m.sport||'football',competition:String(m.competition||'').slice(0,120),id:String(m.matchId||m.id||''),slug:String(m.matchSlug||m.slug||''),home:String(m.home||'Equipa da casa').slice(0,100),away:String(m.away||'Equipa visitante').slice(0,100)};}
const isFollowing=k=>state.watch.some(x=>x.key===k);
function paintFollow(){const b=el('sbAppFollowMatch');if(!b)return;b.hidden=!state.match;const active=!!state.match&&isFavorite(state.match.key);b.setAttribute('aria-pressed',String(active));b.textContent=active?'★ Favorito':'☆ Favorito';}
function paintWatch(){const list=el('sbAppWatchList');if(!list)return;list.replaceChildren();if(!state.watch.length){const p=document.createElement('p');p.className='sb-app-note';p.textContent='Toca na estrela de um jogo de futebol para o guardar.';list.append(p);return;}for(const m of state.watch){const row=document.createElement('div');row.className='sb-app-watch-row';const label=document.createElement('span');label.textContent=m.home+' – '+m.away;const b=document.createElement('button');b.type='button';b.textContent='Remover';b.onclick=()=>unfollow(m.key);row.append(label,b);list.append(row);}}
function persist(){save('sb_app_match_watch_v1',state.watch);save('sb_app_match_scores_v1',state.scores);paintWatch();paintFollow();refreshFavorites();queuePushSync();window.SBHub?.matchFavoritesChanged();window.SBNotifications?.favoritesChanged();}
function unfollow(k){state.watch=state.watch.filter(x=>x.key!==k);delete state.scores[k];favorites=favorites.filter(x=>x.key!==k);favoriteKeys.delete(k);save('sb_match_favorites_v1',favorites);persist();window.SBSavedSync?.changed('matches',favorites);}
function follow(){if(state.match)toggleFavorite(state.match,state.baseline);}
function score(a,b){if(a===null||b===null||a===undefined||b===undefined||a===''||b==='')return null;const x=Number(a),y=Number(b);return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<=99&&y<=99?[x,y]:null;}
function observe(m,a,b,status){if((m.matchSport||m.sport||'football')!=='football')return;const key=keyOf(m),next=score(a,b);if(!key||!next)return;if(state.match?.key===key)state.baseline=next;if(!isFollowing(key))return;const previous=state.scores[key];if(!Array.isArray(previous)||previous[0]!==next[0]||previous[1]!==next[1]){state.scores[key]=next;save('sb_app_match_scores_v1',state.scores);}if(!Array.isArray(previous)||!state.prefs.goals||!['live','finished'].includes(status))return;if(next[0]+next[1]>previous[0]+previous[1]){const data=state.watch.find(x=>x.key===key);if(!window.SBNotifications)toast('⚽ Atualização do marcador',data.home+' '+next[0]+' – '+next[1]+' '+data.away);}}
function field(o,keys){for(const k of keys)if(o?.[k]!==undefined&&o[k]!==null&&o[k]!=='')return o[k];return null;}
async function poll(){if(!installed||document.hidden||navigator.connection?.saveData||state.polling||!state.prefs.goals||!state.watch.length)return;state.polling=true;
 try{await Promise.allSettled(state.watch.filter(m=>isFollowing(m.key)&&!m.finished&&!(state.match?.key===m.key&&document.querySelector(".detail-overlay.open"))&&window.SBNotifications?.needsMatchDetail?.(m)!==false).map(async m=>{
  const params=new URLSearchParams({sport:"football"});if(m.id)params.set("id",m.id);if(m.slug)params.set("slug",m.slug);
  const r=await fetch("/api/live-detail?"+params,{cache:"no-store",priority:"low",signal:AbortSignal.timeout(10000)});if(!r.ok)return;const data=await r.json(),root=data.match||data.fixture||data.data?.match||data.data||data;
  const actual=field(root,["id","match_id","fixture_id"]);if(m.id&&actual&&String(actual)!==String(m.id))return;
  const raw=String(field(root,["status","status_type","state","fixture_status","status_text","status_label"])||"").toLowerCase().replace(/[ -]+/g,"_"),status=["live","inplay","in_play","in_progress","1h","2h","ht","halftime","half_time","extra_time","penalties","live_now"].includes(raw)?"live":["finished","ft","ended","complete","completed","after_extra_time","after_penalties","aet","full_time"].includes(raw)?"finished":["upcoming","scheduled","not_started","ns","timed"].includes(raw)?"upcoming":"";
  if(!status||!isFollowing(m.key))return;
  window.SBNotifications?.observeFixtures([{...root,id:m.id||root.id,slug:m.slug||root.slug,home:root.home||m.home,away:root.away||m.away}],"football",data._sbObservedAt||data.updatedAt,false);
  if(!window.SBNotifications)observe(m,field(root,["home_score","score_home","home_goals"]),field(root,["away_score","score_away","away_goals"]),status);
  if(status==="finished"&&!m.finished){m.finished=true;save("sb_app_match_watch_v1",state.watch);queuePushSync();}
 }));}finally{state.polling=false;}}
function prefsChanged(){state.prefs.goals=el('sbAppGoals').checked;state.prefs.vip=el('sbAppVip').checked;save('sb_app_alert_prefs_v1',state.prefs);if(state.prefs.goals)poll();queuePushSync();}
function build(){setupFavorites();if(!installed&&!mobileWeb()){syncNavMode();return;}if(el('sbAppDock')){syncNavMode();return;}const dock=document.createElement('nav');dock.id='sbAppDock';dock.setAttribute('aria-label','Navegação da aplicação');const root=location.pathname==='/'||location.pathname==='/index.html'?'':'/';dock.innerHTML='<a href="'+root+'#home" data-app-tab="home">'+icon('home')+'<span>Início</span></a><a href="/jogos" data-app-tab="games">'+icon('games')+'<span>Jogos</span></a><a href="'+root+'#news" data-app-tab="news">'+icon('news')+'<span>Notícias</span></a><a href="'+root+'#predictions" data-app-tab="picks">'+icon('picks')+'<span>Prognósticos</span></a><button type="button" id="sbAppMoreBtn" data-app-tab="more" aria-haspopup="dialog" aria-controls="sbAppMore" aria-expanded="false">'+icon('more')+'<span>Mais</span></button>';document.body.append(dock);
const backdrop=document.createElement('button');backdrop.id='sbAppMoreBackdrop';backdrop.type='button';backdrop.hidden=true;backdrop.setAttribute('aria-label','Fechar menu');backdrop.tabIndex=-1;document.body.append(backdrop);
const more=document.createElement('div');more.id='sbAppMore';more.hidden=true;more.setAttribute('role','dialog');more.setAttribute('aria-modal','true');more.setAttribute('aria-labelledby','sbAppMoreTitle');more.innerHTML='<div class="sb-app-sheet-head"><h2 id="sbAppMoreTitle">Mais opções</h2><button type="button" id="sbAppMoreClose" aria-label="Fechar menu">×</button></div><div class="sb-app-menu-links"><a href="'+root+'#my">A Minha SUPER BETS</a><a href="'+root+'#vip">VIP</a><a href="'+root+'#results">Resultados</a><a href="'+root+'#stats">Estatísticas</a><a href="'+root+'#communityMembers">Comunidade</a><a class="sb-tg-app-menu" href="https://t.me/SuperBetsPT" target="_blank" rel="noopener noreferrer"><svg class="sb-tg-icon" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M21.8 3.2 2.9 10.5c-1.3.5-1.3 1.2-.2 1.6l4.8 1.5 2 6.1c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.4-2.3 5 3.7c.9.5 1.5.2 1.7-.9l3.1-15.5c.3-1.4-.5-2.1-1.7-1.9ZM8.1 13.3l10.7-6.7c.5-.3 1-.1.6.2l-8.8 8-.4 3.8-2.1-5.3Z"/></svg><span>Telegram oficial</span><span aria-hidden="true">↗</span></a><a href="/profile">O meu perfil</a><a href="/privacidade.html">Privacidade</a><a href="/termos.html">Termos de utilização</a><a href="/contacto.html">Contacto</a><a href="/jogo-responsavel.html">Jogo responsável</a><a href="/jogos#favoritos">★ Favoritos</a><button type="button" class="sb-nc-menu-link" id="sbAppNotificationCentre">Notificações <span class="sb-nc-count" data-sbnc-count hidden>0</span></button></div><section id="sbMenuInstall" aria-label="Instalar SUPER BETS" hidden><button type="button" id="sbMenuInstallButton" aria-expanded="false" aria-controls="sbMenuInstallHelp">Instalar aplicação grátis <span aria-hidden="true">↓</span></button><div id="sbMenuInstallHelp" hidden><ol id="sbMenuInstallSteps"></ol></div></section><div class="sb-theme-control" data-sb-theme-slot></div><details class="sb-app-alert-panel" id="sbAppAlerts"><summary>Notificações e alertas <span aria-hidden="true">⌄</span></summary><h3>Alertas dos jogos e VIP</h3><label class="sb-app-pref">Golos, vermelhos e VAR nos jogos seguidos<input id="sbAppGoals" type="checkbox"></label><label class="sb-app-pref">Novos prognósticos VIP<input id="sbAppVip" type="checkbox"></label><div class="sb-app-push-panel"><h3>Notificações do telemóvel</h3><p class="sb-app-note" id="sbPushStatus" aria-live="polite">A verificar disponibilidade…</p><button type="button" id="sbPushToggle" disabled>Ativar notificações</button></div><h3>Jogos com alertas (até 5)</h3><div id="sbAppWatchList"></div></details>';document.body.append(more);window.SBInstall?.mount(el("sbMenuInstall"),el("sbMenuInstallButton"),el("sbMenuInstallHelp"),el("sbMenuInstallSteps"));window.SBTheme?.mount(more);syncNavMode();
const alert=document.createElement('div');alert.id='sbAppToast';alert.hidden=true;alert.setAttribute('role','status');alert.setAttribute('aria-live','polite');alert.innerHTML='<div><strong id="sbAppToastTitle"></strong><span id="sbAppToastText"></span></div><button type="button" aria-label="Fechar alerta">×</button>';document.body.append(alert);alert.querySelector('button').onclick=()=>alert.hidden=true;
const moreButton=el('sbAppMoreBtn'),closeButton=el('sbAppMoreClose'),alerts=el('sbAppAlerts');
alerts.hidden=!!window.SBNotifications||!installed;
const closeMore=(restore=false)=>{if(more.hidden)return;more.hidden=true;backdrop.hidden=true;moreButton.setAttribute('aria-expanded','false');if(restore)moreButton.focus({preventScroll:true});};
closeOnResize=()=>closeMore(false);
const openMore=event=>{if(!more.hidden){closeMore(event.detail===0);return;}paintWatch();alerts.open=false;backdrop.hidden=false;more.hidden=false;more.scrollTop=0;moreButton.setAttribute('aria-expanded','true');if(event.detail===0)closeButton.focus({preventScroll:true});};
moreButton.addEventListener('click',openMore);
closeButton.addEventListener('click',e=>closeMore(e.detail===0));
backdrop.addEventListener('click',()=>closeMore());
el('sbAppNotificationCentre')?.addEventListener('click',()=>{closeMore();window.SBNotifications?.open(moreButton);});window.SBNotifications?.updateBadge();
alerts.addEventListener('toggle',()=>{if(alerts.open&&!more.hidden)refreshPushStatus();});
more.addEventListener('click',event=>{if(event.target.closest('a[href]'))closeMore();});
document.addEventListener('keydown',event=>{if(more.hidden)return;if(event.key==='Escape'){event.preventDefault();closeMore(true);}else if(event.key==='Tab'){const items=[...more.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),summary')].filter(n=>n.getClientRects().length&&!n.hidden);const first=items[0],last=items[items.length-1];if(!first)return;if(event.shiftKey&&(document.activeElement===first||!more.contains(document.activeElement))){event.preventDefault();last.focus();}else if(!event.shiftKey&&(document.activeElement===last||!more.contains(document.activeElement))){event.preventDefault();first.focus();}}});
window.addEventListener('hashchange',()=>closeMore());window.addEventListener('pageshow',()=>closeMore());
el('sbAppGoals').checked=!!state.prefs.goals;el('sbAppVip').checked=!!state.prefs.vip;el('sbAppGoals').onchange=prefsChanged;el('sbAppVip').onchange=prefsChanged;paintDock();paintWatch();paintFollow();
el('sbPushToggle').addEventListener('click',()=>{if(pushAction==='login'){closeMore();window.SBNotifications?.close();location.assign('/profile');return;}if(pushAction==='retry'){refreshPushStatus();return;}togglePush();});if(installed&&read('sb_push_account_v1','')){const check=()=>setTimeout(()=>{if(!pushInfo&&!pushBusy)refreshPushStatus();},650);if(document.readyState==='complete')check();else document.addEventListener('DOMContentLoaded',check,{once:true});}

}


/* Push registration is opt-in. No private VAPID keys are shipped to the app. */
let pushDb=null,pushInfo=null,pushSession=null,pushSub=null,pushBusy=false,pushTimer=null,pushAction='toggle';
function pushSupported(){return installed&&'Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window;}
function pushClient(){
 if(pushDb)return pushDb;
 if(!window.supabase||typeof SUPABASE_URL==='undefined'||typeof SUPABASE_ANON_KEY==='undefined')throw Error('Conta indisponível neste momento.');
 pushDb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{autoRefreshToken:false,detectSessionInUrl:false}});
 pushDb.auth.onAuthStateChange((event,session)=>{const owner=read('sb_push_account_v1','');if(owner&&(!session||session.user.id!==owner)){setTimeout(()=>{if(pushSub)pushSub.unsubscribe().catch(()=>{});else navigator.serviceWorker.getRegistration().then(r=>r?.pushManager.getSubscription()).then(sub=>sub?.unsubscribe()).catch(()=>{});pushSub=null;save('sb_push_account_v1','');pushSession=null;refreshPushStatus();},0);}});
 return pushDb;
}
async function pushAuth(){const {data,error}=await pushClient().auth.getSession();if(error)throw error;return data.session||null;}
async function pushRequest(action,payload={},session=pushSession){
 const url=SUPABASE_URL.replace(/\/$/,'')+'/functions/v1/sb-push';
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_ANON_KEY,Authorization:'Bearer '+(session?.access_token||SUPABASE_ANON_KEY)},body:JSON.stringify({action,...payload}),cache:'no-store'});
 if(!response.ok)throw Error('Serviço push indisponível.');
 return response.json();
}
function pushStatus(message,buttonText='A verificar…',disabled=true,action='toggle'){pushAction=action;const t=el('sbPushStatus'),b=el('sbPushToggle');if(t)t.textContent=message;if(b){b.textContent=buttonText;b.disabled=disabled;b.hidden=action==='hidden';}}
let pushStatusLoading=false;
async function refreshPushStatus(){
 if(!el('sbPushToggle')||pushBusy||pushStatusLoading)return;
 if(!pushSupported()){pushStatus('As notificações push precisam de uma aplicação instalada num dispositivo compatível.','',true,'hidden');return;}
 if(Notification.permission==='denied'){pushStatus('As notificações estão bloqueadas. Podes alterá-las nas definições do dispositivo.','',true,'hidden');return;}
 pushStatus('A verificar disponibilidade…');pushStatusLoading=true;
 try{
  pushSession=await pushAuth();if(!pushSession){pushInfo=null;pushStatus('Inicia sessão na tua conta para receber notificações.','Iniciar sessão',false,'login');return;}
  const registration=await navigator.serviceWorker.getRegistration();pushSub=registration?await registration.pushManager.getSubscription():null;
  const owner=read('sb_push_account_v1','');
  if(pushSub&&owner!==pushSession.user.id){await pushSub.unsubscribe();pushSub=null;save('sb_push_account_v1','');}
  pushInfo=await pushRequest('config',{},pushSession);
  if(!pushInfo?.ready||typeof pushInfo.publicKey!=='string'){pushStatus('O serviço de notificações ainda está em configuração.','Tentar novamente',false,'retry');return;}
  if(pushSub&&owner===pushSession.user.id){pushStatus('Notificações ativadas neste dispositivo.','Desativar notificações',false);}
  else pushStatus('Recebe golos, expulsões, VAR e publicações VIP, mesmo com a app fechada. As ocorrências dependem dos dados de cada jogo.','Ativar notificações',false);
 }catch{pushInfo=null;pushStatus('Não foi possível verificar as notificações.','Tentar novamente',false,'retry');}finally{pushStatusLoading=false;}
}
function pushPublicKey(raw){const padded=raw.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(raw.length/4)*4,'=');return Uint8Array.from(atob(padded),c=>c.charCodeAt(0));}
function pushPayload(sub){return {subscription:sub.toJSON(),watch:state.watch.filter(m=>(m.sport||'football')==='football'&&!m.finished).slice(0,5).map(m=>({id:m.id||'',slug:m.slug||'',home:m.home,away:m.away})),prefs:{goals:!!state.prefs.goals,vip:!!state.prefs.vip}};}
async function togglePush(){
 if(pushBusy||!pushInfo?.ready||!pushSession)return;
 pushBusy=true;
 try{
  if(pushSub&&read('sb_push_account_v1','')===pushSession.user.id){
   const old=pushSub;await pushRequest('unsubscribe',{endpoint:old.endpoint},pushSession).catch(()=>{});await old.unsubscribe();pushSub=null;save('sb_push_account_v1','');pushStatus('Notificações desativadas.','Ativar notificações',false);return;
  }
  // Request directly from the user's click; never ask permission on page load.
  const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(permission!=='granted'){pushStatus('Permissão não concedida. Podes ativar nas definições do dispositivo.','',true,'hidden');return;}
  pushStatus('A ativar notificações…','A ativar…');
  const registration=await navigator.serviceWorker.getRegistration()||await navigator.serviceWorker.register('/sb-sw.js',{scope:'/',updateViaCache:'none'});
  const ready=registration.active?registration:await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('A app ainda está a preparar-se.')),8000))]);
  const existing=await ready.pushManager.getSubscription();
  const sub=existing||await ready.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pushPublicKey(pushInfo.publicKey)});
  try{const result=await pushRequest('subscribe',pushPayload(sub),pushSession);if(result?.ok!==true)throw Error('Não foi possível registar.');}catch(error){if(!existing)await sub.unsubscribe().catch(()=>{});throw error;}
  pushSub=sub;save('sb_push_account_v1',pushSession.user.id);pushStatus('Notificações ativadas neste dispositivo.','Desativar notificações',false);
 }catch{pushStatus('Não foi possível concluir a ativação. Tenta novamente.','Ativar notificações',false);}
 finally{pushBusy=false;}
}
function queuePushSync(){
 if(!pushSupported()||!read('sb_push_account_v1',''))return;
 clearTimeout(pushTimer);pushTimer=setTimeout(async()=>{try{const session=await pushAuth();if(!session||session.user.id!==read('sb_push_account_v1',''))return;const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager.getSubscription();if(sub)await pushRequest('subscribe',pushPayload(sub),session);}catch{}},450);
}

const isFavorite=k=>favoriteKeys.has(k);
let favoriteObserver=null, favoritesOpen=location.hash==='#favoritos', favoriteQueued=false;
function toggleFavorite(m,baseline){
 if(!m)return;
 if(isFavorite(m.key)){unfollow(m.key);return;}
 favorites.push(m);favoriteKeys.add(m.key);save('sb_match_favorites_v1',favorites);
 if((m.sport||'football')==='football'&&state.watch.length<5&&!isFollowing(m.key)){state.watch.push(m);if(baseline)state.scores[m.key]=baseline;}
 persist();window.SBSavedSync?.changed('matches',favorites);toast('Jogo guardado',m.home+' – '+m.away);
}
function star(m,baseline){
 const b=document.createElement('button');b.type='button';b.className='sb-match-star';b.dataset.favoriteKey=m.key;
 b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();toggleFavorite(m,baseline);});
 paintStar(b,m.key);return b;
}
function paintStar(b,k){const active=isFavorite(k);if(b.getAttribute('aria-pressed')===String(active))return;b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',active?'Retirar dos favoritos':'Adicionar aos favoritos');b.title=active?'Retirar dos favoritos':'Adicionar aos favoritos';b.textContent=active?'★':'☆';}
function buildFavoritesPanel(box){
 const panel=document.createElement('details');panel.id='sbMatchFavorites';panel.open=favoritesOpen;
 const summary=document.createElement('summary');summary.innerHTML='<span class="sb-fav-heading"><span aria-hidden="true">★</span> Jogos favoritos</span><span class="sb-fav-count"></span><span class="sb-fav-chevron" aria-hidden="true">⌄</span>';
 panel.append(summary);panel.addEventListener('toggle',()=>{favoritesOpen=panel.open;});
 const list=document.createElement('div');list.className='sb-fav-list';panel.append(list);box.prepend(panel);return panel;
}
function paintFavoritePanel(panel){
 // A zero-count panel is redundant with the main 'Os meus' action. Keep
 // direct favorite links and any already-open panel accessible.
 panel.hidden=!favorites.length&&!panel.open&&location.hash!=='#favoritos';
 const signature=JSON.stringify(favorites);if(panel.dataset.favoritesSignature===signature)return;panel.dataset.favoritesSignature=signature;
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
 if(btn.parentElement.classList.contains('sb-fav-fixture-row')||btn.closest('.fixture-list[hidden]'))continue;
 const m=makeMatch(btn.dataset);if(!m||btn.disabled)continue;
 const n=String(btn.dataset.score||'').match(/^(\d+)\s*[:–-]\s*(\d+)$/);
 const wrap=document.createElement('div');wrap.className='sb-fav-fixture-row';btn.before(wrap);wrap.append(btn,star(m,n?score(n[1],n[2]):null));
 }
 for(const b of box.querySelectorAll('.sb-match-star'))paintStar(b,b.dataset.favoriteKey);
 }finally{if(favoriteObserver)favoriteObserver.observe(box,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});}
}
function setupFavorites(){
 const box=el('matches');if(!box||favoriteObserver)return;
 const followButton=el('sbAppFollowMatch');if(followButton){followButton.classList.remove('sb-app-only');followButton.classList.add('sb-fav-detail');followButton.addEventListener('click',follow);}
 favoriteObserver=new MutationObserver(records=>{if(!records.some(r=>r.type==='attributes'?r.target.classList.contains('fixture-list'):r.target===box||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches('.fixture-card,.fixture-list,.competition-block,.live-fixtures-layout')||n.querySelector('.fixture-card')))))return;if(favoriteQueued)return;favoriteQueued=true;requestAnimationFrame(()=>{favoriteQueued=false;refreshFavorites();});});
 refreshFavorites();if(favoritesOpen)requestAnimationFrame(()=>el('sbMatchFavorites')?.scrollIntoView({block:'start'}));
 window.addEventListener('storage',e=>{if(e.key==='sb_match_favorites_v1'){favorites=read('sb_match_favorites_v1',[]);if(!Array.isArray(favorites))favorites=[];favorites=favorites.filter(x=>x&&typeof x.key==='string'&&typeof x.home==='string'&&typeof x.away==='string');favoriteKeys=new Set(favorites.map(x=>x.key));state.watch=read('sb_app_match_watch_v1',[]);state.scores=read('sb_app_match_scores_v1',{});refreshFavorites();paintFollow();paintWatch();queuePushSync();}});
}

window.SBApp={applyCloudFavorites(items,watch,scores){favorites=Array.isArray(items)?items:[];favoriteKeys=new Set(favorites.map(x=>x.key));state.watch=Array.isArray(watch)?watch:[];state.scores=scores||{};persist();},setAlertPrefs(p){state.prefs={...state.prefs,goals:p.goals!==false,vip:p.vip!==false};save('sb_app_alert_prefs_v1',state.prefs);const g=el('sbAppGoals'),v=el('sbAppVip');if(g)g.checked=state.prefs.goals;if(v)v.checked=state.prefs.vip;queuePushSync();},mountPush(host){if(!installed||!host)return;const panel=document.querySelector('#sbAppAlerts .sb-app-push-panel');if(panel)host.append(panel);const watch=el('sbAppWatchList');if(watch&&!host.contains(watch)){const title=document.createElement('h3');title.textContent='Jogos de futebol com push (até 5)';host.append(title,watch);}paintWatch();refreshPushStatus();},setMatch(m){state.match=makeMatch(m);state.baseline=null;const n=String(m?.score||'').match(/^(\d+)\s*[:–-]\s*(\d+)$/);if(n)state.baseline=score(n[1],n[2]);paintFollow();},clearMatch(){state.match=null;state.baseline=null;paintFollow();},observeMatch:observe,vipPublished(n){if(installed&&state.prefs.vip&&n>0)toast('Novos prognósticos VIP',n===1?'Uma nova previsão VIP está disponível.':n+' novas previsões VIP disponíveis.');}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build,{once:true});else build();
const resizeNav=()=>{build();syncNavMode();};if(phoneMedia.addEventListener)phoneMedia.addEventListener('change',resizeNav);else phoneMedia.addListener?.(resizeNav);
window.addEventListener('pageshow',()=>{syncNavMode();paintDock();});
let keyboardFrame=0;
function keyboardState(){
 if(keyboardFrame)return;
 keyboardFrame=requestAnimationFrame(()=>{keyboardFrame=0;const focused=document.activeElement,editing=focused?.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]),textarea,[contenteditable=true]');
 const narrow=window.visualViewport&&window.innerHeight-window.visualViewport.height>130;
 rootHtml.classList.toggle('sb-keyboard-open',!!(editing&&narrow));
 });
}
window.visualViewport?.addEventListener('resize',keyboardState);document.addEventListener('focusin',keyboardState);document.addEventListener('focusout',keyboardState);
window.addEventListener('hashchange',()=>{paintDock();if(location.hash==='#favoritos'){favoritesOpen=true;const panel=el('sbMatchFavorites');if(panel){panel.hidden=false;panel.open=true;panel.scrollIntoView({block:'start'});}}});document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});if(installed)setInterval(poll,10000);
})();
