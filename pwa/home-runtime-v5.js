
const vipDb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
let currentVipUser=null;
let sbVipGateState="checking",sbVipGateRevision=0,sbVipRequestInFlight=false;
let sbVipDayMode='today',sbVipDayDate='',sbVipDayData=null,sbVipDaySignature='',sbVipDayLastFetch=0,sbVipDayRefreshInFlight=false;
let currentUserIsAdmin=false;
let adminCheckUserId=null;
async function checkCurrentUserIsAdmin(){if(!currentVipUser){currentUserIsAdmin=false;adminCheckUserId=null;return false;}if(adminCheckUserId===currentVipUser.id)return currentUserIsAdmin;adminCheckUserId=currentVipUser.id;try{const {data,error}=await vipDb.from('admin_users').select('user_id').eq('user_id',currentVipUser.id).maybeSingle();currentUserIsAdmin=!error&&!!data;}catch(error){currentUserIsAdmin=false;}return currentUserIsAdmin;}

async function reportPredictionComment(commentId,button){
 if(!currentVipUser){alert('Inicia sessão para denunciares um comentário.');return;}
 const reason=prompt('Motivo da denúncia:\n1 - Spam ou publicidade\n2 - Insultos ou assédio\n3 - Conteúdo ofensivo\n4 - Informação enganosa\n5 - Outro\n\nEscreve o número correspondente:');
 if(reason===null)return;
 const reasons={'1':'SPAM','2':'HARASSMENT','3':'OFFENSIVE','4':'MISINFORMATION','5':'OTHER'};
 const selected=reasons[reason.trim()];if(!selected){alert('Escolhe um motivo válido de 1 a 5.');return;}
 button.disabled=true;
 try{const {error}=await vipDb.from('prediction_comment_reports').insert({comment_id:commentId,reporter_user_id:currentVipUser.id,reason:selected});if(error){if(error.code==='23505')throw new Error('Já denunciaste este comentário.');throw error;}button.textContent='DENUNCIADO';button.disabled=true;alert('Denúncia enviada. Obrigado por ajudares a manter a comunidade segura.');}
 catch(error){button.disabled=false;alert('Não foi possível enviar a denúncia: '+error.message);}
}
async function deletePredictionComment(commentId,button){if(!currentVipUser||!currentUserIsAdmin)return;if(!confirm('Queres mesmo apagar este comentário?'))return;button.disabled=true;try{const {error}=await vipDb.from('prediction_comments').delete().eq('id',commentId);if(error)throw error;const card=button.closest('.prediction-comments');if(card){const list=card.querySelector('.comment-list');const predictionId=card.dataset.predictionId;const hint=card.querySelector('.comment-hint');await loadPredictionComments(predictionId,list,hint);}}catch(error){alert('Não foi possível apagar o comentário: '+error.message);button.disabled=false;}}
let currentProfileAvatarUrl=null;
let notificationRows=[];
let notificationsChannel=null;
let notificationAudioContext=null;
let notificationSoundReady=false;
let notificationToastTimer=null;
document.addEventListener('pointerdown',()=>{
  try{
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextClass)return;
    if(!notificationAudioContext)notificationAudioContext=new AudioContextClass();
    notificationAudioContext.resume().then(()=>{notificationSoundReady=true;}).catch(()=>{});
  }catch(error){console.warn('Som de notificações indisponível.',error);}
},{once:true});
function playNotificationSound(){
  if(!notificationSoundReady||!notificationAudioContext)return;
  try{
    const oscillator=notificationAudioContext.createOscillator();
    const gain=notificationAudioContext.createGain();
    oscillator.type='sine';oscillator.frequency.setValueAtTime(880,notificationAudioContext.currentTime);
    oscillator.frequency.setValueAtTime(1175,notificationAudioContext.currentTime+0.12);
    gain.gain.setValueAtTime(0.0001,notificationAudioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.16,notificationAudioContext.currentTime+0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001,notificationAudioContext.currentTime+0.32);
    oscillator.connect(gain);gain.connect(notificationAudioContext.destination);
    oscillator.start();oscillator.stop(notificationAudioContext.currentTime+0.34);
  }catch(error){console.warn('Não foi possível reproduzir o som.',error);}
}
function showNotificationToast(title,message){
  const toast=document.getElementById('notificationToast');
  document.getElementById('notificationToastTitle').textContent=title||'Nova notificação';
  document.getElementById('notificationToastMessage').textContent=message||'Tens uma nova atualização no SUPER BETS.';
  toast.style.display='block';
  if(notificationToastTimer)clearTimeout(notificationToastTimer);
  notificationToastTimer=setTimeout(hideNotificationToast,6500);
}
function animateNotificationArrival(){
  const bell=document.getElementById("notificationTrigger");
  const menu=document.getElementById("userMenuTrigger");
  bell.classList.remove("is-alerting");
  menu.classList.add("is-highlighted");
  void bell.offsetWidth;
  bell.classList.add("is-alerting");
  setTimeout(()=>bell.classList.remove("is-alerting"),2600);
  setTimeout(()=>menu.classList.remove("is-highlighted"),5500);
}
function hideNotificationToast(){
  document.getElementById('notificationToast').style.display='none';
  if(notificationToastTimer){clearTimeout(notificationToastTimer);notificationToastTimer=null;}
}
function subscribeToNotifications(user){
  if(notificationsChannel){vipDb.removeChannel(notificationsChannel);notificationsChannel=null;}
  if(!user)return;
  notificationsChannel=vipDb.channel('notifications-'+user.id)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:'user_id=eq.'+user.id},(payload)=>{
      const incoming=payload.new||{};
      showNotificationToast(incoming.title,incoming.message);
      playNotificationSound();
      animateNotificationArrival();
      loadNotifications();
    })
    .subscribe();
}
function toggleNotifications(){const panel=document.getElementById('notificationPanel'),trigger=document.getElementById('notificationTrigger');const opening=panel.style.display==='none';panel.style.display=opening?'block':'none';trigger.setAttribute('aria-expanded',String(opening));if(opening)loadNotifications();}
async function loadNotifications(){
const list=document.getElementById('notificationsList'),count=document.getElementById('notificationCount');
if(!currentVipUser){list.innerHTML='<div class="notification-empty">Inicia sessão para veres as tuas notificações.</div>';count.style.display='none';return;}
list.innerHTML='<div class="notification-empty">A carregar...</div>';
const {data,error}=await vipDb.from('notifications').select('id,type,title,message,created_at,read_at,prediction_id').eq('user_id',currentVipUser.id).order('created_at',{ascending:false}).limit(30);
if(error){list.textContent='Não foi possível carregar: '+error.message;return;}
notificationRows=data||[];const unread=notificationRows.filter(n=>!n.read_at).length;
count.textContent=unread>9?'9+':String(unread);count.style.display=unread?'grid':'none';
list.replaceChildren();
if(!notificationRows.length){const empty=document.createElement('div');empty.className='notification-empty';empty.textContent='Ainda não tens notificações.';list.append(empty);return;}
notificationRows.forEach(n=>{const item=document.createElement('div');item.className='notification-item'+(n.read_at?'':' unread');const title=document.createElement('strong');title.textContent=n.title;const message=document.createElement('div');message.textContent=n.message;const date=document.createElement('small');date.textContent=new Date(n.created_at).toLocaleString('pt-PT');item.append(title,message,date);item.style.cursor='pointer';item.title='Clica para abrir a previsão';item.addEventListener('click',()=>openNotification(n));list.append(item);});
}
async function markNotificationRead(id){const {error}=await vipDb.from('notifications').update({read_at:new Date().toISOString()}).eq('id',id);if(error){console.error(error);return;}await loadNotifications();}
async function openNotification(n){if(!n.read_at){const {error}=await vipDb.from('notifications').update({read_at:new Date().toISOString()}).eq('id',n.id);if(error){console.error(error);return;}await loadNotifications();}const panel=document.getElementById('notificationPanel'),trigger=document.getElementById('notificationTrigger');panel.style.display='none';trigger.setAttribute('aria-expanded','false');let target=null;if(n.prediction_id)target=document.getElementById('vip-prediction-'+n.prediction_id);if(!target&&n.type&&n.type.startsWith('FREE_'))target=document.getElementById('predictions');if(!target)target=document.getElementById('vip-content');if(target){const view=target.closest('[data-sb-view]')?.dataset.sbView||'vip';window.sbNavigateView?.(view);setTimeout(()=>{if(target.getClientRects().length)target.scrollIntoView({behavior:'smooth',block:'start'});},100);target.classList.remove('notification-target-highlight');void target.offsetWidth;target.classList.add('notification-target-highlight');setTimeout(()=>target.classList.remove('notification-target-highlight'),2200);}}
async function markAllNotificationsRead(){if(!currentVipUser)return;const {error}=await vipDb.from('notifications').update({read_at:new Date().toISOString()}).eq('user_id',currentVipUser.id).is('read_at',null);if(error){console.error(error);return;}await loadNotifications();}
function vipShowUser(user){currentVipUser=user;loadNotifications();document.getElementById('vipLoggedOut').style.display='none';document.getElementById('vipLoggedIn').style.display='block';document.getElementById('vipAccount').textContent='Sessão iniciada: '+user.email;updateNavProfile(null,user);refreshVipStatus(user);if(typeof allPredictions!=='undefined')renderPredictionCards();}
function vipShowGuest(){currentVipUser=null;loadNotifications();document.getElementById('vipLoggedOut').style.display='block';document.getElementById('vipLoggedIn').style.display='none';document.getElementById('vipStatus').textContent='';document.getElementById('navUserLabel').textContent='Entrar / Perfil';document.getElementById('userMenuTitle').textContent='A tua conta SUPER BETS';document.getElementById('userMenuSubtitle').textContent='Inicia sessão ou cria o teu perfil';document.getElementById('navUserAvatar').style.display='none';if(typeof allPredictions!=='undefined')renderPredictionCards();}
function vipSay(message){document.getElementById('vipMessage').textContent=message}
function toggleUserMenu(){const panel=document.getElementById('userMenuPanel'),trigger=document.getElementById('userMenuTrigger');const opening=panel.style.display==='none';panel.style.display=opening?'block':'none';trigger.setAttribute('aria-expanded',String(opening))}
function openUserMenu(){const panel=document.getElementById('userMenuPanel');panel.style.display='block';document.getElementById('userMenuTrigger').setAttribute('aria-expanded','true')}
document.addEventListener('click',event=>{const wrap=document.querySelector('.user-menu-wrap');if(wrap&&!wrap.contains(event.target)){document.getElementById('userMenuPanel').style.display='none';document.getElementById('userMenuTrigger').setAttribute('aria-expanded','false')}});
function sbHideVipContent(clear=false){
 const section=document.getElementById("vip-content");if(section)section.style.display="none";
 if(clear){
  sbVipDayMode='today';sbVipDayDate='';sbVipDayData=null;sbVipDaySignature='';sbVipDayLastFetch=0;
  document.getElementById('sbVipDayLabel').textContent='';
  document.getElementById('sbVipDayTitle').textContent='Previsões VIP de hoje';
  document.querySelectorAll('[data-vip-day]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.vipDay==='today')));
  for(const id of ["vipPredictionGrid","vipFilterControls","vipPerformanceChart","vipCompetitionStats"])document.getElementById(id)?.replaceChildren();
  const count=document.getElementById("vipFilteredCount"),more=document.getElementById("vipMoreButton");if(count)count.textContent="—";if(more){more.hidden=true;more.onclick=null;}
  for(const id of ["vipTotalStat","vipWonStat","vipLostStat","vipPendingStat","vipRateStat","vipBestWinStreak","vipWorstLoseStreak","vipAverageOdds"]){const el=document.getElementById(id);if(el)el.textContent="—";}
 }
}
function sbRenderAccessSteps(state){
 const steps={
 checking:[["A verificar","active"],["Por verificar",""],["Por verificar",""]],
 guest:[["Por iniciar","active"],["Por enviar",""],["Por aprovar",""]],
 eligible:[["Iniciada","done"],["Por enviar","active"],["Por aprovar",""]],
 sending:[["Iniciada","done"],["A enviar","active"],["Por aprovar",""]],
 pending:[["Iniciada","done"],["Enviado","done"],["Em análise","active"]],
 approved:[["Iniciada","done"],["Validado","done"],["Ativo","done"]],
 rejected:[["Iniciada","done"],["Recusado","blocked"],["Sem acesso",""]],
 blocked:[["Iniciada","done"],["—",""],["Bloqueado","blocked"]],
 error:[["A verificar","active"],["Indisponível",""],["Indisponível",""]]
 };
 (steps[state]||steps.error).forEach(([label,phase],i)=>{const node=document.getElementById(["sbAccessStepAccount","sbAccessStepRequest","sbAccessStepApproval"][i]);if(!node)return;node.dataset.phase=phase;node.querySelector("small").textContent=label;node.querySelector("span").textContent=phase==="done"?"✓":String(i+1);});
}
function sbSetVipGate(state,feedback=""){
 sbVipGateState=state;
 const gate=document.getElementById("sbVipGate"),action=document.getElementById("sbVipGateAction"),profile=document.getElementById("sbVipGateProfile"),message=document.getElementById("sbVipGateFeedback");
 if(!gate||!action)return;
 const states={
  checking:["A verificar","Estamos a confirmar o estado do teu acesso.","A verificar…",true],
  guest:["Sessão por iniciar","Cria uma conta ou inicia sessão para poderes pedir acesso VIP.","Iniciar sessão / criar conta",false],
  eligible:["Ainda sem acesso","Envia um pedido. A administração analisa cada inscrição antes de aprovar.","Pedir acesso VIP",false],
  rejected:["Pedido anterior recusado","Podes enviar um novo pedido para análise manual.","Voltar a pedir acesso",false],
  pending:["Pedido pendente","O teu pedido já foi enviado. Aguarda a decisão da administração.","Consultar estado",false],
  approved:["Acesso aprovado","Já tens acesso às previsões, análises e estatísticas VIP.","Ver previsões VIP",false],
  blocked:["Acesso bloqueado","O teu acesso foi restringido pela administração.","Consultar estado",false],
  error:["Estado indisponível","Não foi possível confirmar o teu acesso neste momento.","Tentar novamente",false],
  sending:["A enviar pedido","A confirmar o teu pedido de acesso VIP.","A enviar…",true]
 };
 const item=states[state]||states.error;gate.dataset.access=state;
 document.getElementById("sbVipGateStatus").textContent=item[0];
 document.getElementById("sbVipGateDescription").textContent=item[1];
 action.textContent=item[2];action.disabled=item[3];profile.hidden=!currentVipUser;
 message.hidden=!feedback;message.textContent=feedback;
 sbRenderAccessSteps(state);
}
document.getElementById("sbVipGateAction")?.addEventListener("click",event=>{
 event.stopPropagation();
 if(sbVipGateState==="guest"){
  openUserMenu();
  document.getElementById("vipEmail")?.focus({preventScroll:true});
  return;
 }
 if(sbVipGateState==="approved"){
  const section=document.getElementById("vip-content");
  if(section&&section.style.display!=="none"){const heading=section.querySelector("h2");if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}section.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});}
  else if(currentVipUser)refreshVipStatus(currentVipUser);
  return;
 }
 if(["eligible","rejected"].includes(sbVipGateState)){requestVip();return;}
 if(["pending","blocked","error"].includes(sbVipGateState)){if(currentVipUser)refreshVipStatus(currentVipUser);else{sbSetVipGate("guest");openUserMenu();}}
});

