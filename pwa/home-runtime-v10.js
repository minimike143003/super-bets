
const vipDb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
let currentVipUser=null;
let sbVipGateState="checking",sbVipGateRevision=0,sbVipRequestInFlight=false;
let sbVipDayMode='today',sbVipDayDate='',sbVipDayData=null,sbVipDaySignature='',sbVipDayLastFetch=0,sbVipDayRefreshInFlight=false;
const sbVipDefaultBrowse=()=>({mode:'ALL',status:'ALL',term:'',league:'ALL',market:'ALL',date:'ALL',sort:'recent',analysesOnly:false,limit:18,expanded:new Set()});let sbVipBrowse=sbVipDefaultBrowse();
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
function subscribeToNotifications(user){window.SBNotifications?.setAccount(vipDb,user,()=>{playNotificationSound();animateNotificationArrival();});}
function toggleNotifications(){window.SBNotifications?.toggle();}
function loadNotifications(){window.SBNotifications?.setAccount(vipDb,currentVipUser);}
function markAllNotificationsRead(){return window.SBNotifications?.markAll();}
function vipShowUser(user){currentVipUser=user;loadNotifications();document.getElementById('vipLoggedOut').style.display='none';document.getElementById('vipLoggedIn').style.display='block';document.getElementById('vipAccount').textContent='Sessão iniciada: '+user.email;updateNavProfile(null,user);refreshVipStatus(user);if(typeof allPredictions!=='undefined')renderPredictionCards();}
function vipShowGuest(){currentVipUser=null;loadNotifications();document.getElementById('vipLoggedOut').style.display='block';document.getElementById('vipLoggedIn').style.display='none';document.getElementById('vipStatus').textContent='';document.getElementById('navUserLabel').textContent='Entrar / Perfil';document.getElementById('userMenuTitle').textContent='A tua conta SUPER BETS';document.getElementById('userMenuSubtitle').textContent='Inicia sessão ou cria o teu perfil';document.getElementById('navUserAvatar').style.display='none';if(typeof allPredictions!=='undefined')renderPredictionCards();}
function vipSay(message){document.getElementById('vipMessage').textContent=message}
function toggleUserMenu(){const panel=document.getElementById('userMenuPanel'),trigger=document.getElementById('userMenuTrigger');const opening=panel.style.display==='none';panel.style.display=opening?'block':'none';trigger.setAttribute('aria-expanded',String(opening));if(opening&&sbInitialVipTimer&&currentVipUser)refreshVipStatus(currentVipUser)}
function openUserMenu(){const panel=document.getElementById('userMenuPanel');panel.style.display='block';document.getElementById('userMenuTrigger').setAttribute('aria-expanded','true');if(sbInitialVipTimer&&currentVipUser)refreshVipStatus(currentVipUser)}
document.addEventListener('click',event=>{const wrap=document.querySelector('.user-menu-wrap');if(wrap&&!wrap.contains(event.target)){document.getElementById('userMenuPanel').style.display='none';document.getElementById('userMenuTrigger').setAttribute('aria-expanded','false')}});
function sbHideVipContent(clear=false){
 const section=document.getElementById("vip-content");if(section)section.style.display="none";
 if(clear){
  window.SBVipInsights?.reset();window.SBVipLibrary?.reset();
  for(const id of ["sbVipSavedCount","sbVipBookmarkStatus"]){const el=document.getElementById(id);if(el)el.textContent=id==="sbVipSavedCount"?"—":"";}
  sbVipDayMode='today';sbVipDayDate='';sbVipDayData=null;sbVipDaySignature='';sbVipDayLastFetch=0;sbVipBrowse=sbVipDefaultBrowse();
  document.getElementById('sbVipDayLabel').textContent='';for(const id of ['sbVipSyncStatus','sbVipLastPublication','sbVipChartSummary']){const el=document.getElementById(id);if(el)el.textContent='';}document.querySelectorAll('[data-vip-day-count]').forEach(n=>n.textContent='—');
  document.getElementById('sbVipDayTitle').textContent='Previsões VIP de hoje';
  document.querySelectorAll('[data-vip-day]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.vipDay==='today')));
  for(const id of ["vipPredictionGrid","vipFilterControls","vipPerformanceChart","vipCompetitionStats","sbVipModeReport"])document.getElementById(id)?.replaceChildren();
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
 sbRenderAccessSteps(state);const help=document.getElementById('sbVipAccessHelp');if(help)help.hidden=state==='approved';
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

async function updateNavProfile(profile,user){const label=document.getElementById('navUserLabel'),avatar=document.getElementById('navUserAvatar');if(user&&!profile){const {data}=await vipDb.from('profiles').select('username,display_name,avatar_url').eq('user_id',user.id).maybeSingle();profile=data||null}if(user&&currentVipUser?.id!==user.id)return;const display=profile?.display_name||profile?.username||user?.email?.split('@')[0]||'A minha conta';label.textContent=display;document.getElementById('userMenuTitle').textContent=display;document.getElementById('userMenuSubtitle').textContent=profile?.username?'@'+profile.username:(user?.email||'Conta SUPER BETS');if(profile?.avatar_url){avatar.src=profile.avatar_url;avatar.style.display='block'}else{avatar.removeAttribute('src');avatar.style.display='none'}}
let sbInitialVipTimer=0;
function sbStartVipCheck(user){clearTimeout(sbInitialVipTimer);sbInitialVipTimer=0;const urgent=document.documentElement.dataset.sbView==='vip'||document.getElementById('userMenuTrigger')?.getAttribute('aria-expanded')==='true';if(urgent)return refreshVipStatus(user);sbInitialVipTimer=setTimeout(()=>{sbInitialVipTimer=0;if(currentVipUser?.id===user.id)refreshVipStatus(user);},1200);}
window.addEventListener('hashchange',()=>{if(document.documentElement.dataset.sbView==='vip'&&sbInitialVipTimer&&currentVipUser)refreshVipStatus(currentVipUser);});
function vipShowUser(user){currentVipUser=user;subscribeToNotifications(user);document.getElementById('vipLoggedOut').style.display='none';document.getElementById('vipLoggedIn').style.display='block';document.getElementById('vipAccount').textContent='Sessão iniciada: '+user.email;updateNavProfile(null,user);sbStartVipCheck(user)}
function vipShowGuest(){clearTimeout(sbInitialVipTimer);sbInitialVipTimer=0;currentVipUser=null;sbVipGateRevision++;sbHideVipContent(true);sbSetVipGate('guest');if(notificationsChannel){vipDb.removeChannel(notificationsChannel);notificationsChannel=null;}loadNotifications();document.getElementById('vipLoggedOut').style.display='block';document.getElementById('vipLoggedIn').style.display='none';document.getElementById('vipStatus').textContent='';document.getElementById('navUserLabel').textContent='Entrar / Perfil';document.getElementById('userMenuTitle').textContent='A tua conta SUPER BETS';document.getElementById('userMenuSubtitle').textContent='Inicia sessão ou cria o teu perfil';document.getElementById('navUserAvatar').style.display='none'}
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
clearTimeout(sbInitialVipTimer);sbInitialVipTimer=0;
const status=document.getElementById('vipStatus'),button=document.getElementById('vipRequestButton'),revision=++sbVipGateRevision;
const active=()=>currentVipUser?.id===user?.id&&revision===sbVipGateRevision;
if(!active())return;
button.disabled=true;button.style.display='none';status.textContent='A verificar o teu acesso...';sbSetVipGate('checking');sbHideVipContent(true);
try{
const {data:banned,error:banError}=await vipDb.rpc('is_user_vip_banned',{p_user_id:user.id});if(!active())return;if(banError)throw banError;
if(banned){status.textContent='O teu acesso à comunidade foi bloqueado pela administração.';sbSetVipGate('blocked');return;}
const {data:member,error:memberError}=await vipDb.from('vip_members').select('user_id').eq('user_id',user.id).maybeSingle();if(!active())return;if(memberError)throw memberError;
if(member){const loaded=await loadVipPredictions(user,revision,true);if(!active())return;if(!loaded)throw new Error('Não foi possível confirmar as previsões VIP.');status.textContent='✓ Acesso VIP aprovado. Bem-vindo!';sbSetVipGate('approved');sbOpenSharedVip();return;}
const {data:requests,error}=await vipDb.from('vip_requests').select('status,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(1);if(!active())return;if(error)throw error;
const latest=requests&&requests.length?requests[0]:null;
if(latest&&latest.status==='PENDING'){status.textContent='O teu pedido está pendente de aprovação.';sbSetVipGate('pending');return;}
if(latest&&latest.status==='REJECTED'){status.textContent='O pedido anterior foi recusado. Podes voltar a pedir acesso.';sbSetVipGate('rejected');}
else{status.textContent='Ainda não pediste acesso VIP.';sbSetVipGate('eligible');}
button.style.display='inline-flex';button.disabled=false;
}catch(error){if(!active())return;status.textContent='Não foi possível verificar o acesso: '+error.message;sbSetVipGate('error');}
}


let sbSharedVipHandled=false;
function sbOpenSharedVip(){if(sbSharedVipHandled||sbVipGateState!=="approved"||document.documentElement.dataset.sbView!=="vip"||!Array.isArray(sbVipDayData))return;const id=new URLSearchParams(location.search).get("vipPrediction");if(!id||!/^[-a-z0-9_]{1,160}$/i.test(id))return;const row=sbVipDayData.find(p=>String(p.id)===id);if(!row)return;sbSharedVipHandled=true;const date=sbPredLisbonDay(row.created_at||""),today=sbPredLisbonDay();sbVipDayMode=date===today?"today":"archive";sbVipBrowse=sbVipDefaultBrowse();if(date)sbVipBrowse.date=date;const candidates=sbPredDayRows(sbVipDayData,sbVipDayMode,today).filter(p=>!date||sbPredLisbonDay(p.created_at||"")===date);sbVipBrowse.limit=Math.max(18,candidates.findIndex(p=>String(p.id)===id)+1);renderVipPredictions(sbVipDayData);setTimeout(()=>{if(sbVipGateState!=="approved"||document.documentElement.dataset.sbView!=="vip")return;const card=document.getElementById("vip-prediction-"+id);if(card){card.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});card.classList.add("notification-target-highlight");setTimeout(()=>card.classList.remove("notification-target-highlight"),2200);}},120);}
function sbVipDayChange(mode){
 if(sbVipGateState!=='approved'||!currentVipUser||sbVipDayData===null)return;
 if(!['today','week','archive','saved'].includes(mode))return;if(mode==='saved'&&!window.SBVipLibrary)return;if(mode!==sbVipDayMode){sbVipBrowse=sbVipDefaultBrowse();const feedback=document.getElementById('sbVipBookmarkStatus');if(feedback)feedback.textContent='';}sbVipDayMode=mode;renderVipPredictions(sbVipDayData);
}
function sbVipDayUpdate(){
 if(sbVipGateState!=='approved'||!currentVipUser||sbVipDayData===null)return false;
 const now=sbPredLisbonDay();if(now===sbVipDayDate)return false;
 renderVipPredictions(sbVipDayData);return true;
}
function sbVipPaintSaved(rows){
 const library=window.SBVipLibrary,count=document.getElementById('sbVipSavedCount');
 if(count)count.textContent=String(library?.list(rows).length||0);
 if(sbVipDayMode==='saved')document.getElementById('sbVipDayLabel').textContent=library?.persistent()?'Guardadas neste dispositivo':'Guardadas nesta sessão';
}
function sbPredictionMode(p){return p?.prediction_mode==='LIVE'?'LIVE':'PRE';}
function sbPredictionModeText(p){if(sbPredictionMode(p)!=='LIVE')return 'Pré-jogo';const moment=String(p.live_moment??'').trim();const score=p.live_home_score!=null&&p.live_away_score!=null?String(p.live_home_score)+'–'+String(p.live_away_score):'';return '● Ao vivo'+(moment||score?' · '+[moment,score].filter(Boolean).join(' · ')+' na publicação':'');}
function sbPredictionModeLine(p){
 const line=document.createElement('div');line.className='sb-pred-mode-line';line.dataset.mode=sbPredictionMode(p);
 if(line.dataset.mode!=='LIVE'){line.textContent='Pré-jogo';return line;}
 line.setAttribute('aria-label',sbPredictionModeText(p));
 const label=document.createElement('span');label.className='sb-pred-mode-kind';label.textContent='● Publicado em direto';
 const snapshot=document.createElement('span');snapshot.className='sb-pred-mode-snapshot';
 const result=document.createElement('b');result.textContent=p.live_home_score!=null&&p.live_away_score!=null?String(p.live_home_score)+' – '+String(p.live_away_score):'—';
 const moment=document.createElement('small');moment.textContent=String(p.live_moment??'').trim()||'Momento não registado';
 snapshot.append(result,moment);line.append(label,snapshot);return line;
}
function sbPredictionModeCounts(rows){const counts={ALL:rows.length,LIVE:0,PRE:0};for(const p of rows)counts[sbPredictionMode(p)]++;return counts;}
function sbPredictionModeTabs(host,rows,selected,onChange,loaded=true){
 if(!host)return;
 const counts=sbPredictionModeCounts(rows);
 if(!host.children.length){for(const [mode,label] of [['ALL','Todos'],['LIVE','Em direto'],['PRE','Pré-jogo']]){
  const button=document.createElement('button');button.type='button';button.dataset.mode=mode;button.dataset.vipControl='mode-'+mode;
  const name=document.createElement('span');name.textContent=label;const count=document.createElement('b');button.append(name,count);
  button.addEventListener('click',()=>onChange(mode));host.append(button);
 }}
 for(const button of host.children){button.setAttribute('aria-pressed',String(button.dataset.mode===selected));button.lastChild.textContent=loaded?String(counts[button.dataset.mode]):'—';}
}
function sbPredictionModeStats(rows){
 const groups={PRE:{total:0,won:0,lost:0,pending:0},LIVE:{total:0,won:0,lost:0,pending:0}};
 for(const p of rows){const g=groups[sbPredictionMode(p)];g.total++;g[safeStatus(p.status).toLowerCase()]++;}
 return groups;
}
function sbPaintPredictionModeReport(id,rows){
 const host=document.getElementById(id);if(!host)return;host.replaceChildren();const groups=sbPredictionModeStats(rows);
 for(const [mode,label] of [['PRE','Pré-jogo'],['LIVE','Em direto']]){
  const g=groups[mode],settled=g.won+g.lost,card=document.createElement('article');card.className='sb-pred-mode-stat';card.dataset.mode=mode;
  const heading=document.createElement('h4');heading.textContent=label;const rate=document.createElement('strong');rate.textContent=settled?Math.round(g.won/settled*100)+'%':'—';
  const rateLabel=document.createElement('small');rateLabel.textContent=settled?'Taxa de acerto':'Sem resultados concluídos';
  const data=document.createElement('dl');for(const [name,value] of [['Publicados',g.total],['Ganhos',g.won],['Perdidos',g.lost],['Pendentes',g.pending]]){const box=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=name;dd.textContent=String(value);box.append(dt,dd);data.append(box);}
  card.append(heading,rate,rateLabel,data);host.append(card);
 }
}
function renderVipPredictions(rows){
const section=document.getElementById('vip-content'),grid=document.getElementById('vipPredictionGrid');
sbVipDayDate=sbPredLisbonDay();
const dailyRows=sbVipDayMode==='saved'?(window.SBVipLibrary?.list(rows)||[]):sbPredDayRows(rows,sbVipDayMode,sbVipDayDate);
document.querySelectorAll('[data-vip-day]').forEach(btn=>{btn.setAttribute('aria-pressed',String(btn.dataset.vipDay===sbVipDayMode));btn.onclick=()=>sbVipDayChange(btn.dataset.vipDay);});
document.getElementById('sbVipDayLabel').textContent=sbPredPeriodLabel(sbVipDayMode,sbVipDayDate);sbVipPaintSaved(rows);
document.getElementById('sbVipDayTitle').textContent=sbVipDayMode==='today'?'Previsões VIP de hoje':sbVipDayMode==='week'?'Previsões VIP dos últimos 7 dias':sbVipDayMode==='saved'?'A tua biblioteca VIP':'Histórico de previsões VIP';sbPredPaintDayCounts(rows,'vip',sbVipDayDate);sbPredLatestPublication(rows,'sbVipLastPublication');sbVipPaintSync();
section.style.display='block';grid.replaceChildren();
const total=rows.length;
const won=rows.filter(p=>safeStatus(p.status)==='WON').length;
const lost=rows.filter(p=>safeStatus(p.status)==='LOST').length;
const pending=rows.filter(p=>safeStatus(p.status)==='PENDING').length;
const settled=won+lost;
document.getElementById('vipTotalStat').textContent=String(total);
document.getElementById('vipWonStat').textContent=String(won);
document.getElementById('vipLostStat').textContent=String(lost);
document.getElementById('vipPendingStat').textContent=String(pending);
document.getElementById('vipRateStat').textContent=settled?Math.round(won/settled*100)+'%':'—';
renderVipAdvancedStats(rows);window.SBVipInsights?.update(rows,sbVipDayDate);sbPaintPredictionModeReport("sbVipModeReport",rows);
const controls=document.getElementById('vipFilterControls'),previousFocus=document.activeElement?.dataset.vipControl;controls.replaceChildren();
const filters=document.createElement('div');filters.className='sb-member-filters';
const dailyTotals={ALL:dailyRows.length,PENDING:0,WON:0,LOST:0};dailyRows.forEach(p=>dailyTotals[safeStatus(p.status)]++);
const statusLabels=[['ALL','Todas'],['PENDING','Pendentes'],['WON','Ganhas'],['LOST','Perdidas']];
statusLabels.forEach(([value,label])=>{const btn=document.createElement('button');btn.type='button';btn.dataset.status=value;const name=document.createElement('span');name.textContent=label;const n=document.createElement('b');n.textContent=String(dailyTotals[value]);btn.append(name,n);filters.append(btn);btn.addEventListener('click',()=>{sbVipBrowse.status=value;applyFilters(true);});});
const searchline=document.createElement('label');searchline.className='sb-vip-searchline';const searchIcon=document.createElement('span');searchIcon.textContent='⌕';searchIcon.setAttribute('aria-hidden','true');
const search=document.createElement('input');search.type='search';search.placeholder='Pesquisar jogo, seleção, mercado ou análise…';search.setAttribute('aria-label','Pesquisar previsões VIP');search.dataset.vipControl='term';search.value=sbVipBrowse.term;search.autocomplete='off';searchline.append(searchIcon,search);
const analysisToggle=document.createElement('button');analysisToggle.type='button';analysisToggle.className='sb-mbr-analysis-toggle';analysisToggle.dataset.vipControl='analyses';const analysisLabel=document.createElement('span');analysisLabel.textContent='Só com análise';const analysisCount=document.createElement('b');analysisCount.textContent=String(dailyRows.filter(sbVipHasAnalysis).length);analysisToggle.append(analysisLabel,analysisCount);analysisToggle.addEventListener('click',()=>{sbVipBrowse.analysesOnly=!sbVipBrowse.analysesOnly;applyFilters(true);});
const tools=document.createElement('div');tools.className='sb-member-tools sb-refined-tools';
function selectControl(key,label,allLabel,values){const wrap=document.createElement('label');wrap.className='sb-vip-filter-label';const title=document.createElement('span');title.textContent=label;const select=document.createElement('select');select.setAttribute('aria-label',label);select.dataset.vipControl=key;sbPredFillSelect(select,values,allLabel,sbVipBrowse[key]);sbVipBrowse[key]=select.value;select.addEventListener('change',()=>{sbVipBrowse[key]=select.value;applyFilters(true);});wrap.append(title,select);tools.append(wrap);return select;}
selectControl('league','Competição','Todas as competições',sbPredUnique(dailyRows,p=>sbPredLeague(p)));
selectControl('market','Mercado','Todos os mercados',sbPredUnique(dailyRows,p=>sbPredMarket(p)));
selectControl('date','Publicação','Todas as datas',sbPredDates(dailyRows));
const sortWrap=document.createElement('label');sortWrap.className='sb-vip-filter-label';const sortTitle=document.createElement('span');sortTitle.textContent='Ordenação';const sort=document.createElement('select');sort.setAttribute('aria-label','Ordenar previsões VIP');sort.dataset.vipControl='sort';[['recent','Mais recentes'],['oldest','Mais antigas']].forEach(([value,label])=>{const opt=document.createElement('option');opt.value=value;opt.textContent=label;sort.append(opt);});sort.value=sbVipBrowse.sort;sort.addEventListener('change',()=>{sbVipBrowse.sort=sort.value;applyFilters(true);});sortWrap.append(sortTitle,sort);tools.append(sortWrap);
const clear=document.createElement('button');clear.type='button';clear.className='sb-member-reset';clear.textContent='Limpar filtros';tools.append(clear);
const details=document.createElement('details');details.className='sb-vip-refined-extra';const summary=document.createElement('summary');summary.textContent='Filtros avançados';details.append(summary,tools);details.open=sbVipBrowse.league!=='ALL'||sbVipBrowse.market!=='ALL'||sbVipBrowse.date!=='ALL'||sbVipBrowse.sort!=='recent'||['league','market','date','sort'].includes(previousFocus);controls.append(filters,searchline,analysisToggle,details);
const modeWrap=document.createElement('div');modeWrap.className='sb-pred-mode-tabs';modeWrap.setAttribute('role','group');modeWrap.setAttribute('aria-label','Tipo de prognóstico VIP');const changeMode=mode=>{sbVipBrowse.mode=mode;applyFilters(true);};controls.insertBefore(modeWrap,filters);
const count=document.getElementById('vipFilteredCount'),more=document.getElementById('vipMoreButton');let filtered=[];
function paintPage(){
 const visible=filtered.slice(0,sbVipBrowse.limit);renderVipPredictionCards(visible,false,dailyRows.length>0);
 count.textContent=filtered.length?(visible.length===filtered.length?filtered.length+' '+(filtered.length===1?'previsão':'previsões'):visible.length+' de '+filtered.length+' previsões'):'0 previsões';more.hidden=visible.length>=filtered.length;
}
function applyFilters(reset=false){
 if(reset)sbVipBrowse.limit=18;
 const term=predictionNameKey(sbVipBrowse.term),b=sbVipBrowse;
 sbPredictionModeTabs(modeWrap,dailyRows,b.mode,changeMode);
 filtered=dailyRows.filter(p=>(b.mode==='ALL'||sbPredictionMode(p)===b.mode)&&(!b.analysesOnly||sbVipHasAnalysis(p))&&(b.status==='ALL'||safeStatus(p.status)===b.status)&&(b.league==='ALL'||sbPredLeague(p)===b.league)&&(b.market==='ALL'||sbPredMarket(p)===b.market)&&(b.date==='ALL'||sbPredLisbonDay(p.created_at||'')===b.date)&&predictionNameKey([p.match,p.league,p.market,p.selection,p.analysis].filter(Boolean).join(' ')).includes(term));
 if(b.sort==='oldest')filtered.reverse();
 const modeRows=dailyRows.filter(p=>b.mode==='ALL'||sbPredictionMode(p)===b.mode),modeTotals={ALL:modeRows.length,PENDING:0,WON:0,LOST:0};modeRows.forEach(p=>modeTotals[safeStatus(p.status)]++);
 filters.querySelectorAll('button').forEach(btn=>{btn.setAttribute('aria-pressed',String(btn.dataset.status===b.status));btn.lastChild.textContent=String(modeTotals[btn.dataset.status]);});
 analysisToggle.setAttribute('aria-pressed',String(b.analysesOnly));clear.disabled=b.mode==='ALL'&&b.status==='ALL'&&!term&&b.league==='ALL'&&b.market==='ALL'&&b.date==='ALL'&&b.sort==='recent'&&!b.analysesOnly;paintPage();
}
search.addEventListener('input',()=>{sbVipBrowse.term=search.value;applyFilters(true);});
clear.addEventListener('click',()=>{const expanded=sbVipBrowse.expanded;sbVipBrowse=sbVipDefaultBrowse();sbVipBrowse.expanded=expanded;renderVipPredictions(rows);});
more.onclick=()=>{sbVipBrowse.limit+=18;paintPage();};applyFilters();
if(previousFocus){const target=controls.querySelector('[data-vip-control="'+previousFocus+'"]');if(target)target.focus({preventScroll:true});}
}
function sbVipHasAnalysis(p){return typeof p?.analysis==='string'&&p.analysis.trim().length>0;}
function renderVipPredictionCards(rows,append=false,hasRows=true){
const grid=document.getElementById('vipPredictionGrid');if(!append)grid.replaceChildren();
if(!rows.length){
 if(sbVipDayMode==='saved'&&!hasRows){
  const box=document.createElement('div');box.className='empty sb-pro-pred-empty sb-vip-saved-empty';
  const strong=document.createElement('strong');strong.textContent='Ainda não guardaste previsões';
  const copy=document.createElement('p');copy.textContent='Usa o botão Guardar nas publicações VIP para voltares a consultá-las aqui.';
  const action=document.createElement('button');action.type='button';action.textContent='Explorar previsões';action.addEventListener('click',()=>sbVipDayChange(sbPredDayRows(sbVipDayData||[],'today',sbVipDayDate).length?'today':'archive'));
  box.append(strong,copy,action);grid.append(box);
 }else grid.append(sbPredEmptyCard({filtered:hasRows,mode:sbVipDayMode,allRows:sbVipDayData||[],today:sbVipDayDate,vip:true,onNavigate:sbVipDayChange}));
 return;
}
rows.forEach(p=>{
const card=document.createElement('article');card.className='card sb-member-pick';card.id='vip-prediction-'+p.id;const status=safeStatus(p.status);card.dataset.status=status;
const top=document.createElement('div');top.className='sb-member-pick-top';const tag=document.createElement('span');tag.className='tag';tag.textContent=status==='PENDING'?'● Pendente':status==='WON'?'✓ Ganha':'× Perdida';top.append(tag);const date=new Date(p.created_at||'');if(Number.isFinite(date.getTime())){const stamp=document.createElement('time');stamp.dateTime=date.toISOString();stamp.textContent=date.toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon'});if(sbPredictionMode(p)==='LIVE')stamp.textContent+=' · '+date.toLocaleTimeString('pt-PT',{timeZone:'Europe/Lisbon',hour:'2-digit',minute:'2-digit'});stamp.title='Data e hora de publicação';top.append(stamp);}
const match=document.createElement('h3');match.className='match';match.textContent=p.match||'Jogo';const teams=predictionSplitTeams(p.match);if(teams){match.classList.add('prediction-teams');match.replaceChildren();teams.forEach((name,index)=>{if(index){const vs=document.createElement('span');vs.className='prediction-vs';vs.textContent='VS';match.append(vs);}const team=document.createElement('span');team.className='prediction-team';const b=document.createElement('b');b.textContent=name;team.append(b);match.append(team);});}
const league=document.createElement('div');league.className='league';league.textContent=p.league||'Competição';
const pick=document.createElement('div');pick.className='pick';const copy=document.createElement('div');copy.className='sb-member-selection';const market=document.createElement('small');market.textContent=p.market||'Mercado não indicado';const selection=document.createElement('strong');selection.textContent=p.selection||'—';copy.append(market,selection);const odds=document.createElement('span');odds.className='odds';const label=document.createElement('small');label.textContent='ODD';const value=document.createElement('b');value.textContent=p.odds??'—';odds.append(label,value);pick.append(copy,odds);
card.append(top,sbPredictionModeLine(p),league,match,pick);
if(sbVipHasAnalysis(p)){const details=document.createElement('details');details.className='sb-member-analysis';const id=String(p.id);details.open=sbVipBrowse.expanded.has(id);const summary=document.createElement('summary');summary.textContent='Ler análise VIP';const analysis=document.createElement('p');analysis.textContent=p.analysis;details.append(summary,analysis);details.addEventListener('toggle',()=>{if(!details.isConnected)return;if(details.open)sbVipBrowse.expanded.add(id);else sbVipBrowse.expanded.delete(id);});card.append(details);}else{const noAnalysis=document.createElement('p');noAnalysis.className='sb-vip-no-analysis';noAnalysis.textContent='Análise não adicionada a esta publicação.';card.append(noAnalysis);}
const library=window.SBVipLibrary;
if(library?.canSave(p.id)){
 const bookmark=document.createElement('button');bookmark.type='button';bookmark.className='sb-vip-bookmark';
 const symbol=document.createElement('span');symbol.className='sb-vip-bookmark-icon';symbol.setAttribute('aria-hidden','true');
 const label=document.createElement('span');bookmark.append(symbol,label);
 const paint=()=>{const saved=library.has(p.id);bookmark.setAttribute('aria-pressed',String(saved));bookmark.setAttribute('aria-label',(saved?'Remover de guardadas: ':'Guardar: ')+(p.match||'previsão VIP'));label.textContent=saved?'Guardada':'Guardar';symbol.textContent=saved?'★':'☆';};
 paint();bookmark.addEventListener('click',()=>{
  if(sbVipGateState!=='approved'||!currentVipUser||!Array.isArray(sbVipDayData))return;
  const state=library.toggle(currentVipUser.id,p.id);if(state===null)return;
  sbVipPaintSaved(sbVipDayData);
  const feedback=document.getElementById('sbVipBookmarkStatus');if(feedback)feedback.textContent=state?(library.persistent()?'Previsão guardada neste dispositivo.':'Previsão guardada nesta sessão.'):'Previsão removida das guardadas.';
  if(sbVipDayMode==='saved'&&!state){renderVipPredictions(sbVipDayData);(grid.querySelector('.sb-vip-bookmark')||document.querySelector('[data-vip-day="saved"]'))?.focus({preventScroll:true});}else paint();
 });
 card.append(bookmark);
}
grid.append(card);predictionBadgeForCard(p,card);
});
}
function renderVipAdvancedStats(rows){
 const settled=rows.filter(p=>['WON','LOST'].includes(safeStatus(p.status))).slice().sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
 let currentType='',currentCount=0,bestWins=0,worstLosses=0,running=0;
 const points=[0],competitions=Object.create(null);
 settled.forEach(p=>{
  const won=safeStatus(p.status)==='WON';
  const type=won?'WON':'LOST';
  if(type===currentType)currentCount++;else{currentType=type;currentCount=1;}
  if(won)bestWins=Math.max(bestWins,currentCount);else worstLosses=Math.max(worstLosses,currentCount);
  running+=won?1:-1;points.push(running);
  const league=(p.league||'Sem competição').trim();
  if(!competitions[league])competitions[league]={won:0,lost:0};
  competitions[league][won?'won':'lost']++;
 });
 const odds=settled.map(p=>Number(p.odds)).filter(n=>Number.isFinite(n)&&n>=1);
 document.getElementById('sbVipChartSummary').textContent=settled.length?settled.length+' concluídas · saldo de '+(running>0?'+':'')+running+' vitórias menos derrotas':'Sem resultados concluídos no histórico VIP';
 document.getElementById('vipBestWinStreak').textContent=settled.length?String(bestWins):'—';
 document.getElementById('vipWorstLoseStreak').textContent=settled.length?String(worstLosses):'—';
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
async function loadVipPredictions(user,revision,verifiedMember=false){
 const active=()=>currentVipUser?.id===user.id&&revision===sbVipGateRevision;
 if(!active())return false;
 if(!verifiedMember){const {data:member,error:memberError}=await vipDb.from('vip_members').select('user_id').eq('user_id',user.id).maybeSingle();if(!active())return false;if(memberError)throw memberError;if(!member)return false;}
 const {data,error}=await vipDb.from('vip_predictions').select('*').order('created_at',{ascending:false});
 if(!active())return false;if(error)throw error;
 const rows=data||[],signature=JSON.stringify(rows),changed=sbVipDayData===null||signature!==sbVipDaySignature;
 if(sbVipDayData&&sbVipGateState==='approved'){const old=new Set(sbVipDayData.map(p=>String(p.id)));window.SBApp?.vipPublished(rows.filter(p=>!old.has(String(p.id))).length);}
 window.SBVipLibrary?.activate(user.id,rows);
 sbVipDayData=rows;sbVipDaySignature=signature;sbVipDayLastFetch=Date.now();
 if(changed||sbVipDayDate!==sbPredLisbonDay())renderVipPredictions(rows);else sbVipPaintSync();
 return true;
}
async function sbVipDayAutoRefresh(force=false){
 const changed=sbVipDayUpdate();
 if(document.hidden||sbVipGateState!=='approved'||!currentVipUser||sbVipDayRefreshInFlight||(!force&&!changed&&Date.now()-sbVipDayLastFetch<60000))return;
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
function sbPredShiftDay(day,n){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function sbPredDayRows(rows,mode,today){
 const start=mode==='week'?sbPredShiftDay(today,-6):'';
 return rows.filter(p=>{const day=p.created_at?sbPredLisbonDay(p.created_at):'';return mode==='today'?day===today:mode==='week'?!!day&&day>=start&&day<=today:!day||day<today;});
}
function sbPredDateLabel(day){if(!day)return 'Sem data';return new Date(day+'T12:00:00Z').toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'short',year:'numeric'});}
function sbPredPeriodLabel(mode,today){return mode==='today'?sbPredLisbonLabelFormatter.format(new Date()):mode==='week'?sbPredDateLabel(sbPredShiftDay(today,-6))+' – '+sbPredDateLabel(today):'Publicações anteriores a hoje';}
const sbPredLeague=p=>String(p.league||'').trim()||'Sem competição';
const sbPredMarket=p=>String(p.market||'').trim()||'Sem mercado';
function sbPredUnique(rows,read){return [...new Set(rows.map(read))].sort((a,b)=>a.localeCompare(b,'pt')).map(v=>({value:v,label:v}));}
function sbPredDates(rows){return [...new Set(rows.map(p=>sbPredLisbonDay(p.created_at||'')).filter(Boolean))].sort().reverse().map(v=>({value:v,label:sbPredDateLabel(v)}));}
function sbPredFillSelect(select,values,allLabel,selected=select.value||'ALL'){
 if(!select)return;const signature=JSON.stringify(values);if(select.dataset.optionsSignature!==signature){select.replaceChildren();const all=document.createElement('option');all.value='ALL';all.textContent=allLabel;select.append(all);for(const v of values){const opt=document.createElement('option');opt.value=v.value;opt.textContent=v.label;select.append(opt);}select.dataset.optionsSignature=signature;}select.value=values.some(v=>v.value===selected)?selected:'ALL';
}
function sbPredPaintDayCounts(rows,type,today){document.querySelectorAll('[data-'+type+'-day-count]').forEach(n=>n.textContent=String(sbPredDayRows(rows,n.getAttribute('data-'+type+'-day-count'),today).length));}
function sbPredLatestPublication(rows,id){const el=document.getElementById(id);if(!el)return;const dates=rows.map(p=>sbPredLisbonDay(p.created_at||'')).filter(Boolean).sort();el.textContent=dates.length?'Última publicação: '+sbPredDateLabel(dates.at(-1)):'';}
function sbVipPaintSync(){const el=document.getElementById('sbVipSyncStatus');if(el&&sbVipDayLastFetch)el.textContent='Atualizado às '+new Date(sbVipDayLastFetch).toLocaleTimeString('pt-PT',{timeZone:'Europe/Lisbon',hour:'2-digit',minute:'2-digit'})+' · conteúdo reservado';}
function sbPredEmptyCard({filtered,mode,allRows,today,vip=false,onNavigate,loaded=true}){const box=document.createElement('div');box.className='empty sb-pro-pred-empty';const strong=document.createElement('strong');strong.textContent=!loaded?'A carregar publicações…':filtered?'Sem resultados para estes filtros':mode==='today'?'Ainda não há publicações de hoje':mode==='week'?'Ainda não há publicações nos últimos 7 dias':'Ainda não existem publicações anteriores';box.append(strong);if(loaded){const p=document.createElement('p');p.textContent=filtered?'Altera os critérios de pesquisa ou limpa os filtros.':mode==='today'?'Consulta as publicações anteriores enquanto aguardas novas análises.':'As novas publicações ficam disponíveis aqui quando forem adicionadas.';box.append(p);if(!filtered){const candidates=mode==='today'?['week','archive']:mode==='week'?['archive','today']:['today','week'];const next=candidates.find(v=>sbPredDayRows(allRows,v,today).length>0);if(next){const b=document.createElement('button');b.type='button';b.textContent=next==='week'?'Ver últimos 7 dias':next==='archive'?'Consultar histórico':'Ver publicações de hoje';b.addEventListener('click',()=>onNavigate(next));box.append(b);}}}return box;}
let sbPredDayMode='today',sbPredCurrentDay=sbPredLisbonDay(),sbPredHasLoaded=false,sbPredLoading=false,sbPredLastFetch=0,sbPredSignature='';
function sbPredResetFilters(){
 activeFilter='ALL';
 document.getElementById('predictionSearch').value='';
 document.getElementById('predictionCompetition').value='ALL';document.getElementById('predictionMarket').value='ALL';document.getElementById('predictionDate').value='ALL';
 document.getElementById('predictionSort').value='recent';document.getElementById('predictionMode').value='ALL';
 document.querySelectorAll('#predictionFilters .filter-btn').forEach(button=>{const selected=button.dataset.filter==='ALL';button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));});
}
function sbPredDayChange(mode){
 if(!['today','week','archive'].includes(mode))return;sbPredDayMode=mode;sbPredResetFilters();renderPredictionCards();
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
function predictionNameKey(value){return String(value||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
function predictionFlagEmoji(country){
const codes={"portugal":"pt","england":"gb-eng","scotland":"gb-sct","wales":"gb-wls","northern ireland":"gb-nir","spain":"es","france":"fr","germany":"de","italy":"it","netherlands":"nl","holland":"nl","belgium":"be","turkey":"tr","türkiye":"tr","brazil":"br","argentina":"ar","usa":"us","united states":"us","mexico":"mx","saudi arabia":"sa","japan":"jp","south korea":"kr","korea republic":"kr","china":"cn","australia":"au","morocco":"ma","egypt":"eg","switzerland":"ch","austria":"at","greece":"gr","ukraine":"ua","poland":"pl","denmark":"dk","sweden":"se","norway":"no","ireland":"ie","czech republic":"cz","czechia":"cz","croatia":"hr","serbia":"rs","romania":"ro","russia":"ru","south africa":"za","scotland":"gb-sct","international":"un"};
const code=codes[String(country||"").toLowerCase()];
if(!code)return "";
if(code.startsWith("gb-"))return code==="gb-eng"?"🏴":code==="gb-sct"?"🏴":"🏴";
return String.fromCodePoint(...[...code.toUpperCase()].map(c=>127397+c.charCodeAt(0)));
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
/* Crest resolution is independent of the prediction status/odds and never changes
   the published club names. Missing images must not be cached as successes. */
const predictionBadgeCache=new Map(),predictionBadgeJobs=new Map(),predictionFixtureJobs=new Map();
const predictionBadgeQueue=[],predictionFailedImages=new Map(),predictionCardMeta=new WeakMap();
let predictionBadgeBusy=0;
const predictionBadgePrefix="sb_crest_v2:";
const predictionBadgeDay=86400000;
function predictionLeagueKey(league){
 const key=predictionNameKey(league);
 if(/^(?:portuguese (?:primeira|primeria) liga|primeira liga(?: portuguesa)?|liga portugal(?: betclic)?|liga betclic)$/.test(key))return "portugal primeira liga";
 return key;
}
function predictionClubKey(name,league){
 const key=predictionNameKey(name);
 if(predictionLeagueKey(league)==="portugal primeira liga"){
  if(["sl benfica","sport lisboa e benfica","benfica"].includes(key))return "benfica";
  if(["sporting","sporting cp","sporting clube de portugal","sporting lisbon"].includes(key))return "sporting cp";
 }
 return key;
}
function predictionBadgeUrl(value){
 try{const u=new URL(String(value||""));return u.protocol==="https:"&&["img.thesports.com","r2.thesportsdb.com","www.thesportsdb.com","thesportsdb.com"].includes(u.hostname)&&!u.username&&!u.password&&!u.port?u.href:"";}catch{return "";}
}
function predictionUsableUrl(value){const url=predictionBadgeUrl(value);return url&&!(predictionFailedImages.get(url)>Date.now())?url:"";}
function predictionCleanData(data){
 return {homeBadge:predictionUsableUrl(data?.homeBadge),awayBadge:predictionUsableUrl(data?.awayBadge),leagueBadge:predictionUsableUrl(data?.leagueBadge),country:typeof data?.country==="string"?data.country.slice(0,80):""};
}
function predictionBadgeComplete(data){return !!(data?.homeBadge&&data?.awayBadge);}
function predictionGetCached(key,allowDisk){
 let entry=predictionBadgeCache.get(key);
 if(!entry&&allowDisk)try{entry=JSON.parse(localStorage.getItem(predictionBadgePrefix+key)||"null");}catch{}
 if(!entry||!Number.isFinite(entry.exp)||entry.exp<=Date.now())return null;
 const data=predictionCleanData(entry.data);
 // Discard cached failures; never extend a partial reply to a full week.
 if(!predictionBadgeComplete(data)&&entry.exp-Date.now()>60000)return null;
 return data;
}
function predictionSaveCached(key,data,allowDisk){
 const value=predictionCleanData(data),complete=predictionBadgeComplete(value),entry={data:value,exp:Date.now()+(complete?7*predictionBadgeDay:60000)};
 predictionBadgeCache.set(key,entry);
 if(predictionBadgeCache.size>200)predictionBadgeCache.delete(predictionBadgeCache.keys().next().value);
 // Only persist fully resolved public artwork. Do not persist VIP match associations.
 if(complete&&allowDisk)try{localStorage.setItem(predictionBadgePrefix+key,JSON.stringify(entry));}catch{}
 return value;
}
function predictionFixtureFields(row,side){
 const team=row[side]||row[side+"_team"]||row["team_"+side];
 return {name:typeof team==="string"?team:team?.name||row[side+"_name"]||row[side+"_team_name"]||"",badge:predictionUsableUrl(row[side+"_logo"]||row[side+"_team_logo"]||team?.logo)};
}
function predictionFixtureBadges(rows,teams,league){
 const wanted=teams.map(t=>predictionClubKey(t,league)),leagueKey=predictionLeagueKey(league);
 const pairs=[],individual=[new Set(),new Set()],leagueBadges=new Set();
 for(const row of rows){
  if(!row||typeof row!=="object")continue;
  const competition=row.competition_name||row.competition||row.league_name||row.league||"";
  const sameLeague=predictionLeagueKey(typeof competition==="object"?competition.name:competition)===leagueKey;
  const sides=["home","away"].map(s=>predictionFixtureFields(row,s)),keys=sides.map(t=>predictionClubKey(t.name,league));
  if(keys[0]===wanted[0]&&keys[1]===wanted[1]||keys[0]===wanted[1]&&keys[1]===wanted[0]){
   const order=keys[0]===wanted[0]?sides:sides.slice().reverse();
   pairs.push({sameLeague,order,leagueBadge:sameLeague?predictionUsableUrl(row.competition_logo||row.league_logo||competition?.logo):""});
  }
  if(sameLeague){
   for(let i=0;i<2;i++)for(let j=0;j<2;j++)if(keys[j]===wanted[i]&&sides[j].badge)individual[i].add(sides[j].badge);
   const badge=predictionUsableUrl(row.competition_logo||row.league_logo||competition?.logo);if(badge)leagueBadges.add(badge);
  }
 }
 const best=pairs.some(p=>p.sameLeague)?pairs.filter(p=>p.sameLeague):pairs;
 for(let i=0;i<2;i++)for(const p of best)if(p.order[i].badge)individual[i].add(p.order[i].badge);
 for(const p of best)if(p.leagueBadge)leagueBadges.add(p.leagueBadge);
 const unique=set=>set.size===1?[...set][0]:"";
 return {homeBadge:unique(individual[0]),awayBadge:unique(individual[1]),leagueBadge:unique(leagueBadges)};
}
async function predictionFixtures(day){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day||""))return [];
 const age=(Date.parse(sbPredLisbonDay()+"T12:00:00Z")-Date.parse(day+"T12:00:00Z"))/predictionBadgeDay;
 if(!Number.isFinite(age)||age<0||age>7)return [];
 const key="football|all|"+day,local=window.SBFixtureCache?.read(key,300000);
 if(local?.matches?.length)return local.matches;
 const prior=predictionFixtureJobs.get(day);if(prior&&prior.exp>Date.now())return prior.work;
 const work=(async()=>{
  try{
   const url="/api/live?"+new URLSearchParams({sport:"football",status:"all",date_from:day,date_to:day});
   const response=await (window.SBLiveTransport?.fetch||fetch)(url,{cache:"no-store",priority:"low",signal:AbortSignal.timeout(9000)});
   if(!response.ok)return [];const data=await response.json();return Array.isArray(data.matches)?data.matches:[];
  }catch{return [];}
 })();
 predictionFixtureJobs.set(day,{work,exp:Date.now()+60000});
 if(predictionFixtureJobs.size>8)predictionFixtureJobs.delete(predictionFixtureJobs.keys().next().value);
 return work;
}
async function predictionFetchJson(url){
 const response=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(6000),credentials:"omit"});
 if(!response.ok)throw Error("Sports badge service returned "+response.status);
 return response.json();
}
function predictionMergeBadges(data,extra){
 for(const key of ["homeBadge","awayBadge","leagueBadge"])if(!predictionUsableUrl(data[key]))data[key]=predictionUsableUrl(extra[key]);
 if(!data.country&&extra.country)data.country=extra.country;
 return data;
}
async function predictionResolveBadges(job,paint){
 const {teams,league,day}=job, data=predictionCleanData(job.cached);
 data.country=data.country||predictionCountryFromLeague(league);
 const base="https://www.thesportsdb.com/api/v1/json/123/";
 if(teams&&!predictionBadgeComplete(data)){
  // Calendar data already comes from the same feed used by Jogos.
  const fixtures=await predictionFixtures(day);
  predictionMergeBadges(data,predictionFixtureBadges(fixtures,teams,league));paint(data);
  if(!predictionBadgeComplete(data)){
   // Missing event images are resolved individually, even if an event exists.
   const query=teams.map(n=>n.replace(/[^a-z0-9]+/gi,"_").replace(/^_|_$/g,"")).join("_vs_");
   try{
    const payload=await predictionFetchJson(base+"searchevents.php?e="+encodeURIComponent(query));
    const wanted=teams.map(t=>predictionClubKey(t,league));
    const options=[];
    for(const e of Array.isArray(payload.events)?payload.events:[]){
     const keys=[e.strHomeTeam,e.strAwayTeam].map(t=>predictionClubKey(t,league));
     const direct=keys[0]===wanted[0]&&keys[1]===wanted[1],reverse=keys[0]===wanted[1]&&keys[1]===wanted[0];
     if(!direct&&!reverse)continue;
     const sameLeague=predictionLeagueKey(e.strLeague)===predictionLeagueKey(league);
     options.push({sameLeague,homeBadge:predictionUsableUrl(direct?e.strHomeTeamBadge:e.strAwayTeamBadge),awayBadge:predictionUsableUrl(direct?e.strAwayTeamBadge:e.strHomeTeamBadge),leagueBadge:sameLeague?predictionUsableUrl(e.strLeagueBadge):"",country:sameLeague?e.strCountry:""});
    }
    const candidates=options.some(e=>e.sameLeague)?options.filter(e=>e.sameLeague):options;
    const one=key=>{const values=new Set(candidates.map(e=>e[key]).filter(Boolean));return values.size===1?[...values][0]:"";};
    predictionMergeBadges(data,Object.fromEntries(["homeBadge","awayBadge","leagueBadge","country"].map(k=>[k,one(k)])));
   }catch{}
   paint(data);
   await Promise.all(teams.map(async(name,i)=>{
    const key=i?"awayBadge":"homeBadge";if(data[key])return;
    const canonical=predictionClubKey(name,league);
    try{
     const payload=await predictionFetchJson(base+"searchteams.php?t="+encodeURIComponent(canonical));
     const matches=(Array.isArray(payload.teams)?payload.teams:[]).filter(t=>predictionClubKey(t.strTeam,league)===canonical&&(!data.country||!t.strCountry||predictionNameKey(t.strCountry)===predictionNameKey(data.country)));
     const urls=new Set(matches.map(t=>predictionUsableUrl(t.strBadge)).filter(Boolean));
     if(urls.size===1){data[key]=[...urls][0];paint(data);}
    }catch{}
   }));
  }
 }
 if(!data.leagueBadge){
  const leagueId=predictionLeagueId(league);
  if(leagueId)try{
   const payload=await predictionFetchJson(base+"lookupleague.php?id="+leagueId),row=payload.leagues?.[0]||payload.league?.[0];
   if(row){data.leagueBadge=predictionUsableUrl(row.strBadge||row.strLogo);data.country=data.country||row.strCountry||"";}
  }catch{}
 }
 return data;
}
function predictionBadgeForCard(p,card){
 const league=String(p.league||""),teams=predictionSplitTeams(p.match),day=sbPredLisbonDay(p.created_at||"");
 if(!teams&&!league)return;
 const key=[predictionLeagueKey(league),...(teams||[]).map(t=>predictionClubKey(t,league))].join("|"),allowDisk=!!teams&&!card.classList.contains("sb-member-pick");
 const meta={key,teams,league,day,allowDisk,repaired:false,data:{country:predictionCountryFromLeague(league)}};
 predictionCardMeta.set(card,meta);
 const cached=predictionGetCached(key,allowDisk);if(cached)predictionMergeBadges(meta.data,cached);
 predictionApplyBadges(card,meta.data);
 if(!cached)predictionEnqueueBadge(card,meta);else if(!predictionBadgeComplete(meta.data))predictionScheduleBadgeRetry(card,meta);
}
function predictionScheduleBadgeRetry(card,meta){
 if(meta.retryScheduled||!meta.teams)return;meta.retryScheduled=true;
 setTimeout(()=>{
  if(card.isConnected&&!predictionBadgeComplete(meta.data)&&navigator.onLine!==false&&!document.hidden)predictionEnqueueBadge(card,meta);
 },65000);
}
function predictionEnqueueBadge(card,meta){
 if(!card.isConnected)return;
 let job=predictionBadgeJobs.get(meta.key);
 if(job){job.cards.add(card);return;}
 job={...meta,cached:meta.data,cards:new Set([card])};predictionBadgeJobs.set(meta.key,job);predictionBadgeQueue.push(job);predictionProcessBadgeQueue();
}
function predictionProcessBadgeQueue(){
 while(predictionBadgeBusy<2&&predictionBadgeQueue.length){
  const job=predictionBadgeQueue.shift();
  if(![...job.cards].some(card=>card.isConnected)){predictionBadgeJobs.delete(job.key);continue;}
  predictionBadgeBusy++;
  const paint=data=>{for(const card of job.cards)if(card.isConnected){const meta=predictionCardMeta.get(card);if(meta){meta.data=predictionCleanData(data);predictionApplyBadges(card,meta.data);}}};
  predictionResolveBadges(job,paint).then(data=>{
   const resolved=predictionSaveCached(job.key,data,[...job.cards].some(card=>predictionCardMeta.get(card)?.allowDisk));paint(resolved);
   if(!predictionBadgeComplete(resolved))for(const card of job.cards){const meta=predictionCardMeta.get(card);if(meta&&card.isConnected)predictionScheduleBadgeRetry(card,meta);}
  }).catch(()=>{}).finally(()=>{
   predictionBadgeJobs.delete(job.key);predictionBadgeBusy--;
   for(const card of job.cards){const meta=predictionCardMeta.get(card);if(meta?.needsRepair&&card.isConnected){meta.needsRepair=false;predictionEnqueueBadge(card,meta);}}
   predictionProcessBadgeQueue();
  });
 }
}
function predictionCrestFailure(card,url){
 const meta=predictionCardMeta.get(card);if(!meta||!url)return;
 predictionFailedImages.set(url,Date.now()+120000);if(predictionFailedImages.size>100)predictionFailedImages.delete(predictionFailedImages.keys().next().value);
 for(const key of ["homeBadge","awayBadge","leagueBadge"])if(meta.data[key]===url)meta.data[key]="";
 predictionBadgeCache.delete(meta.key);if(meta.allowDisk)try{localStorage.removeItem(predictionBadgePrefix+meta.key);}catch{}
 if(meta.repaired||!card.isConnected)return;meta.repaired=true;
 if(predictionBadgeJobs.has(meta.key))meta.needsRepair=true;else predictionEnqueueBadge(card,meta);
}
function predictionMakeCrest(name,badge,card){
 const crest=document.createElement("span");crest.className="prediction-crest";crest.setAttribute("aria-hidden","true");
 const fallback=document.createElement("span");fallback.className="prediction-crest-fallback";fallback.textContent=String(name||"").split(/\s+/).filter(Boolean).slice(0,3).map(x=>x[0]).join("").toUpperCase()||"—";crest.append(fallback);
 predictionSetCrest(crest,badge,card);return crest;
}
function predictionSetCrest(crest,badge,card){
 const url=predictionUsableUrl(badge);if(crest.dataset.src===url)return;
 crest.dataset.src=url;crest.dataset.loaded="false";crest.querySelector("img")?.remove();
 if(!url)return;
 const img=document.createElement("img");img.alt="";img.loading="lazy";img.decoding="async";
 img.onload=()=>{if(crest.dataset.src===url)crest.dataset.loaded="true";};
 img.onerror=()=>{if(crest.dataset.src!==url)return;crest.dataset.loaded="false";crest.dataset.src="";img.remove();predictionCrestFailure(card,url);};
 crest.append(img);img.src=url;
}
function predictionApplyBadges(card,data){
 if(!card?.isConnected)return;
 const row=card.querySelector(".prediction-teams"),meta=predictionCardMeta.get(card);if(!meta)return;
 const nodes=row?[...row.querySelectorAll(".prediction-team")]:[];
 nodes.forEach((team,i)=>{
  const badge=i?data.awayBadge:data.homeBadge,existing=team.querySelector(".prediction-crest");
  if(existing)predictionSetCrest(existing,badge,card);else team.prepend(predictionMakeCrest(meta.teams[i],badge,card));
 });
 const league=card.querySelector(".league,.prediction-league-meta");
 if(league&&(data.leagueBadge||data.country)){
  if(!league.classList.contains("prediction-league-meta")){
   const name=document.createElement("span");name.className="prediction-league-name";name.textContent=league.textContent||"Competição";league.classList.remove("league");league.classList.add("prediction-league-meta");league.replaceChildren(name);
  }
  const url=predictionUsableUrl(data.leagueBadge),old=league.querySelector("img");
  if(url&&old?.getAttribute("src")!==url){old?.remove();const img=document.createElement("img");img.alt="";img.loading="lazy";img.decoding="async";img.onerror=()=>{img.remove();predictionCrestFailure(card,url);};img.src=url;league.prepend(img);}else if(!url)old?.remove();
  if(data.country&&!league.querySelector(".prediction-country")){
   const country=document.createElement("span");country.className="prediction-country";const flag=document.createElement("span");flag.className="prediction-country-flag";flag.textContent=predictionFlagEmoji(data.country);country.append(flag,document.createTextNode(data.country));league.append(country);
  }
 }
 if(meta.teams&&sbPredictionDialog?.open&&sbPredictionTrigger&&card.contains(sbPredictionTrigger))predictionPaintDetailTeams(card,meta.teams.join(" VS "));
}
const sbPredictionDialog=document.getElementById("sbPredictionDetail");
let sbPredictionTrigger=null;
const sbPd=id=>document.getElementById(id);
function predictionPaintDetailTeams(card,matchName){
 const host=sbPd("sbPredictionDetailMatch"),teamRow=card.querySelector(".prediction-teams");host.replaceChildren();
 const teams=teamRow?[...teamRow.querySelectorAll(".prediction-team")]:[];
 if(teams.length!==2){host.textContent=matchName;return;}
 const data=predictionCardMeta.get(card)?.data||{};
 teams.forEach((source,index)=>{
  if(index){const vs=document.createElement("span");vs.className="sb-pd-vs";vs.textContent="VS";host.append(vs);}
  const team=document.createElement("div");team.className="sb-pd-team";const name=document.createElement("strong");name.textContent=source.querySelector("b")?.textContent||source.textContent;
  team.append(predictionMakeCrest(name.textContent,index?data.awayBadge:data.homeBadge,card),name);host.append(team);
 });
}
function openPredictionDetail(p,card,trigger){
 if(!sbPredictionDialog)return;
 sbPredictionTrigger=trigger;
 sbPd("sbPredictionDetailTitle").textContent="Detalhes do prognóstico";
 sbPd("sbPredictionDetailLeague").textContent=p.league||"Competição não indicada";
 const modeLine=sbPd('sbPredictionDetailMode');modeLine.dataset.mode=sbPredictionMode(p);modeLine.textContent=sbPredictionModeText(p);
 const status=safeStatus(p.status),statusNode=sbPd("sbPredictionDetailStatus");statusNode.dataset.status=status;statusNode.textContent=status==="PENDING"?"● Pendente":status==="WON"?"✓ Ganha":"× Perdida";
 const stamp=sbPd("sbPredictionDetailDate"),date=new Date(p.created_at||"");stamp.hidden=!Number.isFinite(date.getTime());if(!stamp.hidden){stamp.dateTime=date.toISOString();stamp.textContent="Publicado em "+date.toLocaleDateString("pt-PT",{day:"2-digit",month:"long",year:"numeric"});}
 predictionPaintDetailTeams(card,p.match||"Jogo");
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
document.getElementById('sbPredDayLabel').textContent=sbPredPeriodLabel(sbPredDayMode,sbPredCurrentDay);
document.getElementById('sbPredListTitle').textContent=sbPredDayMode==='today'?'Prognósticos de hoje':sbPredDayMode==='week'?'Prognósticos dos últimos 7 dias':'Histórico de prognósticos';sbPredPaintDayCounts(allPredictions,'pred',sbPredCurrentDay);sbPredLatestPublication(allPredictions,'sbPredLastPublication');
const search=document.getElementById("predictionSearch");
const competition=document.getElementById("predictionCompetition");
const count=document.getElementById("predictionCount");
const term=predictionNameKey(search?.value||"");
const sort=document.getElementById("predictionSort"),more=document.getElementById("predictionMore");
const modeSelect=document.getElementById('predictionMode'),modeRows=dailyRows.filter(p=>modeSelect.value==='ALL'||sbPredictionMode(p)===modeSelect.value);sbPredictionModeTabs(document.getElementById('sbPredModeTabs'),dailyRows,modeSelect.value,mode=>{modeSelect.value=mode;renderPredictionCards();},sbPredHasLoaded);
const totals={ALL:modeRows.length,PENDING:0,WON:0,LOST:0};modeRows.forEach(p=>totals[safeStatus(p.status)]++);
document.querySelectorAll("[data-pred-count]").forEach(node=>node.textContent=String(totals[node.dataset.predCount]??0));
const marketFilter=document.getElementById("predictionMarket"),dateFilter=document.getElementById("predictionDate");
sbPredFillSelect(competition,sbPredUnique(dailyRows,sbPredLeague),"Todas as competições");sbPredFillSelect(marketFilter,sbPredUnique(dailyRows,sbPredMarket),"Todos os mercados");sbPredFillSelect(dateFilter,sbPredDates(dailyRows),"Todas as datas");
const selectedMode=document.getElementById('predictionMode').value||'ALL',selectedLeague=competition?.value||"ALL",selectedMarket=marketFilter.value||"ALL",selectedDate=dateFilter.value||"ALL";
const filtered=dailyRows.filter(p=>{
const statusMatches=activeFilter==="ALL"||safeStatus(p.status)===activeFilter;
const leagueMatches=(selectedLeague==="ALL"||sbPredLeague(p)===selectedLeague)&&(selectedMarket==="ALL"||sbPredMarket(p)===selectedMarket)&&(selectedDate==="ALL"||sbPredLisbonDay(p.created_at||"")===selectedDate);
const text=predictionNameKey([p.match,p.league,p.market,p.selection].filter(Boolean).join(" "));
return (selectedMode==='ALL'||sbPredictionMode(p)===selectedMode)&&statusMatches&&leagueMatches&&text.includes(term);
});
if(sort?.value==="oldest")filtered.reverse();
const start=append===true?predictionVisibleCount:0;if(start===0)grid.replaceChildren();
predictionVisibleCount=Math.min(filtered.length,start+PREDICTION_PAGE_SIZE);
if(more)more.hidden=predictionVisibleCount>=filtered.length;
const clear=document.getElementById("predictionClear"),activeCount=Number(selectedMode!=='ALL')+Number(selectedLeague!=="ALL")+Number(selectedMarket!=="ALL")+Number(selectedDate!=="ALL")+Number(sort?.value==="oldest");if(clear)clear.disabled=activeFilter==="ALL"&&!term&&!activeCount;const badge=document.getElementById("sbPredFiltersActive");badge.hidden=!activeCount;badge.textContent=activeCount+" "+(activeCount===1?"filtro ativo":"filtros ativos");
if(count)count.textContent=filtered.length?(predictionVisibleCount===filtered.length?filtered.length+" prognóstico"+(filtered.length===1?"":"s"):predictionVisibleCount+" de "+filtered.length+" prognósticos"):"0 prognósticos";
if(!filtered.length){grid.append(sbPredEmptyCard({filtered:dailyRows.length>0,mode:sbPredDayMode,allRows:allPredictions,today:sbPredCurrentDay,onNavigate:sbPredDayChange,loaded:sbPredHasLoaded}));return;}
filtered.slice(start,predictionVisibleCount).forEach(p=>{
const s=safeStatus(p.status),card=document.createElement("article");card.className="card sb-pred-card";card.dataset.status=s;card.dataset.predictionId=String(p.id??"");
const tag=document.createElement("span");tag.className="tag status-tag status-"+s.toLowerCase();tag.textContent=s==="PENDING"?"● Pendente":s==="WON"?"✓ Ganha":"× Perdida";const meta=document.createElement("div");meta.className="sb-pred-card-top";meta.append(tag);const date=new Date(p.created_at||"");if(Number.isFinite(date.getTime())){const stamp=document.createElement("time");stamp.dateTime=date.toISOString();stamp.textContent=date.toLocaleDateString("pt-PT",{timeZone:"Europe/Lisbon",day:"2-digit",month:"short",year:"numeric"});if(sbPredictionMode(p)==='LIVE')stamp.textContent+=' · '+date.toLocaleTimeString('pt-PT',{timeZone:'Europe/Lisbon',hour:'2-digit',minute:'2-digit'});stamp.title="Data e hora de publicação";meta.append(stamp);}
const match=document.createElement("h3");match.className="match";match.textContent=p.match||"Jogo";const teams=predictionSplitTeams(p.match);if(teams){match.classList.add("prediction-teams");match.replaceChildren();for(const [i,name] of teams.entries()){if(i){const versus=document.createElement("span");versus.className="prediction-vs";versus.textContent="VS";match.append(versus);}const team=document.createElement("span");team.className="prediction-team";const teamName=document.createElement("b");teamName.textContent=name;team.append(teamName);match.append(team);}}
const league=document.createElement("div");league.className="league";league.textContent=p.league||"Competição";
const market=document.createElement("span");market.className="prediction-market";market.textContent=p.market||"Mercado não indicado";
const pick=document.createElement("div");pick.className="pick";const selection=document.createElement("strong");selection.textContent=p.selection||"—";const pickCopy=document.createElement("div");pickCopy.className="sb-pred-pick-copy";pickCopy.append(market,selection);const odds=document.createElement("span");odds.className="odds";const oddLabel=document.createElement("small");oddLabel.textContent="ODD";const oddValue=document.createElement("b");oddValue.textContent=p.odds??"—";odds.append(oddLabel,oddValue);pick.append(pickCopy,odds);card.append(meta,sbPredictionModeLine(p),league,match,pick);
const actions=document.createElement("div");actions.className="prediction-comments";const detail=document.createElement("button");detail.type="button";detail.className="comments-toggle sb-pred-detail-action";detail.setAttribute("aria-haspopup","dialog");detail.setAttribute("aria-controls","sbPredictionDetail");const label=document.createElement("span");label.textContent="Detalhes e comentários";const arrow=document.createElement("b");arrow.textContent="→";arrow.setAttribute("aria-hidden","true");detail.append(label,arrow);actions.append(detail);card.append(actions);grid.append(card);predictionBadgeForCard(p,card);detail.addEventListener("click",()=>openPredictionDetail(p,card,detail));
});
}
document.querySelectorAll('[data-pred-day]').forEach(button=>button.addEventListener('click',()=>sbPredDayChange(button.dataset.predDay)));
document.getElementById('predictionMode')?.addEventListener('change',()=>renderPredictionCards());
document.getElementById("predictionSort")?.addEventListener("change",()=>renderPredictionCards());
document.getElementById("predictionMore")?.addEventListener("click",()=>renderPredictionCards(true));
document.getElementById("predictionClear")?.addEventListener("click",()=>{sbPredResetFilters();renderPredictionCards();});
document.getElementById("predictionSearch")?.addEventListener("input",renderPredictionCards);
document.getElementById("predictionCompetition")?.addEventListener("change",renderPredictionCards);document.getElementById("predictionMarket")?.addEventListener("change",renderPredictionCards);document.getElementById("predictionDate")?.addEventListener("change",renderPredictionCards);
document.querySelectorAll("#predictionFilters .filter-btn").forEach(button=>button.addEventListener("click",()=>{
activeFilter=button.dataset.filter;
document.querySelectorAll("#predictionFilters .filter-btn").forEach(b=>{const selected=b===button;b.classList.toggle("active",selected);b.setAttribute("aria-pressed",String(selected));});
renderPredictionCards();
}));
let publicStatsPeriod='all';
const sbPublicDayMs=86400000;
function sbPublicDayShift(day,offset){const date=new Date(day+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+offset);return date.toISOString().slice(0,10);}
function sbPublicPeriodRows(rows,period=publicStatsPeriod,today=sbPredLisbonDay()){
 if(period==='all')return rows;
 const start=sbPublicDayShift(today,1-Number(period));
 return rows.filter(p=>{const day=p.created_at?sbPredLisbonDay(p.created_at):'';return day&&day>=start&&day<=today;});
}
function sbPublicRangeText(rows,period=publicStatsPeriod,today=sbPredLisbonDay()){
 const dates=rows.map(p=>p.created_at?sbPredLisbonDay(p.created_at):'').filter(Boolean).sort();
 const start=period==='all'?dates[0]:sbPublicDayShift(today,1-Number(period)),end=period==='all'?dates.at(-1):today;
 const fmt=day=>new Date(day+'T12:00:00Z').toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'short',year:'numeric'});
 return start&&end?(start===end?fmt(start):fmt(start)+' – '+fmt(end)):'Todo o histórico · sem publicações';
}
function sbPublicSim(p){const stake=Number(p.stake_eur),odds=Number(p.odds),status=safeStatus(p.status);return ['WON','LOST'].includes(status)&&Number.isFinite(stake)&&stake>0&&Number.isFinite(odds)&&odds>=1?{stake,odds,profit:status==='WON'?stake*(odds-1):-stake}:null;}
const sbMoney=new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2});
const sbMoneyShort=new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR',maximumFractionDigits:1,minimumFractionDigits:0});
function sbSignedMoney(n,short=false){const normalized=Math.abs(n)<.005?0:n;return (normalized>0?'+':'')+(short?sbMoneyShort:sbMoney).format(normalized);}
function sbPublicBuckets(rows,period=publicStatsPeriod,today=sbPredLisbonDay()){
 const eligible=rows.map(p=>({p,sim:sbPublicSim(p),day:p.created_at?sbPredLisbonDay(p.created_at):''})).filter(x=>x.sim&&x.day);
 if(!eligible.length)return [];
 const dates=eligible.map(x=>x.day).sort(),start=period==='all'?dates[0]:sbPublicDayShift(today,1-Number(period)),end=period==='all'?dates.at(-1):today;
 const days=Math.max(1,Math.round((Date.parse(end+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/sbPublicDayMs)+1),count=Math.min(7,days);
 const buckets=Array.from({length:count},(_,i)=>({from:sbPublicDayShift(start,Math.floor(i*days/count)),to:sbPublicDayShift(start,Math.floor((i+1)*days/count)-1),profit:0,wins:0,losses:0,count:0}));
 for(const x of eligible){const b=buckets.find(b=>x.day>=b.from&&x.day<=b.to);if(!b)continue;b.profit+=x.sim.profit;b.count++;if(safeStatus(x.p.status)==='WON')b.wins++;else b.losses++;}
 return buckets;
}
function renderPublicStatsChart(rows){
 const host=document.getElementById('publicStatsChart');if(!host)return;host.replaceChildren();
 const buckets=sbPublicBuckets(rows);
 if(!buckets.length){host.append(sbResultNode('p','sb-insights-empty','Ainda não existem prognósticos concluídos com data, valor e odd válidos para apresentar o gráfico.'));host.style.removeProperty('--sb-bucket-count');return;}
 host.style.setProperty('--sb-bucket-count',String(buckets.length));
 const max=Math.max(1,...buckets.map(b=>Math.abs(b.profit))),fmt=day=>new Date(day+'T12:00:00Z').toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit'});
 for(const b of buckets){
  const item=sbResultNode('div','sb-signed-column');item.setAttribute('role','listitem');
  const range=fmt(b.from)+(b.from===b.to?'':'–'+fmt(b.to)),value=sbResultNode('strong','sb-signed-value'+(b.profit<0?' is-negative':''),sbSignedMoney(b.profit,true));
  const track=sbResultNode('div','sb-signed-track'),zero=sbResultNode('span','sb-signed-zero'),bar=sbResultNode('span','sb-signed-bar '+(b.profit<0?'is-negative':'is-positive'));
  track.setAttribute('aria-hidden','true');bar.style.height=(Math.abs(b.profit)/max*50)+'%';if(!b.count||Math.abs(b.profit)<.005)bar.hidden=true;track.append(zero,bar);
  const title=sbResultNode('span','sb-signed-date',range),meta=sbResultNode('small','sb-signed-count',b.count?b.wins+'G · '+b.losses+'P':'Sem dados');item.title=range+' · '+sbSignedMoney(b.profit)+' · '+b.wins+' ganhos, '+b.losses+' perdidos';item.append(value,track,title,meta);host.append(item);
 }
}
let sbStatsShowAll=false;
function sbRenderCompetitions(rows){
 const host=document.getElementById('sbStatsCompetitions'),more=document.getElementById('sbStatsMoreCompetitions');if(!host||!more)return;host.replaceChildren();
 const groups=new Map();
 for(const p of rows){const status=safeStatus(p.status);if(!['WON','LOST'].includes(status))continue;const league=(String(p.league||'').trim()||'Sem competição');const key=league;const entry=groups.get(key)||{league,won:0,lost:0,total:0};entry.total++;if(status==='WON')entry.won++;else entry.lost++;groups.set(key,entry);}
 const ranked=[...groups.values()].sort((a,b)=>b.total-a.total||a.league.localeCompare(b.league,'pt'));
 more.hidden=ranked.length<=6;more.textContent=sbStatsShowAll?'Mostrar menos competições':'Mostrar todas as competições';
 if(!ranked.length){host.append(sbResultNode('p','sb-insights-empty','Ainda não existem resultados concluídos neste período.'));return;}
 for(const g of ranked.slice(0,sbStatsShowAll?ranked.length:6)){
  const rate=Math.round(g.won/g.total*100),button=sbResultNode('button','sb-comp-row');button.type='button';button.setAttribute('aria-label',g.league+', '+g.total+' resultados, '+rate+'% de acerto. Consultar resultados');
  const label=sbResultNode('div','sb-comp-copy');label.append(sbResultNode('strong','',g.league),sbResultNode('small','',g.total+' '+(g.total===1?'resultado':'resultados')+' · '+g.won+' G · '+g.lost+' P'));
  const graphic=sbResultNode('div','sb-comp-graphic');const bar=sbResultNode('div','sb-comp-track'),fill=sbResultNode('span','sb-comp-wins');fill.style.width=rate+'%';bar.append(fill);graphic.append(bar,sbResultNode('b','',rate+'%'));
  button.append(label,graphic,sbResultNode('span','sb-comp-arrow','›'));button.addEventListener('click',()=>{sbResultsState.filter='ALL';sbResultsState.page=0;document.getElementById('sbResultsSearch').value='';document.getElementById('sbResultsSort').value='recent';sbResultsState.league=g.league;sbRenderResults();window.sbNavigateView?.('results');});host.append(button);
 }
}
function renderPublicStats(rows){
 const filtered=sbPublicPeriodRows(rows),settled=filtered.filter(p=>['WON','LOST'].includes(safeStatus(p.status))),won=settled.filter(p=>safeStatus(p.status)==='WON').length,lost=settled.length-won,simulations=settled.map(sbPublicSim).filter(Boolean);
 const totalStaked=simulations.reduce((sum,p)=>sum+p.stake,0),profit=simulations.reduce((sum,p)=>sum+p.profit,0),odds=settled.map(p=>Number(p.odds)).filter(n=>Number.isFinite(n)&&n>=1);
 const metrics={profitStat:simulations.length?sbSignedMoney(profit):'—',roiStat:totalStaked?(profit/totalStaked*100).toFixed(2).replace('.',',')+'%':'—',totalStat:String(filtered.length),settledStat:String(settled.length),rateStat:settled.length?Math.round(won/settled.length*100)+'%':'—',averageOddsStat:odds.length?(odds.reduce((a,b)=>a+b,0)/odds.length).toFixed(2).replace('.',','):'—',winsLossesStat:won+' / '+lost};
 for(const [id,value] of Object.entries(metrics))document.getElementById(id).textContent=value;
 document.getElementById('sbStatsPeriodLabel').textContent=sbPublicRangeText(filtered)+' · '+filtered.length+' '+(filtered.length===1?'publicação':'publicações');
 renderPublicStatsChart(filtered);sbRenderCompetitions(filtered);sbPaintPredictionModeReport("sbPublicModeReport",filtered);
 const excluded=settled.length-simulations.length,missingDates=settled.filter(p=>sbPublicSim(p)&&!sbPredLisbonDay(p.created_at||'')).length;
 document.getElementById('publicStatsNote').textContent='A taxa de acerto considera apenas resultados ganhos ou perdidos. O lucro e o ROI são simulações baseadas em valores e odds registados, não ganhos garantidos.'+(excluded?' '+excluded+' '+(excluded===1?'resultado excluído':'resultados excluídos')+' da simulação por falta de valor ou odd válida.':'')+(missingDates?' '+missingDates+' sem data válida, não representados no gráfico.':'');
}
function sbPublicSetPeriod(value){if(!['7','30','90','all'].includes(value))return;publicStatsPeriod=value;sbStatsShowAll=false;document.querySelectorAll('[data-public-period]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.publicPeriod===value)));sbResultsState.page=0;sbResultsState.league='';if(sbPredHasLoaded){renderPublicStats(allPredictions);sbRenderResults();sbRenderPendingResults(allPredictions);}}
document.querySelectorAll('[data-public-period]').forEach(button=>button.addEventListener('click',()=>sbPublicSetPeriod(button.dataset.publicPeriod)));
document.getElementById('sbStatsMoreCompetitions').addEventListener('click',()=>{sbStatsShowAll=!sbStatsShowAll;sbRenderCompetitions(sbPublicPeriodRows(allPredictions));});
const sbResultsState={rows:[],filter:'ALL',league:'',page:0,size:8,loaded:false};
function sbResultNode(tag,cls,value){
 const node=document.createElement(tag);if(cls)node.className=cls;if(value!==undefined)node.textContent=String(value);return node;
}
function sbRenderPendingResults(rows){
 const pending=sbPublicPeriodRows(rows).filter(p=>safeStatus(p.status)==='PENDING'),host=document.getElementById('sbResultsPendingList');
 document.getElementById('sbResultsPendingCount').textContent=String(pending.length);host.replaceChildren();
 if(!pending.length){host.append(sbResultNode('p','sb-r-pending-empty','Não há prognósticos pendentes.'));return;}
 pending.slice(0,3).forEach(p=>{
  const row=sbResultNode('button','sb-r-pending-row sb-result-detail-button'),copy=sbResultNode('div','sb-r-pending-copy'),data=sbResultNode('small','',p.league||'Competição');
  copy.append(data,sbResultNode('strong','',p.match||'Jogo'),sbPredictionModeLine(p));row.type='button';row.setAttribute('aria-haspopup','dialog');row.addEventListener('click',()=>openPredictionDetail(p,row,row));row.append(copy,sbResultNode('span','sb-r-pending-status','Pendente ›'));host.append(row);
 });
 if(pending.length>3)host.append(sbResultNode('p','sb-r-pending-more','+'+(pending.length-3)+' prognósticos a aguardar validação'));
}
function sbRenderResults(){
 const state=sbResultsState;if(!state.loaded)return;
 const periodRows=sbPublicPeriodRows(state.rows),total=periodRows.length,won=periodRows.filter(p=>safeStatus(p.status)==='WON').length,lost=total-won;
 const range=document.getElementById('sbResultsPeriodLabel');range.textContent=sbPublicRangeText(sbPublicPeriodRows(allPredictions));
 const league=document.getElementById('sbResultsLeague'),search=document.getElementById('sbResultsSearch'),sort=document.getElementById('sbResultsSort'),clear=document.getElementById('sbResultsClear'),nameOf=p=>String(p.league||'').trim()||'Sem competição';
 const names=[...new Set(periodRows.map(nameOf))].sort((a,b)=>a.localeCompare(b,'pt'));
 if([...league.options].slice(1).map(o=>o.value).join('|')!==names.join('|')){league.replaceChildren();let all=sbResultNode('option','','Todas');all.value='';league.append(all);for(const n of names){const opt=sbResultNode('option','',n);opt.value=n;league.append(opt);}}
 if(!names.includes(state.league))state.league='';league.value=state.league;
 const query=predictionNameKey(search.value),base=periodRows.filter(p=>(!state.league||nameOf(p)===state.league)&&predictionNameKey([p.match,p.league,p.market,p.selection].filter(Boolean).join(' ')).includes(query));
 const counts={ALL:base.length,WON:base.filter(p=>safeStatus(p.status)==='WON').length,LOST:base.filter(p=>safeStatus(p.status)==='LOST').length};
 document.querySelectorAll('[data-result-count]').forEach(n=>n.textContent=String(counts[n.dataset.resultCount]??0));document.querySelectorAll('#sbResultsFilters button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.resultFilter===state.filter)));
 clear.disabled=!query&&!state.league&&state.filter==='ALL'&&sort.value!=='oldest';
 for(const [id,value] of [['sbResultsTotal',total],['sbResultsWon',won],['sbResultsLost',lost],['sbResultsRate',total?Math.round(won/total*100)+'%':'—']])document.getElementById(id).textContent=String(value);
 document.getElementById('sbResultsRateNote').textContent=total?won+' de '+total+' ganhas':'Sem resultados validados';
 document.getElementById('sbResultsRing').style.setProperty('--sb-accuracy',total?100*won/total+'%':'0%');
 document.getElementById('sbResultsRing').classList.toggle('has-results',total>0);
 document.getElementById('sbResultsToolbar').hidden=false;
 const rows=base.filter(p=>state.filter==='ALL'||safeStatus(p.status)===state.filter).sort((a,b)=>(sort.value==='oldest'?1:-1)*String(a.created_at||'').localeCompare(String(b.created_at||''))),pages=Math.max(1,Math.ceil(rows.length/state.size));
 state.page=Math.max(0,Math.min(state.page,pages-1));
 const start=state.page*state.size,visible=rows.slice(start,start+state.size),footer=document.getElementById('sbResultsFooter');
 document.getElementById('sbResultsCount').textContent=rows.length?(start+1)+'–'+(start+visible.length)+' de '+rows.length:'0 resultados';
 resultsBody.replaceChildren();
 if(!visible.length){
  const empty=sbResultNode('div','sb-results-empty');empty.setAttribute('role','status');
  empty.append(sbResultNode('span','sb-results-empty-icon','—'),sbResultNode('strong','',total?'Sem resultados neste filtro':'Sem resultados neste período'),sbResultNode('p','',total?'Experimenta alterar a pesquisa ou os filtros.':'Escolhe outro período de publicação para consultar o histórico.'));resultsBody.append(empty);
 }else visible.forEach(p=>{
  const status=safeStatus(p.status),row=sbResultNode('article','sb-result-row');row.setAttribute('role','listitem');
  const match=sbResultNode('div','sb-result-match'),title=sbResultNode('button','sb-result-title',p.match||'Jogo'),meta=sbResultNode('small','',p.league||'Competição');const date=new Date(p.created_at||'');
  if(Number.isFinite(date.getTime())){const time=sbResultNode('time','',' · '+date.toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit',year:'numeric'}));time.dateTime=date.toISOString();time.title='Data de publicação';meta.append(time);}title.type='button';title.setAttribute('aria-haspopup','dialog');title.setAttribute('aria-label','Ver detalhes: '+(p.match||'Jogo'));title.addEventListener('click',()=>openPredictionDetail(p,row,title));match.append(title,meta);
  const pick=sbResultNode('div','sb-result-pick');pick.append(sbResultNode('small','',p.market||'Mercado'),sbResultNode('strong','',p.selection||'—'));
  const odd=sbResultNode('div','sb-result-odd');odd.append(sbResultNode('small','','Odd'),sbResultNode('strong','',p.odds??'—'));
  const badge=sbResultNode('span','sb-result-badge '+(status==='WON'?'sb-result-good':'sb-result-bad'),status==='WON'?'✓ Ganha':'× Perdida');
  if(sbPredictionMode(p)==='LIVE')match.append(sbPredictionModeLine(p));row.append(match,pick,odd,badge);resultsBody.append(row);
 });
 footer.hidden=pages<=1;document.getElementById('sbResultsPage').textContent='Página '+(state.page+1)+' de '+pages;document.getElementById('sbResultsPrev').disabled=state.page===0;document.getElementById('sbResultsNext').disabled=state.page>=pages-1;
}
document.querySelectorAll('#sbResultsFilters button').forEach(button=>button.addEventListener('click',()=>{
 sbResultsState.filter=button.dataset.resultFilter;sbResultsState.page=0;
 document.querySelectorAll('#sbResultsFilters button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));sbRenderResults();
}));
document.getElementById('sbResultsSearch').addEventListener('input',()=>{sbResultsState.page=0;sbRenderResults();});
document.getElementById('sbResultsLeague').addEventListener('change',event=>{sbResultsState.league=event.target.value;sbResultsState.page=0;sbRenderResults();});
document.getElementById('sbResultsSort').addEventListener('change',()=>{sbResultsState.page=0;sbRenderResults();});
document.getElementById('sbResultsClear').addEventListener('click',()=>{sbResultsState.filter='ALL';sbResultsState.league='';sbResultsState.page=0;document.getElementById('sbResultsSearch').value='';document.getElementById('sbResultsSort').value='recent';sbRenderResults();});
document.getElementById('sbResultsPrev').addEventListener('click',()=>{if(sbResultsState.page>0){sbResultsState.page--;sbRenderResults();}});
document.getElementById('sbResultsNext').addEventListener('click',()=>{sbResultsState.page++;sbRenderResults();});
let sbSharedPredictionHandled='',sbSharedPredictionPending='';
function sbSharedLinkFeedback(message,retry){
 let box=document.getElementById('sbSharedPredictionFeedback');
 if(!message){box?.remove();return;}
 if(!box){box=document.createElement('div');box.id='sbSharedPredictionFeedback';box.className='empty';box.setAttribute('role','status');grid.before(box);}
 box.replaceChildren(document.createTextNode(message));
 if(retry){const button=document.createElement('button');button.type='button';button.className='btn';button.textContent='Tentar novamente';button.addEventListener('click',()=>sbOpenSharedPrediction(allPredictions),{once:true});box.append(document.createElement('p'),button);}
}
async function sbOpenSharedPrediction(rows){
 if(document.documentElement.dataset.sbView!=="predictions")return;
 const id=new URLSearchParams(location.search).get("prediction");
 if(!id||sbSharedPredictionHandled===id||sbSharedPredictionPending===id)return;
 if(!/^[1-9]\d{0,14}$/.test(id)){sbSharedPredictionHandled=id;sbSharedLinkFeedback('Este link de prognóstico é inválido.');return;}
 const stillHere=()=>document.documentElement.dataset.sbView==="predictions"&&new URLSearchParams(location.search).get('prediction')===id;
 sbSharedPredictionPending=id;
 try{
  let p=rows.find(p=>String(p.id)===id);
  if(!p){
   // A historic Telegram link may be outside the default list limit. Fetch
   // just that public record; never query VIP or alter the statistics dataset.
   sbSharedLinkFeedback('A procurar o prognóstico partilhado…');
   const u=new URL('/rest/v1/predictions',SUPABASE_URL);u.searchParams.set('select','*');u.searchParams.set('id','eq.'+id);u.searchParams.set('limit','1');
   const response=await fetch(u.href,{cache:'no-store',signal:AbortSignal.timeout(12000),headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`}});
   if(!response.ok)throw Error('Prognóstico indisponível');
   const matches=await response.json();if(!Array.isArray(matches))throw Error('Resposta inválida');p=matches.find(row=>String(row.id)===id);
  }
  if(!stillHere())return;
  if(!p){sbSharedPredictionHandled=id;sbSharedLinkFeedback('Este prognóstico já não está disponível. Consulta as restantes publicações abaixo.');return;}
  sbSharedPredictionHandled=id;sbSharedLinkFeedback('');
  if(rows.some(row=>String(row.id)===id)){
   const published=sbPredLisbonDay(p.created_at||"");sbPredDayMode=published===sbPredCurrentDay?"today":"archive";sbPredResetFilters();
   document.getElementById("predictionSearch").value=p.match||"";renderPredictionCards();
  }
  const card=[...grid.querySelectorAll("[data-prediction-id]")].find(node=>node.dataset.predictionId===id),button=card?.querySelector(".sb-pred-detail-action");openPredictionDetail(p,card||document.createElement("article"),button||null);
 }catch{if(stillHere())sbSharedLinkFeedback('Não foi possível carregar o prognóstico partilhado. ',true);}
 finally{if(sbSharedPredictionPending===id)sbSharedPredictionPending='';}
}
async function loadPredictions(){
if(sbPredLoading)return;sbPredLoading=true;sbPredLastFetch=Date.now();
try{
const response=await fetch(`${SUPABASE_URL}/rest/v1/predictions?select=*&order=created_at.desc`,{cache:'no-store',signal:AbortSignal.timeout(12000),headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`}});
if(!response.ok)throw new Error('HTTP '+response.status);
const rows=await response.json();if(!Array.isArray(rows))throw new Error('Resposta inválida');
const signature=JSON.stringify(rows),changed=!sbPredHasLoaded||signature!==sbPredSignature;
sbPredHasLoaded=true;sbPredSignature=signature;allPredictions=rows;
const dayChanged=sbPredUpdateDay();
if(!changed){if(dayChanged){renderPublicStats(rows);sbRenderResults();sbRenderPendingResults(rows);}sbOpenSharedPrediction(rows);return;}
if(!dayChanged)renderPredictionCards();renderPublicStats(rows);
sbResultsState.rows=rows.filter(p=>['WON','LOST'].includes(safeStatus(p.status)));sbResultsState.loaded=true;sbRenderResults();sbRenderPendingResults(rows);sbOpenSharedPrediction(rows);
}catch(error){console.error(error);if(sbPredHasLoaded)return;document.getElementById("predictionCount").textContent="Dados indisponíveis";document.getElementById("predictionMore").hidden=true;grid.innerHTML='<div class="empty">Não foi possível carregar os prognósticos. Tenta atualizar a página.</div>';sbResultsState.loaded=false;document.getElementById('sbStatsPeriodLabel').textContent='Estatísticas temporariamente indisponíveis';document.getElementById('publicStatsChart').replaceChildren(sbResultNode('p','sb-insights-empty','Não foi possível carregar os dados. Tenta novamente mais tarde.'));document.getElementById('sbStatsCompetitions').replaceChildren(sbResultNode('p','sb-insights-empty','Dados indisponíveis.'));document.getElementById('sbPublicModeReport')?.replaceChildren(sbResultNode('p','sb-insights-empty','Dados indisponíveis.'));document.getElementById('sbResultsCount').textContent='Indisponível';resultsBody.replaceChildren(sbResultNode('div','sb-results-empty','Não foi possível carregar os resultados. Tenta atualizar a página.'));document.getElementById('sbResultsFooter').hidden=true;document.getElementById('sbResultsPendingCount').textContent='—';document.getElementById('sbResultsPendingList').replaceChildren(sbResultNode('p','sb-r-pending-empty','Dados indisponíveis.'));}finally{sbPredLoading=false;}
}
function sbPredAutoRefresh(){const changed=sbPredUpdateDay();if(changed&&sbPredHasLoaded){renderPublicStats(allPredictions);sbRenderResults();sbRenderPendingResults(allPredictions);}const viewed=['predictions','results','stats'].includes(document.documentElement.dataset.sbView);if(!document.hidden&&viewed&&(changed||Date.now()-sbPredLastFetch>=60000||(!sbPredHasLoaded&&sbPredLastFetch===0)))loadPredictions();sbVipDayAutoRefresh();}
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

