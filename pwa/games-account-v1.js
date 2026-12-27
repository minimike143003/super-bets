
(function(){
 const $=id=>document.getElementById(id);
 let db=null,user=null,rows=[];
 const say=message=>{const el=$('vipMessage');if(el)el.textContent=message||'';};
 function guest(){
  user=null;
  $('vipLoggedOut').style.display='block';$('vipLoggedIn').style.display='none';
  $('vipStatus').textContent='';$('navUserLabel').textContent='Entrar / Perfil';
  $('userMenuTitle').textContent='A tua conta SUPER BETS';
  $('userMenuSubtitle').textContent='Inicia sessão ou cria o teu perfil';
  $('navUserAvatar').style.display='none';
  loadNotifications();
 }
 async function refreshStatus(){
  const status=$('vipStatus'),button=$('vipRequestButton');
  button.disabled=true;button.style.display='none';status.textContent='A verificar o teu acesso...';
  try{
   const {data:banned,error:banError}=await db.rpc('is_user_vip_banned',{p_user_id:user.id});
   if(banError)throw banError;
   if(banned){status.textContent='O teu acesso à comunidade foi bloqueado pela administração.';return;}
   const {data:member,error:memberError}=await db.from('vip_members').select('user_id').eq('user_id',user.id).maybeSingle();
   if(memberError)throw memberError;
   if(member){status.textContent='✓ Acesso VIP aprovado. Bem-vindo!';return;}
   const {data:requests,error}=await db.from('vip_requests').select('status,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(1);
   if(error)throw error;
   const latest=requests&&requests[0];
   if(latest&&latest.status==='PENDING'){status.textContent='O teu pedido está pendente de aprovação.';return;}
   if(latest&&latest.status==='REJECTED')status.textContent='O pedido anterior foi recusado. Podes voltar a pedir acesso.';
   else status.textContent='Ainda não pediste acesso VIP.';
   button.style.display='inline-flex';button.disabled=false;
  }catch(error){status.textContent='Não foi possível verificar o acesso: '+error.message;}
 }
 async function showUser(next){
  user=next;
  $('vipLoggedOut').style.display='none';$('vipLoggedIn').style.display='block';
  $('vipAccount').textContent='Sessão iniciada: '+(next.email||'');
  $('navUserLabel').textContent=next.email?next.email.split('@')[0]:'A minha conta';
  $('userMenuTitle').textContent=$('navUserLabel').textContent;
  $('userMenuSubtitle').textContent=next.email||'Conta SUPER BETS';
  try{
   const {data}=await db.from('profiles').select('username,display_name,avatar_url').eq('user_id',next.id).maybeSingle();
   if(data){
    const display=data.display_name||data.username||$('navUserLabel').textContent;
    $('navUserLabel').textContent=display;$('userMenuTitle').textContent=display;
    $('userMenuSubtitle').textContent=data.username?'@'+data.username:(next.email||'Conta SUPER BETS');
    if(data.avatar_url){$('navUserAvatar').src=data.avatar_url;$('navUserAvatar').style.display='block';}
   }
  }catch(e){}
  await loadNotifications();await refreshStatus();
 }
 window.toggleNotifications=function(){
  const panel=$('notificationPanel'),trigger=$('notificationTrigger');
  const opening=panel.style.display==='none';
  panel.style.display=opening?'block':'none';trigger.setAttribute('aria-expanded',String(opening));
  if(opening)loadNotifications();
 };
 window.toggleUserMenu=function(){
  const panel=$('userMenuPanel'),trigger=$('userMenuTrigger');
  const opening=panel.style.display==='none';
  panel.style.display=opening?'block':'none';trigger.setAttribute('aria-expanded',String(opening));
 };
 window.vipSignUp=async function(){
  const email=$('vipEmail').value.trim(),password=$('vipPassword').value;
  if(!email||password.length<6){say('Introduz um email válido e uma palavra-passe com pelo menos 6 caracteres.');return;}
  say('A criar conta...');
  const {data,error}=await db.auth.signUp({email,password});
  if(error){say(error.message);return;}
  if(data.session){await showUser(data.user);say('Conta criada. Já podes pedir acesso VIP.');}
  else say('Conta criada! Confirma o teu email e depois inicia sessão aqui.');
 };
 window.vipSignIn=async function(){
  const email=$('vipEmail').value.trim(),password=$('vipPassword').value;
  if(!email||!password){say('Introduz o email e a palavra-passe.');return;}
  say('A iniciar sessão...');
  const {data,error}=await db.auth.signInWithPassword({email,password});
  if(error){say(error.message);return;}await showUser(data.user);say('Sessão iniciada.');
 };
 window.vipResetPassword=async function(){
  const email=$('vipEmail').value.trim();if(!email){say('Escreve primeiro o teu email para receberes o link de recuperação.');return;}
  say('A enviar email de recuperação...');
  const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+'/profile.html'});
  say(error?'Não foi possível enviar: '+error.message:'Email enviado! Abre a mensagem e segue o link para criares uma nova palavra-passe.');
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
 async function loadNotifications(){
  const list=$('notificationsList'),count=$('notificationCount');
  if(!user){list.innerHTML='<div class="notification-empty">Inicia sessão para veres as tuas notificações.</div>';count.style.display='none';return;}
  list.innerHTML='<div class="notification-empty">A carregar...</div>';
  const {data,error}=await db.from('notifications').select('id,type,title,message,created_at,read_at,prediction_id').eq('user_id',user.id).order('created_at',{ascending:false}).limit(30);
  if(error){list.textContent='Não foi possível carregar: '+error.message;return;}
  rows=data||[];const unread=rows.filter(n=>!n.read_at).length;
  count.textContent=unread>9?'9+':String(unread);count.style.display=unread?'grid':'none';list.replaceChildren();
  if(!rows.length){const empty=document.createElement('div');empty.className='notification-empty';empty.textContent='Ainda não tens notificações.';list.append(empty);return;}
  rows.forEach(n=>{
   const item=document.createElement('div');item.className='notification-item'+(n.read_at?'':' unread');
   const title=document.createElement('strong');title.textContent=n.title||'Notificação';
   const message=document.createElement('div');message.textContent=n.message||'';
   const date=document.createElement('small');date.textContent=n.created_at?new Date(n.created_at).toLocaleString('pt-PT'):'';
   item.append(title,message,date);item.style.cursor='pointer';item.addEventListener('click',async()=>{
    if(!n.read_at){const result=await db.from('notifications').update({read_at:new Date().toISOString()}).eq('id',n.id);if(result.error){console.error(result.error);return;}}
    window.location.href='profile.html';
   });list.append(item);
  });
 }
 window.markAllNotificationsRead=async function(){
  if(!user)return;
  const {error}=await db.from('notifications').update({read_at:new Date().toISOString()}).eq('user_id',user.id).is('read_at',null);
  if(error){say('Não foi possível atualizar notificações: '+error.message);return;}
  await loadNotifications();
 };
 document.addEventListener('click',event=>{
  if(!event.target.closest('header .notification-wrap')){$('notificationPanel').style.display='none';$('notificationTrigger').setAttribute('aria-expanded','false');}
  if(!event.target.closest('header .user-menu-wrap')){$('userMenuPanel').style.display='none';$('userMenuTrigger').setAttribute('aria-expanded','false');}
 });
 document.addEventListener('keydown',event=>{if(event.key==='Escape'){
  $('notificationPanel').style.display='none';$('userMenuPanel').style.display='none';
  $('notificationTrigger').setAttribute('aria-expanded','false');$('userMenuTrigger').setAttribute('aria-expanded','false');
 }});
 async function init(){
  if(!window.supabase||typeof SUPABASE_URL==='undefined'||typeof SUPABASE_ANON_KEY==='undefined'){say('A ligação à conta não está configurada.');return;}
  db=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
  const {data,error}=await db.auth.getSession();
  if(error){say('Não foi possível verificar a sessão: '+error.message);guest();return;}
  if(data.session)await showUser(data.session.user);else guest();
  db.auth.onAuthStateChange((_event,session)=>{if(session)showUser(session.user);else guest();});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