async function updateNavProfile(profile,user){const label=document.getElementById('navUserLabel'),avatar=document.getElementById('navUserAvatar');if(user&&!profile){const {data}=await vipDb.from('profiles').select('username,display_name,avatar_url').eq('user_id',user.id).maybeSingle();profile=data||null}const display=profile?.display_name||profile?.username||user?.email?.split('@')[0]||'A minha conta';label.textContent=display;document.getElementById('userMenuTitle').textContent=display;document.getElementById('userMenuSubtitle').textContent=profile?.username?'@'+profile.username:(user?.email||'Conta SUPER BETS');if(profile?.avatar_url){avatar.src=profile.avatar_url;avatar.style.display='block'}else{avatar.removeAttribute('src');avatar.style.display='none'}}
function vipShowUser(user){currentVipUser=user;loadNotifications();subscribeToNotifications(user);document.getElementById('vipLoggedOut').style.display='none';document.getElementById('vipLoggedIn').style.display='block';document.getElementById('vipAccount').textContent='Sessão iniciada: '+user.email;updateNavProfile(null,user);refreshVipStatus(user)}
function vipShowGuest(){currentVipUser=null;sbVipGateRevision++;sbHideVipContent(true);sbSetVipGate('guest');if(notificationsChannel){vipDb.removeChannel(notificationsChannel);notificationsChannel=null;}loadNotifications();document.getElementById('vipLoggedOut').style.display='block';document.getElementById('vipLoggedIn').style.display='none';document.getElementById('vipStatus').textContent='';document.getElementById('navUserLabel').textContent='Entrar / Perfil';document.getElementById('userMenuTitle').textContent='A tua conta SUPER BETS';document.getElementById('userMenuSubtitle').textContent='Inicia sessão ou cria o teu perfil';document.getElementById('navUserAvatar').style.display='none'}
async function vipSignUp(){
const email=document.getElementById('vipEmail').value.trim(),password=document.getElementById('vipPassword').value;
if(!email||password.length<6){vipSay('Introduz um email válido e uma palavra-passe com pelo menos 6 caracteres.');return}
vipSay('A criar conta...');
const {data,error}=await vipDb.auth.signUp({email,password});
if(error){vipSay(error.message);return}
if(data.session){vipShowUser(data.user);vipSay('Conta criada. Já podes pedir acesso VIP.')}
else{vipSay('Conta criada! Confirma o teu email através da mensagem enviada e depois inicia sessão aqui.')}
}
async function vipSignIn(){
const email=document.getElementById('vipEmail').value.trim(),password=document.getElementById('vipPassword').value;
if(!email||!password){vipSay('Introduz o email e a palavra-passe.');return}
vipSay('A iniciar sessão...');
const {data,error}=await vipDb.auth.signInWithPassword({email,password});
if(error){vipSay(error.message);return}
vipShowUser(data.user);vipSay('Sessão iniciada.')
}
async function vipResetPassword(){
const email=document.getElementById('vipEmail').value.trim();
if(!email){vipSay('Escreve primeiro o teu email para receberes o link de recuperação.');return}
vipSay('A enviar email de recuperação...');
const {error}=await vipDb.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+'/profile.html'});
if(error){vipSay('Não foi possível enviar: '+error.message);return}
vipSay('Email enviado! Abre a mensagem e segue o link para criares uma nova palavra-passe.');
}
async function vipSignOut(){await vipDb.auth.signOut();vipShowGuest();vipSay('Sessão terminada.')}
async function refreshVipStatus(user){
const status=document.getElementById('vipStatus'),button=document.getElementById('vipRequestButton'),revision=++sbVipGateRevision;
const active=()=>currentVipUser?.id===user?.id&&revision===sbVipGateRevision;
if(!active())return;
button.disabled=true;button.style.display='none';status.textContent='A verificar o teu acesso...';sbSetVipGate('checking');sbHideVipContent(true);
try{
const {data:banned,error:banError}=await vipDb.rpc('is_user_vip_banned',{p_user_id:user.id});if(!active())return;if(banError)throw banError;
if(banned){status.textContent='O teu acesso à comunidade foi bloqueado pela administração.';sbSetVipGate('blocked');return;}
const {data:member,error:memberError}=await vipDb.from('vip_members').select('user_id').eq('user_id',user.id).maybeSingle();if(!active())return;if(memberError)throw memberError;
if(member){const loaded=await loadVipPredictions(user,revision);if(!active())return;if(!loaded)throw new Error('Não foi possível confirmar as previsões VIP.');status.textContent='✓ Acesso VIP aprovado. Bem-vindo!';sbSetVipGate('approved');return;}
const {data:requests,error}=await vipDb.from('vip_requests').select('status,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(1);if(!active())return;if(error)throw error;
const latest=requests&&requests.length?requests[0]:null;
if(latest&&latest.status==='PENDING'){status.textContent='O teu pedido está pendente de aprovação.';sbSetVipGate('pending');return;}
if(latest&&latest.status==='REJECTED'){status.textContent='O pedido anterior foi recusado. Podes voltar a pedir acesso.';sbSetVipGate('rejected');}
else{status.textContent='Ainda não pediste acesso VIP.';sbSetVipGate('eligible');}
button.style.display='inline-flex';button.disabled=false;
}catch(error){if(!active())return;status.textContent='Não foi possível verificar o acesso: '+error.message;sbSetVipGate('error');}
}


function sbVipDayChange(mode){
 if(sbVipGateState!=='approved'||!currentVipUser||sbVipDayData===null)return;
 sbVipDayMode=mode;renderVipPredictions(sbVipDayData);
}
function sbVipDayUpdate(){
 if(sbVipGateState!=='approved'||!currentVipUser||sbVipDayData===null)return false;
 const now=sbPredLisbonDay();if(now===sbVipDayDate)return false;
 renderVipPredictions(sbVipDayData);return true;
}
function renderVipPredictions(rows){
const section=document.getElementById('vip-content'),grid=document.getElementById('vipPredictionGrid');
sbVipDayDate=sbPredLisbonDay();
const dailyRows=sbPredDayRows(rows,sbVipDayMode,sbVipDayDate);
document.querySelectorAll('[data-vip-day]').forEach(btn=>{btn.setAttribute('aria-pressed',String(btn.dataset.vipDay===sbVipDayMode));btn.onclick=()=>sbVipDayChange(btn.dataset.vipDay);});
document.getElementById('sbVipDayLabel').textContent=sbVipDayMode==='today'?sbPredLisbonLabelFormatter.format(new Date()):'Publicações anteriores';
document.getElementById('sbVipDayTitle').textContent=sbVipDayMode==='today'?'Previsões VIP de hoje':'Histórico de previsões VIP';
section.style.display='block';grid.replaceChildren();
const total=rows.length;
const won=rows.filter(p=>p.status==='WON').length;
const lost=rows.filter(p=>p.status==='LOST').length;
const pending=rows.filter(p=>p.status==='PENDING').length;
const settled=won+lost;
document.getElementById('vipTotalStat').textContent=String(total);
document.getElementById('vipWonStat').textContent=String(won);
document.getElementById('vipLostStat').textContent=String(lost);
document.getElementById('vipPendingStat').textContent=String(pending);
document.getElementById('vipRateStat').textContent=settled?Math.round(won/settled*100)+'%':'—';
renderVipAdvancedStats(rows);
const controls=document.getElementById('vipFilterControls');controls.replaceChildren();
const filters=document.createElement('div');filters.className='sb-member-filters';let currentStatus='ALL';
const dailyTotals={ALL:dailyRows.length,PENDING:0,WON:0,LOST:0};dailyRows.forEach(p=>dailyTotals[safeStatus(p.status)]++);
const statusLabels=[['ALL','Todas',dailyTotals.ALL],['PENDING','Pendentes',dailyTotals.PENDING],['WON','Ganhas',dailyTotals.WON],['LOST','Perdidas',dailyTotals.LOST]];
statusLabels.forEach(([value,label,qty])=>{const btn=document.createElement('button');btn.type='button';btn.dataset.status=value;btn.setAttribute('aria-pressed',String(value==='ALL'));const name=document.createElement('span');name.textContent=label;const n=document.createElement('b');n.textContent=String(qty);btn.append(name,n);filters.append(btn);btn.addEventListener('click',()=>{currentStatus=value;applyFilters();});});
const search=document.createElement('input');search.type='search';search.placeholder='Pesquisar jogo, seleção ou mercado…';search.setAttribute('aria-label','Pesquisar previsões VIP');
const league=document.createElement('select');league.setAttribute('aria-label','Filtrar por competição');
const allLeague=document.createElement('option');allLeague.value='ALL';allLeague.textContent='Todas as competições';league.append(allLeague);
[...new Set(dailyRows.map(p=>(p.league||'Sem competição').trim()))].sort((a,b)=>a.localeCompare(b)).forEach(name=>{const option=document.createElement('option');option.value=name;option.textContent=name;league.append(option);});
const sort=document.createElement('select');sort.setAttribute('aria-label','Ordenar previsões VIP');[['recent','Mais recentes'],['oldest','Mais antigas']].forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;sort.append(option);});
const clear=document.createElement('button');clear.type='button';clear.className='sb-member-reset';clear.textContent='Limpar filtros';
const tools=document.createElement('div');tools.className='sb-member-tools';tools.append(search,league,sort,clear);controls.append(filters,tools);
const count=document.getElementById('vipFilteredCount'),more=document.getElementById('vipMoreButton');let filtered=[],visible=0;
function showNext(reset=false){
 if(reset){visible=0;grid.replaceChildren();}
 const next=filtered.slice(visible,visible+18);renderVipPredictionCards(next,visible>0,dailyRows.length>0);
 visible+=next.length;count.textContent=filtered.length?(visible===filtered.length?filtered.length+' previsões':visible+' de '+filtered.length+' previsões'):'0 previsões';more.hidden=visible>=filtered.length;
}
function applyFilters(){
 const term=predictionNameKey(search.value),selectedLeague=league.value;
 filtered=dailyRows.filter(p=>(currentStatus==='ALL'||safeStatus(p.status)===currentStatus)&&(selectedLeague==='ALL'||(p.league||'Sem competição').trim()===selectedLeague)&&predictionNameKey([p.match,p.league,p.market,p.selection,p.analysis].filter(Boolean).join(' ')).includes(term));
 if(sort.value==='oldest')filtered.reverse();
 filters.querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.status===currentStatus)));
 clear.disabled=currentStatus==='ALL'&&!term&&selectedLeague==='ALL'&&sort.value!=='oldest';showNext(true);
}
search.addEventListener('input',applyFilters);league.addEventListener('change',applyFilters);sort.addEventListener('change',applyFilters);
clear.addEventListener('click',()=>{currentStatus='ALL';search.value='';league.value='ALL';sort.value='recent';applyFilters();});
more.onclick=()=>showNext();applyFilters();
}
function renderVipPredictionCards(rows,append=false,hasRows=true){
const grid=document.getElementById('vipPredictionGrid');if(!append)grid.replaceChildren();
if(!rows.length){const empty=document.createElement('div');empty.className='empty';empty.textContent=hasRows?'Não foram encontradas previsões com estes filtros.':sbVipDayMode==='today'?'Ainda não há previsões VIP publicadas hoje. As novas previsões aparecerão aqui automaticamente.':'Ainda não existem publicações VIP anteriores.';grid.append(empty);return;}
rows.forEach(p=>{
const card=document.createElement('article');card.className='card sb-member-pick';card.id='vip-prediction-'+p.id;const status=safeStatus(p.status);card.dataset.status=status;
const top=document.createElement('div');top.className='sb-member-pick-top';const tag=document.createElement('span');tag.className='tag';tag.textContent=status==='PENDING'?'● Pendente':status==='WON'?'✓ Ganha':'× Perdida';top.append(tag);const date=new Date(p.created_at||'');if(Number.isFinite(date.getTime())){const stamp=document.createElement('time');stamp.dateTime=date.toISOString();stamp.textContent=date.toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon'});stamp.title='Data de publicação';top.append(stamp);}
const match=document.createElement('h3');match.className='match';match.textContent=p.match||'Jogo';const teams=predictionSplitTeams(p.match);if(teams){match.classList.add('prediction-teams');match.replaceChildren();teams.forEach((name,index)=>{if(index){const vs=document.createElement('span');vs.className='prediction-vs';vs.textContent='VS';match.append(vs);}const team=document.createElement('span');team.className='prediction-team';const b=document.createElement('b');b.textContent=name;team.append(b);match.append(team);});}
const league=document.createElement('div');league.className='league';league.textContent=p.league||'Competição';
const pick=document.createElement('div');pick.className='pick';const copy=document.createElement('div');copy.className='sb-member-selection';const market=document.createElement('small');market.textContent=p.market||'Mercado não indicado';const selection=document.createElement('strong');selection.textContent=p.selection||'—';copy.append(market,selection);const odds=document.createElement('span');odds.className='odds';const label=document.createElement('small');label.textContent='ODD';const value=document.createElement('b');value.textContent=p.odds??'—';odds.append(label,value);pick.append(copy,odds);
card.append(top,league,match,pick);
if(p.analysis){const details=document.createElement('details');details.className='sb-member-analysis';const summary=document.createElement('summary');summary.textContent='Ler análise';const analysis=document.createElement('p');analysis.textContent=p.analysis;details.append(summary,analysis);card.append(details);}
grid.append(card);predictionBadgeForCard(p,card);
});
}
function renderVipAdvancedStats(rows){
 const settled=rows.filter(p=>p.status==='WON'||p.status==='LOST').slice().sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
 let currentType='',currentCount=0,bestWins=0,worstLosses=0,running=0;
 const points=[0],competitions=Object.create(null);
 settled.forEach(p=>{
  const won=p.status==='WON';
  const type=won?'WON':'LOST';
  if(type===currentType)currentCount++;else{currentType=type;currentCount=1;}
  if(won)bestWins=Math.max(bestWins,currentCount);else worstLosses=Math.max(worstLosses,currentCount);
  running+=won?1:-1;points.push(running);
  const league=(p.league||'Sem competição').trim();
  if(!competitions[league])competitions[league]={won:0,lost:0};
  competitions[league][won?'won':'lost']++;
 });
 const odds=settled.map(p=>Number(p.odds)).filter(n=>Number.isFinite(n)&&n>0);
 document.getElementById('vipBestWinStreak').textContent=String(bestWins);
 document.getElementById('vipWorstLoseStreak').textContent=String(worstLosses);
 document.getElementById('vipAverageOdds').textContent=odds.length?(odds.reduce((a,b)=>a+b,0)/odds.length).toFixed(2).replace('.',','):'—';
 const svg=document.getElementById('vipPerformanceChart');svg.replaceChildren();
 const ns='http://www.w3.org/2000/svg',W=600,H=210,pad=24,min=Math.min(0,...points),max=Math.max(0,...points),range=Math.max(1,max-min);
 const y=v=>H-pad-((v-min)/range)*(H-2*pad),x=i=>pad+(i/Math.max(1,points.length-1))*(W-2*pad);
 const axis=document.createElementNS(ns,'line');axis.setAttribute('x1',pad);axis.setAttribute('x2',W-pad);axis.setAttribute('y1',y(0));axis.setAttribute('y2',y(0));axis.setAttribute('stroke','#765397');axis.setAttribute('stroke-dasharray','5 5');svg.append(axis);
 if(settled.length){
  const poly=document.createElementNS(ns,'polyline');poly.setAttribute('fill','none');poly.setAttribute('stroke','#c393f4');poly.setAttribute('stroke-width','4');poly.setAttribute('stroke-linecap','round');poly.setAttribute('stroke-linejoin','round');poly.setAttribute('points',points.map((v,i)=>x(i)+','+y(v)).join(' '));svg.append(poly);
  const last=document.createElementNS(ns,'circle');last.setAttribute('cx',x(points.length-1));last.setAttribute('cy',y(points[points.length-1]));last.setAttribute('r','5');last.setAttribute('fill','#d8b4fe');svg.append(last);
  const start=document.createElementNS(ns,'text');start.setAttribute('x',pad);start.setAttribute('y',H-4);start.textContent='Início';svg.append(start);
  const end=document.createElementNS(ns,'text');end.setAttribute('x',W-pad);end.setAttribute('y',H-4);end.setAttribute('text-anchor','end');end.textContent='Mais recente';svg.append(end);
 }else{
  const empty=document.createElementNS(ns,'text');empty.setAttribute('x',W/2);empty.setAttribute('y',H/2);empty.setAttribute('text-anchor','middle');empty.textContent='Ainda sem resultados concluídos';svg.append(empty);
 }
 const list=document.getElementById('vipCompetitionStats');list.replaceChildren();
 const entries=Object.entries(competitions).sort((a,b)=>(b[1].won+b[1].lost)-(a[1].won+a[1].lost));
 if(!entries.length){const p=document.createElement('p');p.className='sub';p.textContent='Ainda não existem resultados por competição.';list.append(p);return;}
 entries.forEach(([name,v])=>{const total=v.won+v.lost,rate=Math.round(v.won/total*100);const row=document.createElement('div');row.className='vip-competition-row';const label=document.createElement('span');label.textContent=name;const value=document.createElement('strong');value.textContent=v.won+'V · '+v.lost+'D · '+rate+'%';row.append(label,value);const track=document.createElement('div');track.className='vip-competition-track';const fill=document.createElement('span');fill.style.width=rate+'%';track.append(fill);list.append(row,track);});
}
async function loadVipPredictions(user,revision){
 const active=()=>currentVipUser?.id===user.id&&revision===sbVipGateRevision;
 if(!active())return false;
 const {data:member,error:memberError}=await vipDb.from('vip_members').select('user_id').eq('user_id',user.id).maybeSingle();if(!active())return false;if(memberError)throw memberError;if(!member)return false;
 const {data,error}=await vipDb.from('vip_predictions').select('*').order('created_at',{ascending:false});
 if(!active())return false;if(error)throw error;
 const rows=data||[],signature=JSON.stringify(rows),changed=sbVipDayData===null||signature!==sbVipDaySignature;
 if(sbVipDayData&&sbVipGateState==='approved'){const old=new Set(sbVipDayData.map(p=>String(p.id)));window.SBApp?.vipPublished(rows.filter(p=>!old.has(String(p.id))).length);}
 sbVipDayData=rows;sbVipDaySignature=signature;sbVipDayLastFetch=Date.now();
 if(changed||sbVipDayDate!==sbPredLisbonDay())renderVipPredictions(rows);
 return true;
}
async function sbVipDayAutoRefresh(){
 const changed=sbVipDayUpdate();
 if(document.hidden||sbVipGateState!=='approved'||!currentVipUser||sbVipDayRefreshInFlight||(!changed&&Date.now()-sbVipDayLastFetch<60000))return;
 const user=currentVipUser,revision=sbVipGateRevision;
 const active=()=>currentVipUser?.id===user.id&&revision===sbVipGateRevision&&sbVipGateState==='approved';
 sbVipDayRefreshInFlight=true;sbVipDayLastFetch=Date.now();
 try{
  const {data:banned,error}=await vipDb.rpc('is_user_vip_banned',{p_user_id:user.id});if(!active())return;if(error)throw error;
  if(banned){await refreshVipStatus(user);return;}
  const loaded=await loadVipPredictions(user,revision);if(!active())return;if(!loaded)await refreshVipStatus(user);
 }catch(error){if(active())await refreshVipStatus(user);}
 finally{sbVipDayRefreshInFlight=false;}
}
async function requestVip(){
 if(sbVipRequestInFlight||!currentVipUser||!["eligible","rejected"].includes(sbVipGateState))return;
 const initial=currentVipUser.id,previous=sbVipGateState,button=document.getElementById('vipRequestButton');
 sbVipRequestInFlight=true;button.disabled=true;sbSetVipGate("sending");vipSay('A enviar pedido...');
 try{
 const {data:{user},error:authError}=await vipDb.auth.getUser();if(authError)throw authError;if(!user||user.id!==initial||currentVipUser?.id!==initial)throw new Error('Inicia sessão primeiro.');
 const {data:banned,error:banError}=await vipDb.rpc('is_user_vip_banned',{p_user_id:user.id});if(banError)throw banError;if(banned){await refreshVipStatus(user);return;}
 const {data:member,error:memberError}=await vipDb.from('vip_members').select('user_id').eq('user_id',user.id).maybeSingle();if(memberError)throw memberError;
 const {data:requests,error:requestError}=await vipDb.from('vip_requests').select('status,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(1);if(requestError)throw requestError;
 if(member||requests?.[0]?.status==='PENDING'){await refreshVipStatus(user);return;}
 if(currentVipUser?.id!==initial)return;
 const {error}=await vipDb.from('vip_requests').insert({user_id:user.id,status:'PENDING'});if(error)throw error;
 if(currentVipUser?.id!==initial)return;
 vipSay('✓ Pedido enviado! A administração vai analisar o teu acesso.');await refreshVipStatus(user);
 if(currentVipUser?.id===initial&&sbVipGateState==="pending")sbSetVipGate("pending","Pedido enviado com sucesso.");
 }catch(error){if(currentVipUser?.id===initial){vipSay('Não foi possível enviar o pedido: '+error.message);sbSetVipGate(previous,'Não foi possível enviar o pedido. Tenta novamente.');button.disabled=false;}}
 finally{sbVipRequestInFlight=false;}
}
async function loadPublicCommunity(){
 const grid=document.getElementById('publicProfilesGrid'),count=document.getElementById('publicProfilesCount'),next=document.getElementById('publicProfilesMore'),prev=document.getElementById('publicProfilesPrev'),panel=document.getElementById('publicProfilesPanel'),toggle=document.getElementById('publicProfilesToggle'),preview=document.getElementById('publicProfilesPreview'),pageLabel=document.getElementById('publicProfilesPage');
 const size=6;let page=0,total=null,busy=false;
 function avatarFor(profile){
  const display=profile.display_name?.trim()||profile.username;
  const box=document.createElement('div');box.className='sb-directory-avatar';
  const fallback=document.createElement('span');fallback.textContent=(display||'SB').slice(0,2).toLocaleUpperCase('pt-PT');fallback.setAttribute('aria-hidden','true');box.append(fallback);
  if(profile.avatar_url){const avatar=document.createElement('img');avatar.alt='';avatar.loading='lazy';avatar.decoding='async';avatar.src=profile.avatar_url;avatar.onerror=()=>avatar.remove();box.append(avatar);}return box;
 }
 function createMember(profile){
  const item=document.createElement('article');item.className='sb-directory-member';
  const display=profile.display_name?.trim()||profile.username;
  const identity=document.createElement('div');identity.className='sb-directory-identity';const name=document.createElement('h3');name.textContent=display;name.title=display;const username=document.createElement('span');username.className='sb-directory-username';username.textContent='@'+profile.username;identity.append(name,username);
  const score=[!!profile.avatar_url,!!profile.display_name?.trim(),/^[a-z0-9_]{3,20}$/i.test(profile.username||''),!!profile.bio?.trim()].filter(Boolean).length*25;
  const badge=document.createElement('span');badge.className='sb-directory-level';badge.textContent=['NOVATO','MEMBRO','ATIVO','PRO','ELITE'][Math.min(4,Math.floor(score/25))];badge.setAttribute('aria-label','Nível '+badge.textContent);
  const head=document.createElement('div');head.className='sb-directory-row';head.append(avatarFor(profile),identity,badge);item.append(head);
  if(profile.bio?.trim()){const bio=document.createElement('p');bio.className='sb-directory-bio';bio.textContent=profile.bio.trim();item.append(bio);}return item;
 }
 function message(text,retry){const el=document.createElement('div');el.className='empty';el.textContent=text;if(retry){const btn=document.createElement('button');btn.type='button';btn.className='sb-directory-retry';btn.textContent='Tentar novamente';btn.onclick=retry;el.append(btn);}grid.replaceChildren(el);}
 async function loadPage(target){
  if(busy||target<0||(total!==null&&target>0&&target*size>=total))return;
  busy=true;prev.disabled=true;next.disabled=true;grid.setAttribute('aria-busy','true');
  try{
   const {data,error,count:receivedTotal}=await vipDb.from('profiles').select('username,display_name,bio,avatar_url,created_at',{count:'exact'}).not('username','is',null).order('created_at',{ascending:false}).order('username',{ascending:true}).range(target*size,target*size+size-1);
   if(error)throw error;
   const profiles=Array.isArray(data)?data:[];total=Number.isInteger(receivedTotal)?receivedTotal:null;page=target;
   if(total!==null)count.textContent=total.toLocaleString('pt-PT')+' '+(total===1?'membro público':'membros públicos');else count.textContent='Membros públicos';
   if(page===0){preview.replaceChildren(...profiles.slice(0,4).map(avatarFor));}
   if(profiles.length)grid.replaceChildren(...profiles.map(createMember));else message('Ainda não existem perfis públicos nesta página.');
   pageLabel.textContent=total!==null?(total?('Página '+(page+1)+' de '+Math.ceil(total/size)):''):'Página '+(page+1);
   prev.disabled=page===0;next.disabled=total!==null?(page+1)*size>=total:profiles.length<size;
  }catch(error){if(page===0&&!preview.children.length)count.textContent='Indisponível';message('Não foi possível carregar os membros. ',()=>loadPage(target));pageLabel.textContent='Erro ao carregar';prev.disabled=page===0;next.disabled=true;}
  finally{busy=false;grid.removeAttribute('aria-busy');}
 }
 toggle.onclick=()=>{const open=panel.hidden;panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.firstChild.textContent=open?'Fechar membros ':'Ver membros ';};
 prev.onclick=()=>loadPage(page-1);next.onclick=()=>loadPage(page+1);
 const enter=()=>{if(document.documentElement.dataset.sbView!=='communityMembers')return;if(panel.hidden)toggle.click();if(total===null&&!busy)loadPage(0);};enter();window.addEventListener('hashchange',enter);
}

(async()=>{try{const {data:{session},error}=await vipDb.auth.getSession();if(error)throw error;if(session)vipShowUser(session.user);else vipShowGuest();}catch(e){vipShowGuest();sbSetVipGate('guest','Não foi possível verificar a sessão. Tenta iniciar sessão.');}})();
loadPublicCommunity();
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
let sbNewsSavedMode=false,sbNewsItems=[],sbNewsRequest=0,sbNewsActivated=false,sbNewsLastStatus="";
function sbNewsText(value){return String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();}
function sbNewsUrl(value){try{const u=new URL(value);return u.protocol==="https:"?u.href:"";}catch{return "";}}
function sbNewsPublisher(item){try{const host=new URL(item.link).hostname.toLowerCase().replace(/^www\./,"");if(host==="abola.pt"||host.endsWith(".abola.pt"))return "A Bola";if(host==="record.pt"||host.endsWith(".record.pt"))return "Record";if(host==="maisfutebol.iol.pt")return "Maisfutebol";if(host==="rtp.pt"||host.endsWith(".rtp.pt"))return "RTP";}catch{}return item.source||"Fonte externa";}
function sbNewsEditorial(item){try{return !/(?:^|\/)(?:whatsapp|newsletter|publicidade|subscrever|google-search|promocoes)(?:\/|$)/i.test(new URL(item.link).pathname)&&!/(?:\bno whatsapp\b.*\b(?:essencial|notícias|aqui)\b|está cansado que o google lhe mostre notícias|subscrev[ae].*newsletter)/i.test(item.title);}catch{return false;}}
function sbNewsTitle(item){const title=String(item.title||"Notícia desportiva"),suffix=" - "+String(item.source||"");return item.source&&title.toLowerCase().endsWith(suffix.toLowerCase())?title.slice(0,-suffix.length):title;}
function sbNewsValidate(items){return Array.isArray(items)?[...new Map(items.filter(i=>i&&i.title&&sbNewsUrl(i.link)&&sbNewsEditorial(i)).map(i=>[i.link,i])).values()]:[];}
function sbNewsSavedList(){try{return sbNewsValidate(JSON.parse(localStorage.getItem(sbNewsSavedKey)||"[]")).slice(0,60);}catch{return [];}}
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
  card.classList.add("sbn-has-image");const media=sbNewsEl("div","sbn-media"),img=sbNewsEl("img","");img.alt="";img.loading=lead||compact?"eager":"lazy";img.decoding="async";img.referrerPolicy="no-referrer";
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
 activeSportsNewsCategory=sportsNewsQueries[category]?category:"all";sbNewsSavedMode=false;
 document.querySelectorAll("#newsFilters .news-filter").forEach(button=>{const active=button.dataset.newsCategory===activeSportsNewsCategory;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});
 sbNewsSyncSaved();window.SBHub?.paintMarket(activeSportsNewsCategory);loadSportsNews(true);}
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
async function fetchSportsNewsCache(category){
 const response=await fetch("/api/news?category="+encodeURIComponent(category),{cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(18000)});
 const payload=await response.json();if(!response.ok||!Array.isArray(payload.items))throw Error("Fonte indisponível");
 let items=sbNewsValidate(payload.items).slice(0,12);if(!items.length)throw Error("Sem notícias");
 // The feed may be refreshed before image enrichment completes. Keep the known photograph of the exact same article.
 try{const before=JSON.parse(localStorage.getItem("superBetsSportsNews:v4:"+category)||"null"),images=new Map(sbNewsValidate(before?.items).filter(i=>sbNewsUrl(i.image)).map(i=>[i.link,i.image]));items=items.map(i=>!sbNewsUrl(i.image)&&images.has(i.link)?{...i,image:images.get(i.link)}:i);}catch{}
 const data={items,updatedAt:payload.updatedAt||null};try{localStorage.setItem("superBetsSportsNews:v4:"+category,JSON.stringify(data));}catch{}return data;
}
async function loadSportsNews(manual=false){
 sbNewsActivated=true;const grid=document.getElementById("sportsNewsGrid"),button=document.getElementById("refreshNewsButton");if(!grid)return;
 const category=activeSportsNewsCategory,version=++sbNewsRequest;
 if(button){button.disabled=true;button.textContent="↻ A atualizar";}
 let cached=null;
 try{cached=JSON.parse(localStorage.getItem("superBetsSportsNews:v4:"+category)||"null");if(!cached?.items?.length){const old=JSON.parse(localStorage.getItem("superBetsSportsNews:v3:"+category)||"null");if(Array.isArray(old)&&old.length)cached={items:old,updatedAt:null};}}catch{}
 sbNewsItems=sbNewsValidate(cached?.items);if(!sbNewsSavedMode){if(sbNewsItems.length){filterSportsNewsSearch();sbNewsSetStatus("A procurar novidades…");}else{grid.replaceChildren(sbNewsEl("div","sbn-empty","A carregar notícias…"));sbNewsSetStatus("A consultar fontes…");grid.setAttribute("aria-busy","true");}}
 try{const data=await fetchSportsNewsCache(category);if(version!==sbNewsRequest)return;sbNewsItems=data.items;if(!sbNewsSavedMode)filterSportsNewsSearch();const published=Date.parse(data.updatedAt||"");sbNewsSetStatus(Number.isFinite(published)?"Atualizado "+new Date(published).toLocaleString("pt-PT",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Lisbon"}):"Fontes consultadas");}
 catch(error){if(version!==sbNewsRequest)return;if(!sbNewsSavedMode&&!sbNewsItems.length)grid.replaceChildren(sbNewsEl("div","sbn-empty","Notícias temporariamente indisponíveis. Toca em Atualizar para tentar novamente."));sbNewsSetStatus(sbNewsItems.length?"A mostrar notícias guardadas":"Fonte temporariamente indisponível");}
 finally{if(version===sbNewsRequest){grid.setAttribute("aria-busy","false");if(button){button.disabled=false;button.textContent="↻ Atualizar";}}}
}
// Prioritize the matchday and predictions; fetch news when the reader approaches.
(function startNewsWhenNeeded(){
 const section=document.getElementById('news');if(!section)return;
 document.querySelectorAll('#newsFilters .news-filter').forEach(button=>{const active=button.dataset.newsCategory===activeSportsNewsCategory;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});window.SBHub?.paintMarket(activeSportsNewsCategory);
 let observer=null;
 const near=()=>{if(document.documentElement.dataset.sbView!=='news')return false;const r=section.getBoundingClientRect();return r.top<window.innerHeight+600&&r.bottom>-200;};
 function activate(){
  if(sbNewsActivated){observer?.disconnect();return;}
  if(document.hidden||document.documentElement.dataset.sbView!=='news')return;
  observer?.disconnect();loadSportsNews();
 }
 if('IntersectionObserver' in window){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))activate();},{rootMargin:'600px 0px'});observer.observe(section);}
 else setTimeout(activate,900);
 if(location.hash==='#news')activate();
 window.addEventListener('hashchange',()=>{if(location.hash==='#news')activate();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&near())activate();});
 setInterval(()=>{if(!document.hidden&&sbNewsActivated&&near())loadSportsNews();},5*60*1000);
})();

