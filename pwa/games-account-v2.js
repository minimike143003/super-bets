
(function(){
 const $=id=>document.getElementById(id);
 let db=null,user=null,rows=[],profileRevision=0,statusRevision=0,statusPending=null;
 const say=message=>{const el=$('vipMessage');if(el)el.textContent=message||'';};
 function guest(){
  user=null;profileRevision++;statusRevision++;statusPending=null;
  $('vipLoggedOut').style.display='block';$('vipLoggedIn').style.display='none';
  $('vipStatus').textContent='';$('navUserLabel').textContent='Entrar / Perfil';
  $('userMenuTitle').textContent='A tua conta SUPER BETS';
  $('userMenuSubtitle').textContent='Inicia sessão ou cria o teu perfil';
  $('navUserAvatar').style.display='none';$('navUserAvatar').removeAttribute('src');
  $('vipRequestButton').disabled=true;$('vipRequestButton').style.display='none';
  loadNotifications();
 }
 function refreshStatus(){
  if(!user)return Promise.resolve();
  if(statusPending)return statusPending;
  const id=user.id,revision=++statusRevision,active=()=>user?.id===id&&revision===statusRevision;
  const work=verifyStatus(id,active);
  statusPending=work;
  work.finally(()=>{if(statusPending===work)statusPending=null;});
  return work;
 }
 async function verifyStatus(id,active){
  const status=$('vipStatus'),button=$('vipRequestButton');
  button.disabled=true;button.style.display='none';status.textContent='A verificar o teu acesso...';
  try{
   const {data:banned,error:banError}=await db.rpc('is_user_vip_banned',{p_user_id:id});
   if(!active())return;if(banError)throw banError;
   if(banned){status.textContent='O teu acesso à comunidade foi bloqueado pela administração.';return;}
   const {data:member,error:memberError}=await db.from('vip_members').select('user_id').eq('user_id',id).maybeSingle();
   if(!active())return;if(memberError)throw memberError;
   if(member){status.textContent='✓ Acesso VIP aprovado. Bem-vindo!';return;}
   const {data:requests,error}=await db.from('vip_requests').select('status,created_at').eq('user_id',id).order('created_at',{ascending:false}).limit(1);
   if(!active())return;if(error)throw error;
   const latest=requests&&requests[0];
   if(latest&&latest.status==='PENDING'){status.textContent='O teu pedido está pendente de aprovação.';return;}
   if(latest&&latest.status==='REJECTED')status.textContent='O pedido anterior foi recusado. Podes voltar a pedir acesso.';
   else status.textContent='Ainda não pediste acesso VIP.';
   button.style.display='inline-flex';button.disabled=false;
  }catch(error){if(active())status.textContent='Não foi possível verificar o acesso: '+error.message;}
 }
 async function showUser(next){
  // getSession and Supabase's INITIAL_SESSION can report the same user.
  // Never start the profile/status work twice, or let an old request repaint a new session.
  if(user?.id===next.id)return;
  user=next;const revision=++profileRevision;statusRevision++;statusPending=null;
  window.SBNotifications?.setAccount(db,user);
  $('vipStatus').textContent='';$('vipRequestButton').disabled=true;$('vipRequestButton').style.display='none';
  $('navUserAvatar').style.display='none';$('navUserAvatar').removeAttribute('src');
  $('vipLoggedOut').style.display='none';$('vipLoggedIn').style.display='block';
  $('vipAccount').textContent='Sessão iniciada: '+(next.email||'');
  $('navUserLabel').textContent=next.email?next.email.split('@')[0]:'A minha conta';
  $('userMenuTitle').textContent=$('navUserLabel').textContent;
  $('userMenuSubtitle').textContent=next.email||'Conta SUPER BETS';
  try{
   const {data}=await db.from('profiles').select('username,display_name,avatar_url').eq('user_id',next.id).maybeSingle();
   if(revision!==profileRevision||user?.id!==next.id)return;
   if(data){
    const display=data.display_name||data.username||$('navUserLabel').textContent;
    $('navUserLabel').textContent=display;$('userMenuTitle').textContent=display;
    $('userMenuSubtitle').textContent=data.username?'@'+data.username:(next.email||'Conta SUPER BETS');
    if(data.avatar_url){$('navUserAvatar').src=data.avatar_url;$('navUserAvatar').style.display='block';}
   }
  }catch(e){}
  if(revision===profileRevision&&user?.id===next.id&&$('userMenuTrigger').getAttribute('aria-expanded')==='true')refreshStatus();
 }
 window.toggleNotifications=()=>window.SBNotifications?.toggle();
 window.toggleUserMenu=function(){
  const panel=$('userMenuPanel'),trigger=$('userMenuTrigger');
  const opening=panel.style.display==='none';
  panel.style.display=opening?'block':'none';trigger.setAttribute('aria-expanded',String(opening));if(opening&&user)refreshStatus();
 };
 window.vipSignUp=async function(){
  const email=$('vipEmail').value.trim(),password=$('vipPassword').value;
  if(!window.SBAccountPassword.validEmail(email)||!window.SBAccountPassword.valid(password)){say('Introduz um email válido e uma palavra-passe com pelo menos 12 caracteres.');return;}
  say('A criar conta...');
  const {data,error}=await window.SBAccountPassword.call(db.auth,"signup",email,password,window.location.origin);
  if(error){say(error.message);return;}
  if(data.session){await showUser(data.user);say('Conta criada. Já podes pedir acesso VIP.');}
  else say(window.SBAccountPassword.signupMessage);
 };
 window.vipSignIn=async function(){
  const email=$('vipEmail').value.trim(),password=$('vipPassword').value;
  if(!window.SBAccountPassword.validEmail(email)||!password){say('Introduz o email e a palavra-passe.');return;}
  say('A iniciar sessão...');
  const {data,error}=await window.SBAccountPassword.call(db.auth,"signin",email,password,window.location.origin);
  if(error){say(error.message);return;}await showUser(data.user);say('Sessão iniciada.');
 };
 window.vipResetPassword=async function(){
  const email=$('vipEmail').value.trim();if(!window.SBAccountPassword.validEmail(email)){say('Escreve primeiro um email válido para receberes o link de recuperação.');return;}
  say('A enviar email de recuperação...');
  const {error}=await window.SBAccountPassword.call(db.auth,"recovery",email,"",window.location.origin);
  say(error?'Não foi possível enviar: '+error.message:window.SBAccountPassword.recoveryMessage);
 };
 window.vipSignOut=async function(){const {error}=await db.auth.signOut();if(error){say(error.message);return;}guest();say('Sessão terminada.');};
 window.requestVip=async function(){
  const button=$('vipRequestButton');button.disabled=true;say('A enviar pedido...');
  try{
   const {data:{user:current},error:authError}=await db.auth.getUser();if(authError)throw authError;if(!current)throw new Error('Inicia sessão primeiro.');
   const {data:banned,error:banError}=await db.rpc('is_user_vip_banned',{p_user_id:current.id});if(banError)throw banError;if(banned)throw new Error('A administração bloqueou o teu acesso à comunidade VIP.');
   const {error}=await db.from('vip_requests').insert({user_id:current.id,status:'PENDING'});if(error)throw error;
   say('✓ Pedido enviado! A administração vai analisar o teu acesso.');await refreshStatus();
  }catch(error){say('Não foi possível enviar o pedido: '+error.message);button.disabled=false;}
 };
 async function loadNotifications(){window.SBNotifications?.setAccount(db,user);}
 window.markAllNotificationsRead=()=>window.SBNotifications?.markAll();
 document.addEventListener('click',event=>{if(!event.target.closest('header .user-menu-wrap')){ $('userMenuPanel').style.display='none'; $('userMenuTrigger').setAttribute('aria-expanded','false'); }});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'){ $('userMenuPanel').style.display='none'; $('userMenuTrigger').setAttribute('aria-expanded','false'); }});
 async function init(){
  if(!window.supabase||typeof SUPABASE_URL==='undefined'||typeof SUPABASE_ANON_KEY==='undefined'){say('A ligação à conta não está configurada.');return;}
  db=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
  window.SBAccountPassword.bind(db.auth,(message,signedOut)=>{if(signedOut)guest();say(message);$('userMenuPanel').style.display='block';$('userMenuTrigger').setAttribute('aria-expanded','true');});
  const {data,error}=await db.auth.getSession();
  if(error){say('Não foi possível verificar a sessão: '+error.message);guest();return;}
  if(data.session)await showUser(data.session.user);else guest();
  db.auth.onAuthStateChange((_event,session)=>{if(session)showUser(session.user);else guest();});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

