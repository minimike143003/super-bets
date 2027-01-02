/* Password entry is local to the account UI; never send it to a third-party checker. */
(()=>{
 'use strict';
 const minimum=12;
 const valid=password=>typeof password==='string'&&Array.from(password).length>=minimum;
 const validEmail=email=>typeof email==="string"&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
 const requests=new WeakSet();
 const recoveryMessage="Se existir uma conta para este email, receberás um link de recuperação. Verifica também o spam.";
 const signupMessage="Se for necessário confirmar o endereço, receberás uma mensagem. Verifica também o spam antes de iniciares sessão.";
 async function call(auth,mode,email,password,origin){
  if(!validEmail(email))return {error:{message:"Introduz um endereço de email válido."}};
  if(mode==="signup"&&!valid(password))return {error:{message:"Usa pelo menos 12 caracteres na nova palavra-passe."}};
  if(mode==="signin"&&!password)return {error:{message:"Preenche a palavra-passe."}};
  if(!["signup","signin","recovery"].includes(mode)||!auth)return {error:{message:"Pedido inválido."}};
  if(requests.has(auth))return {error:{message:"Aguarda que o pedido anterior termine."}};
  requests.add(auth);
  try{
   const redirectTo=new URL("/profile.html",origin).href;
   const reply=mode==="signup"?await auth.signUp({email,password,options:{emailRedirectTo:redirectTo}}):mode==="signin"?await auth.signInWithPassword({email,password}):await auth.resetPasswordForEmail(email,{redirectTo});
   if(reply?.error){
    const code=reply.error.code||"",status=reply.error.status;
    if(status===429||/rate_limit|over_email_send_rate_limit/.test(code))return {error:{message:"Demasiados pedidos. Aguarda alguns minutos antes de tentar novamente."}};
    if(mode==="signin")return {error:{message:"Não foi possível iniciar sessão. Confirma o email e a palavra-passe ou recupera o acesso."}};
    if(mode==="recovery")return {error:{message:"Não foi possível concluir o pedido de recuperação. Tenta novamente mais tarde."}};
    return {error:{message:"Não foi possível criar conta. Verifica os dados ou tenta iniciar sessão."}};
   }
   return reply||{error:{message:"Não foi possível confirmar o pedido."}};
  }catch{return {error:{message:"Serviço de conta temporariamente indisponível. Tenta novamente."}};}
  finally{requests.delete(auth);}
 }

 const initial=new URLSearchParams(location.hash.slice(1));
 const recoveryLink=initial.get('type')==='recovery';
 let initialToken=recoveryLink?initial.get('access_token'):null;
 initial.delete('access_token');initial.delete('refresh_token');
 const node=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
 function bind(auth,notify){
  if(!auth)return;
  let active=false,finished=false;
  const report=(message,signedOut=false)=>{if(typeof notify==='function')notify(message,signedOut);};
  function open(session){
   if(active||finished||!session?.user?.id)return;
   active=true;initialToken=null;
   const owner=session.user.id;
   const dialog=node('dialog');dialog.className='sb-password-recovery';dialog.setAttribute('aria-labelledby','sbRecoveryTitle');
   const form=node('form'),title=node('h2','Nova palavra-passe'),description=node('p','Escolhe uma palavra-passe única com pelo menos 12 caracteres.');
   title.id='sbRecoveryTitle';
   const label=node('label','Nova palavra-passe');label.htmlFor='sbRecoveryPassword';
   const password=node('input');password.id='sbRecoveryPassword';password.type='password';password.autocomplete='new-password';password.required=true;
   const confirmationLabel=node('label','Confirmar palavra-passe');confirmationLabel.htmlFor='sbRecoveryConfirm';
   const confirmation=node('input');confirmation.id='sbRecoveryConfirm';confirmation.type='password';confirmation.autocomplete='new-password';confirmation.required=true;
   const status=node('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
   const submit=node('button','Guardar palavra-passe');submit.type='submit';
   const cancel=node('button','Cancelar e terminar sessão');cancel.type='button';
   let busy=false,updated=false;
   const lock=value=>{busy=value;password.disabled=confirmation.disabled=submit.disabled=cancel.disabled=value;};
   const close=message=>{
    finished=true;active=false;password.value=confirmation.value='';
    if(typeof dialog.close==='function'&&dialog.open)dialog.close();
    dialog.remove();report(message,true);
   };
   async function endSession(message){
    try{
     const result=await auth.signOut({scope:'local'});
     if(result.error)throw result.error;
     close(message);
    }catch{
     status.textContent='Não foi possível terminar a sessão. Tenta novamente.';
     lock(false);password.disabled=confirmation.disabled=submit.disabled=updated;
    }
   }
   form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||updated)return;
    const secret=password.value;
    if(!valid(secret)){status.textContent='Usa pelo menos 12 caracteres.';password.focus();return;}
    if(secret!==confirmation.value){status.textContent='As palavras-passe não coincidem.';confirmation.focus();return;}
    lock(true);status.textContent='A guardar…';
    try{
     const current=await auth.getSession();
     if(current.error||current.data?.session?.user?.id!==owner){status.textContent='A sessão de recuperação terminou. Pede um novo link.';lock(false);return;}
     const result=await auth.updateUser({password:secret});
     if(result.error)throw result.error;
     updated=true;password.value=confirmation.value='';
     await endSession('Palavra-passe alterada. Já podes iniciar sessão novamente.');
    }catch{status.textContent='Não foi possível alterar a palavra-passe. Tenta novamente ou pede um novo link.';lock(false);}
   });
   cancel.addEventListener('click',()=>{if(!busy){lock(true);password.value=confirmation.value='';endSession(updated?'Palavra-passe alterada. Já podes iniciar sessão novamente.':'Recuperação cancelada. Podes pedir outro link.');}});
   dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)cancel.click();});
   form.append(title,description,label,password,confirmationLabel,confirmation,status,submit,cancel);dialog.append(form);document.body.append(dialog);
   if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
   password.focus();
  }
  // The Supabase client may consume the hash while initialising. Capture it above
  // and accept only a matching recovery-session token, or its trusted recovery event.
  auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY')setTimeout(()=>open(session),0);});
  if(recoveryLink)auth.getSession().then(result=>{
   const session=result.data?.session,token=initialToken;initialToken=null;
   if(!result.error&&token&&session?.access_token===token)open(session);
   else if(!active)setTimeout(()=>{if(!active&&!finished)report('Se o link expirou, pede uma nova recuperação de palavra-passe.');},100);
  }).catch(()=>report('Não foi possível verificar o link. Pede uma nova recuperação.'));
 }
 window.SBAccountPassword=Object.freeze({minimum,valid,validEmail,call,recoveryMessage,signupMessage,bind});
})();