const grid=document.getElementById('predictionGrid');
const resultsBody=document.getElementById('resultsBody');
function safeStatus(value){const s=String(value||'PENDING').toUpperCase();return ['WON','LOST','PENDING'].includes(s)?s:'PENDING'}
function statusLabel(s){return s==='WON'?'GANHA':s==='LOST'?'PERDIDA':'PENDENTE'}
let allPredictions=[];
let activeFilter="ALL";
const sbPredLisbonDayFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'});
const sbPredLisbonLabelFormatter=new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Lisbon',weekday:'long',day:'numeric',month:'long'});
function sbPredLisbonDay(value=new Date()){
 const date=value instanceof Date?value:new Date(value);
 if(!Number.isFinite(date.getTime()))return '';
 const parts=Object.fromEntries(sbPredLisbonDayFormatter.formatToParts(date).map(p=>[p.type,p.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
function sbPredDayRows(rows,mode,today){
 return rows.filter(p=>{const day=p.created_at?sbPredLisbonDay(p.created_at):'';return mode==='today'?day===today:!day||day<today;});
}
let sbPredDayMode='today',sbPredCurrentDay=sbPredLisbonDay(),sbPredHasLoaded=false,sbPredLoading=false,sbPredLastFetch=0,sbPredSignature='';
function sbPredResetFilters(){
 activeFilter='ALL';
 document.getElementById('predictionSearch').value='';
 document.getElementById('predictionCompetition').value='ALL';
 document.getElementById('predictionSort').value='recent';
 document.querySelectorAll('#predictionFilters .filter-btn').forEach(button=>{const selected=button.dataset.filter==='ALL';button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));});
}
function sbPredDayChange(mode){
 sbPredDayMode=mode;sbPredResetFilters();renderPredictionCards();
}
function sbPredUpdateDay(){
 const now=sbPredLisbonDay();
 if(now===sbPredCurrentDay)return false;
 sbPredCurrentDay=now;
 if(sbPredDayMode==='today')sbPredResetFilters();
 renderPredictionCards();return true;
}

async function loadPredictionComments(predictionId,list,hint){
 list.replaceChildren();hint.textContent="A carregar comentários...";
 try{
  const {data,error}=await vipDb.from("prediction_comments").select("id,user_id,author_username,author_display_name,body,created_at").eq("prediction_id",predictionId).order("created_at",{ascending:true}).limit(100);
  if(error)throw error;
  const isAdmin=await checkCurrentUserIsAdmin();
  hint.textContent=data.length?data.length+" comentário(s)":"Ainda não existem comentários. Sê o primeiro!";
  data.forEach(item=>{
   const article=document.createElement("article");article.className="comment-item";
   const author=document.createElement("strong");author.textContent=item.author_display_name||item.author_username||"Membro";
   const username=document.createElement("span");username.style.cssText="color:#b6a8c4;font-size:11px;margin-left:6px";username.textContent=item.author_username?"@"+item.author_username:"";
   const body=document.createElement("p");body.textContent=item.body;
   const date=document.createElement("small");date.textContent=new Date(item.created_at).toLocaleString("pt-PT");
   article.append(author,username,body,date);if(currentVipUser&&item.user_id!==currentVipUser.id){const report=document.createElement('button');report.type='button';report.textContent='DENUNCIAR';report.className='comments-toggle';report.style.cssText='margin-top:8px;margin-right:7px;border-color:#9b7a39;color:#f2d48a';report.addEventListener('click',()=>reportPredictionComment(item.id,report));article.append(report);}if(isAdmin){const remove=document.createElement('button');remove.type='button';remove.textContent='APAGAR';remove.className='comments-toggle';remove.style.cssText='margin-top:8px;border-color:#8b3434;color:#ffaaaa';remove.addEventListener('click',()=>deletePredictionComment(item.id,remove));article.append(remove);}list.append(article);
  });
 }catch(error){hint.textContent="Não foi possível carregar comentários: "+error.message;}
}
const predictionBadgeCache=new Map();
const predictionBadgeQueue=[];
let predictionBadgeBusy=false;
function predictionNameKey(value){return String(value||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
function predictionFlagEmoji(country){
const codes={"portugal":"pt","england":"gb-eng","scotland":"gb-sct","wales":"gb-wls","northern ireland":"gb-nir","spain":"es","france":"fr","germany":"de","italy":"it","netherlands":"nl","holland":"nl","belgium":"be","turkey":"tr","türkiye":"tr","brazil":"br","argentina":"ar","usa":"us","united states":"us","mexico":"mx","saudi arabia":"sa","japan":"jp","south korea":"kr","korea republic":"kr","china":"cn","australia":"au","morocco":"ma","egypt":"eg","switzerland":"ch","austria":"at","greece":"gr","ukraine":"ua","poland":"pl","denmark":"dk","sweden":"se","norway":"no","ireland":"ie","czech republic":"cz","czechia":"cz","croatia":"hr","serbia":"rs","romania":"ro","russia":"ru","south africa":"za","scotland":"gb-sct","international":"un"};
const code=codes[String(country||"").toLowerCase()];
if(!code)return "";
if(code.startsWith("gb-"))return code==="gb-eng"?"🏴":code==="gb-sct"?"🏴":"🏴";
return String.fromCodePoint(...[...code.toUpperCase()].map(c=>127397+c.charCodeAt(0)));
}
function predictionCachedBadge(key){
try{const raw=localStorage.getItem("sb_badge_"+key);if(!raw)return null;const item=JSON.parse(raw);if(item.exp>Date.now())return item.data;}catch(e){}
return null;
}
function predictionStoreBadge(key,data){
try{localStorage.setItem("sb_badge_"+key,JSON.stringify({exp:Date.now()+7*86400000,data}));}catch(e){}
}
function predictionBadgeForCard(p,card){
const key=predictionNameKey(p.match)+"|"+predictionNameKey(p.league);
const cached=predictionBadgeCache.get(key)||predictionCachedBadge(key);
if(cached){predictionApplyBadges(card,cached);return;}
const match=String(p.match||"").trim();
if(!match)return;
predictionBadgeQueue.push({key,match,card});
predictionProcessBadgeQueue();
}
function predictionSplitTeams(match){
const clean=String(match||"").replace(/\s+/g," ").trim();
const parts=clean.split(/\s+(?:vs?\.?|v\.?|x|[-–—])\s+/i).map(x=>x.trim()).filter(Boolean);
return parts.length===2?parts:null;
}
function predictionLeagueId(league){
const value=predictionNameKey(league);
if(/primeira liga|liga portugal|liga betclic|portuguese primeira liga/.test(value))return "4344";
if(/la liga|laliga/.test(value))return "4335";
if(/premier league|english premier/.test(value))return "4328";
if(/bundesliga|german bundesliga/.test(value))return "4331";
if(/serie a|italian serie/.test(value))return "4332";
if(/ligue 1|french ligue/.test(value))return "4334";
if(/eredivisie|dutch eredivisie/.test(value))return "4337";
if(/belgian pro league|jupiler|pro league/.test(value))return "4338";
if(/super lig|turkish super/.test(value))return "4339";
if(/scottish premiership|scottish premier/.test(value))return "4330";
if(/mls|major league soccer/.test(value))return "4346";
return "";
}
function predictionCountryFromLeague(league){
const value=predictionNameKey(league);
if(/primeira liga|liga portugal|liga betclic/.test(value))return "Portugal";
if(/premier league|championship|fa cup|league cup/.test(value))return "England";
if(/la liga|copa del rey/.test(value))return "Spain";
if(/ligue 1|coupe de france/.test(value))return "France";
if(/bundesliga|dfb pokal/.test(value))return "Germany";
if(/serie a|coppa italia/.test(value))return "Italy";
if(/eredivisie|knvb/.test(value))return "Netherlands";
if(/pro league|croky cup/.test(value))return "Belgium";
if(/super lig/.test(value))return "Turkey";
if(/brasileirao|copa do brasil/.test(value))return "Brazil";
if(/mls|us open cup/.test(value))return "USA";
return "";
}
async function predictionFetchJson(url){
const response=await fetch(url,{headers:{Accept:"application/json"}});
if(!response.ok)throw new Error("Sports badge service returned "+response.status);
return response.json();
}
function predictionProcessBadgeQueue(){
if(predictionBadgeBusy||!predictionBadgeQueue.length)return;
predictionBadgeBusy=true;
const job=predictionBadgeQueue.shift();
if(!job.card.isConnected){predictionBadgeBusy=false;queueMicrotask(predictionProcessBadgeQueue);return;}
(async()=>{
try{
const leagueText=job.card.querySelector(".league")?.textContent||"";
const leagueName=leagueText.split(" · ")[0].trim();
const teams=predictionSplitTeams(job.match);
let data=null;
if(teams){
const eventQuery=teams.map(name=>name.replace(/[^a-z0-9]+/gi,"_").replace(/^_|_$/g,"")).join("_vs_");
try{
const payload=await predictionFetchJson("https://www.thesportsdb.com/api/v1/json/123/searchevents.php?e="+encodeURIComponent(eventQuery));
const events=Array.isArray(payload.events)?payload.events:[];
const wantedHome=predictionNameKey(teams[0]),wantedAway=predictionNameKey(teams[1]);
const best=events.map(event=>{
const home=predictionNameKey(event.strHomeTeam),away=predictionNameKey(event.strAwayTeam);
const direct=(home===wantedHome||home.includes(wantedHome)||wantedHome.includes(home))&&(away===wantedAway||away.includes(wantedAway)||wantedAway.includes(away));
const reverse=(home===wantedAway||home.includes(wantedAway)||wantedAway.includes(home))&&(away===wantedHome||away.includes(wantedHome)||wantedHome.includes(away));
return {event,score:direct||reverse?10:0};
}).sort((a,b)=>b.score-a.score)[0];
if(best?.score){
const e=best.event;
data={home:e.strHomeTeam||teams[0],away:e.strAwayTeam||teams[1],homeBadge:e.strHomeTeamBadge||"",awayBadge:e.strAwayTeamBadge||"",leagueBadge:e.strLeagueBadge||"",country:e.strCountry||""};
}
}catch(e){}
if(!data){
const [homeResult,awayResult]=await Promise.all(teams.map(async name=>{
try{const payload=await predictionFetchJson("https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t="+encodeURIComponent(name));return Array.isArray(payload.teams)?payload.teams[0]:null;}catch(e){return null;}
}));
const country=homeResult?.strCountry||awayResult?.strCountry||predictionCountryFromLeague(leagueName);
let leagueBadge="";
if(country){
try{
const leaguePayload=await predictionFetchJson("https://www.thesportsdb.com/api/v1/json/123/search_all_leagues.php?s=Soccer&c="+encodeURIComponent(country));
const leagueRows=Array.isArray(leaguePayload.countries)?leaguePayload.countries:Array.isArray(leaguePayload.leagues)?leaguePayload.leagues:[];
const wantedLeague=predictionNameKey(leagueName);
const matched=leagueRows.find(item=>{const name=predictionNameKey(item.strLeague||item.strLeagueAlternate);return name===wantedLeague||name.includes(wantedLeague)||wantedLeague.includes(name);});
leagueBadge=matched?.strBadge||"";
}catch(e){}
}
data={home:homeResult?.strTeam||teams[0],away:awayResult?.strTeam||teams[1],homeBadge:homeResult?.strBadge||"",awayBadge:awayResult?.strBadge||"",leagueBadge,country};
}
}else{
const country=predictionCountryFromLeague(leagueName);
if(country){
try{
const payload=await predictionFetchJson("https://www.thesportsdb.com/api/v1/json/123/search_all_leagues.php?s=Soccer&c="+encodeURIComponent(country));
const leagues=Array.isArray(payload.countries)?payload.countries:Array.isArray(payload.leagues)?payload.leagues:[];
const wanted=predictionNameKey(leagueName);
const found=leagues.find(item=>{const name=predictionNameKey(item.strLeague||item.strLeagueAlternate);return name===wanted||name.includes(wanted)||wanted.includes(name);});
data={home:"",away:"",homeBadge:"",awayBadge:"",leagueBadge:found?.strBadge||"",country};
}catch(e){}
}
}
if(data&&!data.leagueBadge){
const leagueId=predictionLeagueId(leagueName);
if(leagueId){
try{
const leaguePayload=await predictionFetchJson("https://www.thesportsdb.com/api/v1/json/123/lookupleague.php?id="+leagueId);
const leagueRecord=(Array.isArray(leaguePayload.leagues)?leaguePayload.leagues[0]:null)||(Array.isArray(leaguePayload.league)?leaguePayload.league[0]:null);
data.leagueBadge=leagueRecord?.strBadge||leagueRecord?.strLogo||"";
if(!data.country)data.country=leagueRecord?.strCountry||predictionCountryFromLeague(leagueName);
}catch(e){}
}
}
if(data&&(data.homeBadge||data.awayBadge||data.leagueBadge||data.country)){
predictionBadgeCache.set(job.key,data);predictionStoreBadge(job.key,data);predictionApplyBadges(job.card,data);
}
}catch(error){/* retain the original card if artwork cannot be matched */}
finally{predictionBadgeBusy=false;setTimeout(predictionProcessBadgeQueue,1200);}
})();
}
function predictionApplyBadges(card,data){
if(!card||!card.isConnected)return;
const match=card.querySelector(".match");
const league=card.querySelector(".league");
let row=null;
if(match&&data.home&&data.away){
row=document.createElement("div");row.className="prediction-teams";
const makeTeam=(name,badge)=>{
const team=document.createElement("span");team.className="prediction-team";
if(badge){
const img=document.createElement("img");img.src=badge;img.alt="";img.loading="lazy";img.decoding="async";
img.onerror=()=>img.remove();team.append(img);
}
const label=document.createElement("b");label.textContent=name;team.append(label);return team;
};
const home=makeTeam(data.home,data.homeBadge);
const away=makeTeam(data.away,data.awayBadge);
const vs=document.createElement("span");vs.className="prediction-vs";vs.textContent="VS";
row.append(home,vs,away);
match.replaceWith(row);
}
if(league&&(data.leagueBadge||data.country)){
const meta=document.createElement("div");meta.className="prediction-league-meta";
if(data.leagueBadge){const img=document.createElement("img");img.src=data.leagueBadge;img.alt="";img.loading="lazy";img.decoding="async";img.onerror=()=>img.remove();meta.append(img);}
const name=document.createElement("span");name.className="prediction-league-name";name.textContent=league.textContent||"Competição";meta.append(name);
if(data.country){const country=document.createElement("span");country.className="prediction-country";const flag=document.createElement("span");flag.className="prediction-country-flag";flag.textContent=predictionFlagEmoji(data.country);country.append(flag,document.createTextNode(data.country));meta.append(country);}
league.replaceWith(meta);
if(row)card.insertBefore(meta,row);
}
}
const sbPredictionDialog=document.getElementById("sbPredictionDetail");
let sbPredictionTrigger=null;
const sbPd=id=>document.getElementById(id);
function openPredictionDetail(p,card,trigger){
 if(!sbPredictionDialog)return;
 sbPredictionTrigger=trigger;
 sbPd("sbPredictionDetailTitle").textContent="Detalhes do prognóstico";
 sbPd("sbPredictionDetailLeague").textContent=p.league||"Competição não indicada";
 const status=safeStatus(p.status),statusNode=sbPd("sbPredictionDetailStatus");statusNode.dataset.status=status;statusNode.textContent=status==="PENDING"?"● Pendente":status==="WON"?"✓ Ganha":"× Perdida";
 const stamp=sbPd("sbPredictionDetailDate"),date=new Date(p.created_at||"");stamp.hidden=!Number.isFinite(date.getTime());if(!stamp.hidden){stamp.dateTime=date.toISOString();stamp.textContent="Publicado em "+date.toLocaleDateString("pt-PT",{day:"2-digit",month:"long",year:"numeric"});}
 const matchHost=sbPd("sbPredictionDetailMatch"),teamRow=card.querySelector(".prediction-teams");matchHost.replaceChildren();
 if(teamRow){const teamNodes=[...teamRow.querySelectorAll(".prediction-team")];if(teamNodes.length===2){teamNodes.forEach((source,index)=>{if(index){const versus=document.createElement("span");versus.className="sb-pd-vs";versus.textContent="VS";matchHost.append(versus);}const team=document.createElement("div");team.className="sb-pd-team";const sourceImg=source.querySelector("img");if(sourceImg){const img=sourceImg.cloneNode(false);img.removeAttribute("id");img.alt="";img.onerror=()=>img.remove();team.append(img);}const name=document.createElement("strong");name.textContent=source.querySelector("b")?.textContent||source.textContent;team.append(name);matchHost.append(team);});}else matchHost.textContent=p.match||"Jogo";}
 else matchHost.textContent=p.match||"Jogo";
 sbPd("sbPredictionDetailMarket").textContent=p.market||"—";sbPd("sbPredictionDetailSelection").textContent=p.selection||"—";sbPd("sbPredictionDetailOdds").textContent=p.odds??"—";
 const host=sbPd("sbPredictionDiscussion");host.replaceChildren();
 const list=document.createElement("div");list.className="comment-list sb-pd-comments";
 const hint=document.createElement("p");hint.className="comment-hint sb-pd-hint";hint.setAttribute("role","status");
 const form=document.createElement("form");form.className="comment-form sb-pd-form";
 const user=currentVipUser;
 if(user){
   const label=document.createElement("label");label.textContent="Escreve o teu comentário";label.htmlFor="sbPdComment";
   const area=document.createElement("textarea");area.id="sbPdComment";area.maxLength=1000;area.rows=3;area.placeholder="Partilha a tua opinião sobre a previsão…";area.required=true;
   const controls=document.createElement("div");controls.className="sb-pd-composer-controls";
   const count=document.createElement("span");count.textContent="0/1000";area.addEventListener("input",()=>{count.textContent=area.value.length+"/1000";});
   const submit=document.createElement("button");submit.type="submit";submit.className="btn";submit.textContent="Publicar comentário";controls.append(count,submit);
   const formHint=document.createElement("p");formHint.setAttribute("role","status");formHint.className="comment-hint sb-pd-form-hint";form.append(label,area,controls,formHint);
   form.addEventListener("submit",async event=>{event.preventDefault();if(currentVipUser?.id!==user.id){formHint.textContent="A sessão mudou. Fecha e volta a abrir os detalhes.";return;}const body=area.value.trim();if(!body){formHint.textContent="Escreve primeiro um comentário.";return;}submit.disabled=true;area.disabled=true;formHint.textContent="A publicar…";try{const {error}=await vipDb.from("prediction_comments").insert({prediction_id:p.id,user_id:user.id,body});if(error)throw error;area.value="";count.textContent="0/1000";formHint.textContent="Comentário publicado!";await loadPredictionComments(p.id,list,hint);}catch(error){formHint.textContent="Não foi possível publicar: "+error.message;}finally{submit.disabled=false;area.disabled=false;}});
 }else{const guest=document.createElement("div");guest.className="sb-pd-guest";const copy=document.createElement("p");copy.textContent="Inicia sessão para participares na conversa.";const link=document.createElement("a");link.href="/profile";link.textContent="Iniciar sessão →";guest.append(copy,link);form.append(guest);}
 host.append(hint,list,form);
 if(!sbPredictionDialog.open)sbPredictionDialog.showModal();
 sbPredictionDialog.querySelector(".sb-pd-scroll").scrollTop=0;sbPd("sbPredictionClose").focus();
 loadPredictionComments(p.id,list,hint);
}
sbPd("sbPredictionClose").addEventListener("click",()=>sbPredictionDialog.close());
sbPredictionDialog.addEventListener("click",event=>{if(event.target===sbPredictionDialog)sbPredictionDialog.close();});
sbPredictionDialog.addEventListener("close",()=>{if(sbPredictionTrigger?.isConnected)sbPredictionTrigger.focus();sbPredictionTrigger=null;});
let predictionVisibleCount=0;const PREDICTION_PAGE_SIZE=18;
function renderPredictionCards(append=false){
const dailyRows=sbPredDayRows(allPredictions,sbPredDayMode,sbPredCurrentDay);
document.querySelectorAll('[data-pred-day]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.predDay===sbPredDayMode)));
document.getElementById('sbPredDayLabel').textContent=sbPredDayMode==='today'?sbPredLisbonLabelFormatter.format(new Date()):'Publicações anteriores';
document.getElementById('sbPredListTitle').textContent=sbPredDayMode==='today'?'Prognósticos de hoje':'Histórico de prognósticos';
const search=document.getElementById("predictionSearch");
const competition=document.getElementById("predictionCompetition");
const count=document.getElementById("predictionCount");
const term=predictionNameKey(search?.value||"");
const sort=document.getElementById("predictionSort"),more=document.getElementById("predictionMore");
const totals={ALL:dailyRows.length,PENDING:0,WON:0,LOST:0};dailyRows.forEach(p=>totals[safeStatus(p.status)]++);
document.querySelectorAll("[data-pred-count]").forEach(node=>node.textContent=String(totals[node.dataset.predCount]??0));
if(competition){
const current=competition.value||"ALL";
const leagues=[...new Set(dailyRows.map(p=>(p.league||"Sem competição").trim()))].sort((a,b)=>a.localeCompare(b));
if([...competition.options].slice(1).map(o=>o.value).join("\u0001")!==leagues.join("\u0001")){
competition.replaceChildren();
const all=document.createElement("option");all.value="ALL";all.textContent="Todas as competições";competition.append(all);
leagues.forEach(name=>{const option=document.createElement("option");option.value=name;option.textContent=name;competition.append(option);});
}
competition.value=leagues.includes(current)?current:"ALL";
}
const selectedLeague=competition?.value||"ALL";
const filtered=dailyRows.filter(p=>{
const statusMatches=activeFilter==="ALL"||safeStatus(p.status)===activeFilter;
const league=(p.league||"Sem competição").trim();
const leagueMatches=selectedLeague==="ALL"||league===selectedLeague;
const text=predictionNameKey([p.match,p.league,p.market,p.selection].filter(Boolean).join(" "));
return statusMatches&&leagueMatches&&text.includes(term);
});
if(sort?.value==="oldest")filtered.reverse();
const start=append===true?predictionVisibleCount:0;if(start===0)grid.replaceChildren();
predictionVisibleCount=Math.min(filtered.length,start+PREDICTION_PAGE_SIZE);
if(more)more.hidden=predictionVisibleCount>=filtered.length;
const clear=document.getElementById("predictionClear");if(clear)clear.disabled=activeFilter==="ALL"&&!term&&selectedLeague==="ALL"&&sort?.value!=="oldest";
if(count)count.textContent=filtered.length?(predictionVisibleCount===filtered.length?filtered.length+" prognóstico"+(filtered.length===1?"":"s"):predictionVisibleCount+" de "+filtered.length+" prognósticos"):"0 prognósticos";
if(!filtered.length){const empty=document.createElement("div");empty.className="empty";empty.textContent=!sbPredHasLoaded?"A carregar prognósticos...":dailyRows.length?"Não encontrámos prognósticos com estes critérios. Experimenta alterar os filtros.":sbPredDayMode==='today'?"Ainda não há prognósticos publicados hoje. As novas previsões aparecerão aqui automaticamente.":"Ainda não existem publicações anteriores.";grid.append(empty);return;}
filtered.slice(start,predictionVisibleCount).forEach(p=>{
const s=safeStatus(p.status),card=document.createElement("article");card.className="card sb-pred-card";card.dataset.status=s;
const tag=document.createElement("span");tag.className="tag status-tag status-"+s.toLowerCase();tag.textContent=s==="PENDING"?"● Pendente":s==="WON"?"✓ Ganha":"× Perdida";const meta=document.createElement("div");meta.className="sb-pred-card-top";meta.append(tag);const date=new Date(p.created_at||"");if(Number.isFinite(date.getTime())){const stamp=document.createElement("time");stamp.dateTime=date.toISOString();stamp.textContent=date.toLocaleDateString("pt-PT",{timeZone:"Europe/Lisbon",day:"2-digit",month:"short",year:"numeric"});stamp.title="Data de publicação";meta.append(stamp);}
const match=document.createElement("h3");match.className="match";match.textContent=p.match||"Jogo";const teams=predictionSplitTeams(p.match);if(teams){match.classList.add("prediction-teams");match.replaceChildren();for(const [i,name] of teams.entries()){if(i){const versus=document.createElement("span");versus.className="prediction-vs";versus.textContent="VS";match.append(versus);}const team=document.createElement("span");team.className="prediction-team";const teamName=document.createElement("b");teamName.textContent=name;team.append(teamName);match.append(team);}}
const league=document.createElement("div");league.className="league";league.textContent=p.league||"Competição";
const market=document.createElement("span");market.className="prediction-market";market.textContent=p.market||"Mercado não indicado";
const pick=document.createElement("div");pick.className="pick";const selection=document.createElement("strong");selection.textContent=p.selection||"—";const pickCopy=document.createElement("div");pickCopy.className="sb-pred-pick-copy";pickCopy.append(market,selection);const odds=document.createElement("span");odds.className="odds";const oddLabel=document.createElement("small");oddLabel.textContent="ODD";const oddValue=document.createElement("b");oddValue.textContent=p.odds??"—";odds.append(oddLabel,oddValue);pick.append(pickCopy,odds);card.append(meta,league,match,pick);
const actions=document.createElement("div");actions.className="prediction-comments";const detail=document.createElement("button");detail.type="button";detail.className="comments-toggle sb-pred-detail-action";detail.setAttribute("aria-haspopup","dialog");detail.setAttribute("aria-controls","sbPredictionDetail");const label=document.createElement("span");label.textContent="Detalhes e comentários";const arrow=document.createElement("b");arrow.textContent="→";arrow.setAttribute("aria-hidden","true");detail.append(label,arrow);actions.append(detail);card.append(actions);grid.append(card);predictionBadgeForCard(p,card);detail.addEventListener("click",()=>openPredictionDetail(p,card,detail));
});
}
document.querySelectorAll('[data-pred-day]').forEach(button=>button.addEventListener('click',()=>sbPredDayChange(button.dataset.predDay)));
document.getElementById("predictionSort")?.addEventListener("change",()=>renderPredictionCards());
document.getElementById("predictionMore")?.addEventListener("click",()=>renderPredictionCards(true));
document.getElementById("predictionClear")?.addEventListener("click",()=>{document.getElementById("predictionSearch").value="";document.getElementById("predictionCompetition").value="ALL";document.getElementById("predictionSort").value="recent";document.querySelector("#predictionFilters [data-filter=ALL]").click();});
document.getElementById("predictionSearch")?.addEventListener("input",renderPredictionCards);
document.getElementById("predictionCompetition")?.addEventListener("change",renderPredictionCards);
document.querySelectorAll("#predictionFilters .filter-btn").forEach(button=>button.addEventListener("click",()=>{
activeFilter=button.dataset.filter;
document.querySelectorAll("#predictionFilters .filter-btn").forEach(b=>{const selected=b===button;b.classList.toggle("active",selected);b.setAttribute("aria-pressed",String(selected));});
renderPredictionCards();
}));
let publicStatsPeriod='all';
function renderPublicStatsChart(rows){
 const host=document.getElementById('publicStatsChart');if(!host)return;
 const now=Date.now(),days=publicStatsPeriod==='all'?90:Number(publicStatsPeriod),count=7,span=days*86400000/count;
 const buckets=Array.from({length:count},(_,i)=>({start:now-days*86400000+i*span,profit:0,wins:0,losses:0}));
 rows.forEach(p=>{const status=safeStatus(p.status);if(!['WON','LOST'].includes(status))return;const stamp=new Date(p.created_at).getTime();if(!Number.isFinite(stamp))return;const index=Math.min(count-1,Math.floor((stamp-(now-days*86400000))/span));if(index<0)return;const stake=Math.max(0,Number(p.stake_eur)||0),odds=Math.max(0,Number(p.odds)||0);buckets[index].profit+=status==='WON'?stake*(odds-1):-stake;if(status==='WON')buckets[index].wins++;else buckets[index].losses++;});
 const max=Math.max(1,...buckets.map(b=>Math.abs(b.profit)));host.replaceChildren();
 buckets.forEach(b=>{const item=document.createElement('div');item.className='stats-chart-column';const value=document.createElement('strong');value.className='stats-chart-value';value.textContent=(b.profit>0?'+':'')+b.profit.toFixed(0)+'€';const track=document.createElement('div');track.className='stats-chart-track';const bar=document.createElement('span');bar.className='stats-chart-bar '+(b.profit>=0?'positive':'negative');bar.style.height=Math.max(4,Math.abs(b.profit)/max*100)+'%';track.append(bar);const label=document.createElement('small');label.textContent=new Date(b.start).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'});const meta=document.createElement('em');meta.textContent=b.wins+'G · '+b.losses+'P';item.append(value,track,label,meta);host.append(item);});
}
function renderPublicStats(rows){
 const now=Date.now();
 const filtered=publicStatsPeriod==='all'?rows:rows.filter(p=>{
  const date=new Date(p.created_at).getTime();
  return Number.isFinite(date)&&date>=now-Number(publicStatsPeriod)*24*60*60*1000;
 });
 const settled=filtered.filter(p=>['WON','LOST'].includes(safeStatus(p.status)));
 const won=settled.filter(p=>safeStatus(p.status)==='WON').length;
 const lost=settled.length-won;
 const totalStaked=settled.reduce((sum,p)=>sum+Math.max(0,Number(p.stake_eur)||0),0);
 const profit=settled.reduce((sum,p)=>sum+(safeStatus(p.status)==='WON'?Math.max(0,Number(p.stake_eur)||0)*(Math.max(0,Number(p.odds)||0)-1):-Math.max(0,Number(p.stake_eur)||0)),0);
 const odds=settled.map(p=>Number(p.odds)).filter(n=>Number.isFinite(n)&&n>0);
 document.getElementById('profitStat').textContent=profit.toFixed(2).replace('.',',')+' €';
 document.getElementById('roiStat').textContent=totalStaked?(profit/totalStaked*100).toFixed(2).replace('.',',')+'%':'—';
 document.getElementById('totalStat').textContent=String(filtered.length);
 document.getElementById('settledStat').textContent=String(settled.length);
 document.getElementById('rateStat').textContent=settled.length?Math.round(won/settled.length*100)+'%':'—';
 document.getElementById('averageOddsStat').textContent=odds.length?(odds.reduce((a,b)=>a+b,0)/odds.length).toFixed(2).replace('.',','):'—';
 document.getElementById('winsLossesStat').textContent=won+' / '+lost;
 renderPublicStatsChart(filtered);
 const periodLabel=publicStatsPeriod==='all'?'todo o histórico':'os últimos '+publicStatsPeriod+' dias';
 document.getElementById('publicStatsNote').textContent='A mostrar '+periodLabel+'. A taxa de acerto considera apenas previsões ganhas ou perdidas. Lucro e ROI são simulações calculadas pelo valor de aposta e odd registados; não representam ganhos garantidos.';
}
document.getElementById('publicStatsPeriod').addEventListener('change',event=>{
 publicStatsPeriod=event.target.value;
 renderPublicStats(allPredictions);
});
const sbResultsState={rows:[],filter:'ALL',page:0,size:6,loaded:false};
function sbResultNode(tag,cls,value){
 const node=document.createElement(tag);if(cls)node.className=cls;if(value!==undefined)node.textContent=String(value);return node;
}
function sbRenderPendingResults(rows){
 const pending=rows.filter(p=>safeStatus(p.status)==='PENDING'),host=document.getElementById('sbResultsPendingList');
 document.getElementById('sbResultsPendingCount').textContent=String(pending.length);host.replaceChildren();
 if(!pending.length){host.append(sbResultNode('p','sb-r-pending-empty','Não há prognósticos pendentes.'));return;}
 pending.slice(0,3).forEach(p=>{
  const row=sbResultNode('div','sb-r-pending-row'),copy=sbResultNode('div','sb-r-pending-copy'),data=sbResultNode('small','',p.league||'Competição');
  copy.append(data,sbResultNode('strong','',p.match||'Jogo'));row.append(copy,sbResultNode('span','sb-r-pending-status','Pendente'));host.append(row);
 });
 if(pending.length>3)host.append(sbResultNode('p','sb-r-pending-more','+'+(pending.length-3)+' prognósticos a aguardar validação'));
}
function sbRenderResults(){
 const state=sbResultsState;if(!state.loaded)return;
 const total=state.rows.length,won=state.rows.filter(p=>safeStatus(p.status)==='WON').length,lost=total-won;
 for(const [id,value] of [['sbResultsTotal',total],['sbResultsWon',won],['sbResultsLost',lost],['sbResultsRate',total?Math.round(won/total*100)+'%':'—']])document.getElementById(id).textContent=String(value);
 document.getElementById('sbResultsRateNote').textContent=total?won+' de '+total+' ganhas':'Sem resultados validados';
 document.getElementById('sbResultsRing').style.setProperty('--sb-accuracy',total?100*won/total+'%':'0%');
 document.getElementById('sbResultsRing').classList.toggle('has-results',total>0);
 document.getElementById('sbResultsToolbar').hidden=total===0;
 const rows=state.rows.filter(p=>state.filter==='ALL'||safeStatus(p.status)===state.filter),pages=Math.max(1,Math.ceil(rows.length/state.size));
 state.page=Math.max(0,Math.min(state.page,pages-1));
 const start=state.page*state.size,visible=rows.slice(start,start+state.size),footer=document.getElementById('sbResultsFooter');
 document.getElementById('sbResultsCount').textContent=rows.length?(start+1)+'–'+(start+visible.length)+' de '+rows.length:'0 resultados';
 resultsBody.replaceChildren();
 if(!visible.length){
  const empty=sbResultNode('div','sb-results-empty');empty.setAttribute('role','status');
  empty.append(sbResultNode('span','sb-results-empty-icon','—'),sbResultNode('strong','',total?'Sem resultados neste filtro':'Histórico por iniciar'),sbResultNode('p','',total?'Escolhe outro filtro para consultar os resultados.':'Os resultados surgem aqui após a validação de cada prognóstico.'));resultsBody.append(empty);
 }else visible.forEach(p=>{
  const status=safeStatus(p.status),row=sbResultNode('article','sb-result-row');row.setAttribute('role','listitem');
  const match=sbResultNode('div','sb-result-match'),title=sbResultNode('strong','',p.match||'Jogo'),meta=sbResultNode('small','',p.league||'Competição');const date=new Date(p.created_at||'');
  if(Number.isFinite(date.getTime())){const time=sbResultNode('time','',' · '+date.toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit',year:'numeric'}));time.dateTime=date.toISOString();time.title='Data de publicação';meta.append(time);}match.append(title,meta);
  const pick=sbResultNode('div','sb-result-pick');pick.append(sbResultNode('small','',p.market||'Mercado'),sbResultNode('strong','',p.selection||'—'));
  const odd=sbResultNode('div','sb-result-odd');odd.append(sbResultNode('small','','Odd'),sbResultNode('strong','',p.odds??'—'));
  const badge=sbResultNode('span','sb-result-badge '+(status==='WON'?'sb-result-good':'sb-result-bad'),status==='WON'?'✓ Ganha':'× Perdida');
  row.append(match,pick,odd,badge);resultsBody.append(row);
 });
 footer.hidden=pages<=1;document.getElementById('sbResultsPage').textContent='Página '+(state.page+1)+' de '+pages;document.getElementById('sbResultsPrev').disabled=state.page===0;document.getElementById('sbResultsNext').disabled=state.page>=pages-1;
}
document.querySelectorAll('#sbResultsFilters button').forEach(button=>button.addEventListener('click',()=>{
 sbResultsState.filter=button.dataset.resultFilter;sbResultsState.page=0;
 document.querySelectorAll('#sbResultsFilters button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));sbRenderResults();
}));
document.getElementById('sbResultsPrev').addEventListener('click',()=>{if(sbResultsState.page>0){sbResultsState.page--;sbRenderResults();}});
document.getElementById('sbResultsNext').addEventListener('click',()=>{sbResultsState.page++;sbRenderResults();});
async function loadPredictions(){
if(sbPredLoading)return;sbPredLoading=true;sbPredLastFetch=Date.now();
try{
const response=await fetch(`${SUPABASE_URL}/rest/v1/predictions?select=*&order=created_at.desc`,{cache:'no-store',headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`}});
if(!response.ok)throw new Error('HTTP '+response.status);
const rows=await response.json();if(!Array.isArray(rows))throw new Error('Resposta inválida');
const signature=JSON.stringify(rows),changed=!sbPredHasLoaded||signature!==sbPredSignature;
sbPredHasLoaded=true;sbPredSignature=signature;allPredictions=rows;
const dayChanged=sbPredUpdateDay();
if(!changed)return;
if(!dayChanged)renderPredictionCards();renderPublicStats(rows);
sbResultsState.rows=rows.filter(p=>['WON','LOST'].includes(safeStatus(p.status)));sbResultsState.loaded=true;sbRenderResults();sbRenderPendingResults(rows);
}catch(error){console.error(error);if(sbPredHasLoaded)return;document.getElementById("predictionCount").textContent="Dados indisponíveis";document.getElementById("predictionMore").hidden=true;grid.innerHTML='<div class="empty">Não foi possível carregar os prognósticos. Tenta atualizar a página.</div>';sbResultsState.loaded=false;document.getElementById('sbResultsCount').textContent='Indisponível';resultsBody.replaceChildren(sbResultNode('div','sb-results-empty','Não foi possível carregar os resultados. Tenta atualizar a página.'));document.getElementById('sbResultsFooter').hidden=true;document.getElementById('sbResultsPendingCount').textContent='—';document.getElementById('sbResultsPendingList').replaceChildren(sbResultNode('p','sb-r-pending-empty','Dados indisponíveis.'));}finally{sbPredLoading=false;}
}
function sbPredAutoRefresh(){const changed=sbPredUpdateDay();const viewed=['predictions','results','stats'].includes(document.documentElement.dataset.sbView);if(!document.hidden&&viewed&&(changed||Date.now()-sbPredLastFetch>=60000||(!sbPredHasLoaded&&sbPredLastFetch===0)))loadPredictions();sbVipDayAutoRefresh();}
sbPredAutoRefresh();
window.addEventListener('hashchange',sbPredAutoRefresh);
setInterval(sbPredAutoRefresh,10000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sbPredAutoRefresh();});
window.addEventListener('pageshow',sbPredAutoRefresh);
(async()=>{
const params=new URLSearchParams(window.location.hash.slice(1));
if(params.get('type')==='recovery'){
const {data:{session}}=await vipDb.auth.getSession();
if(session){
const password=prompt('Define a tua nova palavra-passe (mínimo 6 caracteres):');
if(password&&password.length>=6){
const {error}=await vipDb.auth.updateUser({password});
if(error)vipSay('Não foi possível alterar a palavra-passe: '+error.message);
else{vipSay('Palavra-passe alterada com sucesso! Já podes iniciar sessão.');await vipDb.auth.signOut();vipShowGuest();}
}else{vipSay('Recuperação não concluída. A palavra-passe deve ter pelo menos 6 caracteres.');}
}
history.replaceState(null,'',window.location.pathname+window.location.search);
}
})();
