/* Recovery and signup validation use synthetic sessions only, no real accounts. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('pwa/account-password-v1.js','utf8');
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.handlers={};this.attributes={};this.value='';this.disabled=false;this.open=false;this.textContent='';}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node)}}
 setAttribute(k,v){this.attributes[k]=v;if(k==='open')this.open=true}
 addEventListener(k,f){this.handlers[k]=f}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this)}
 focus(){this.focused=true}
 showModal(){this.open=true}
 close(){this.open=false}
 click(){if(!this.disabled)return this.handlers.click?.({preventDefault(){}})}
}
const tick=()=>new Promise(r=>setTimeout(r,5));
function setup(hash,session,{updateError=false,signOutError=false}={}){
 const window={},document={body:new Element('body'),createElement:t=>new Element(t)},sent=[],messages=[],current={session,updateError,signOutError};
 const auth={
  async getSession(){return {data:{session:current.session}}},
  onAuthStateChange(cb){this.event=cb;return {data:{subscription:{unsubscribe(){}}}}},
  async updateUser(data){sent.push(['update',data.password]);return {error:current.updateError?Error('test'):null}},
  async signOut(options){sent.push(['signout',options.scope]);if(!current.signOutError)current.session=null;return {error:current.signOutError?Error('test'):null}}
 };
 vm.runInNewContext(source,{window,document,location:{hash},URL,URLSearchParams,setTimeout});
 const api=window.SBAccountPassword;api.bind(auth,(message,signedOut)=>messages.push([message,signedOut]));
 const get=()=>{const dialog=document.body.children[0],form=dialog?.children[0];return {dialog,form,password:form?.children[3],confirmation:form?.children[5],status:form?.children[6],submit:form?.children[7],cancel:form?.children[8]}};
 return {api,auth,sent,messages,current,get};
}
const session={access_token:'synthetic-recovery-token',user:{id:'test-user'}};
const hash='#type=recovery&access_token=synthetic-recovery-token&refresh_token=synthetic';
(async()=>{
 let s=setup('',null);assert(!s.api.valid('short'));assert(s.api.valid('twelve-chars'));assert(s.api.valid('ABCDEFGHIJ💜🤍'));assert(!s.api.valid('ABCDEFGHIJ💜'));await tick();assert(!s.get().dialog);
 // A forged recovery hash cannot open a reset form for an unrelated active session.
 s=setup('#type=recovery&access_token=not-the-session',session);await tick();assert(!s.get().dialog);assert.equal(s.sent.length,0);
 s=setup(hash,session);await tick();let ui=s.get();assert(ui.dialog.open);assert.equal(ui.password.type,'password');assert.equal(ui.confirmation.type,'password');assert.equal(ui.password.autocomplete,'new-password');
 s.auth.event('PASSWORD_RECOVERY',session);await tick();assert.equal(s.get().dialog,ui.dialog,'single recovery dialog');
 const submit=()=>ui.form.handlers.submit({preventDefault(){}});
 ui.password.value=ui.confirmation.value='short';await submit();assert.match(ui.status.textContent,/12 caracteres/);assert.equal(s.sent.length,0);
 ui.password.value='a long test password';ui.confirmation.value='a different password';await submit();assert.match(ui.status.textContent,/coincidem/);assert.equal(s.sent.length,0);
 ui.confirmation.value=ui.password.value;s.current.session={...session,user:{id:'someone-else'}};await submit();assert.match(ui.status.textContent,/terminou/);assert.equal(s.sent.length,0);
 s.current.session=session;s.current.updateError=true;await submit();assert.match(ui.status.textContent,/Não foi possível/);assert(!ui.submit.disabled);s.current.updateError=false;
 s.current.signOutError=true;await submit();assert(ui.submit.disabled);assert(!ui.cancel.disabled);assert.equal(ui.password.value,'');assert.equal(ui.confirmation.value,'');assert.match(ui.status.textContent,/terminar a sessão/);
 s.current.signOutError=false;await ui.cancel.click();await tick();assert(!s.get().dialog);assert.equal(s.messages[0][1],true);assert.match(s.messages[0][0],/alterada/);assert.equal(s.sent.filter(x=>x[0]==='update').length,2);
 // A trusted SDK recovery event works even after the callback URL was cleared.
 s=setup('',session);s.auth.event('PASSWORD_RECOVERY',session);await tick();ui=s.get();assert(ui.dialog.open);ui.password.value='never-submit-this';ui.confirmation.value='never-submit-this';await ui.cancel.click();await tick();assert(!s.get().dialog);assert.equal(s.sent.filter(x=>x[0]==='update').length,0);assert.equal(ui.password.value,'');assert.equal(s.messages[0][1],true);assert.match(s.messages[0][0],/cancelada/);
 for(const path of ['index.html','jogos.html','profile.html']){const html=fs.readFileSync(path,'utf8');assert.match(html,/account-password-v1\.js\?v=[a-f0-9]{12}/);assert.match(html,/account-password-v1\.css\?v=[a-f0-9]{12}/);}
 for(const path of ['pwa/home-runtime-v10.js','pwa/games-account-v2.js','profile.html']){const code=fs.readFileSync(path,'utf8');assert.match(code,/SBAccountPassword\.valid\(password\)/);assert.match(code,/SBAccountPassword\.bind\(/);assert(!code.includes("prompt('Define a tua nova palavra-passe"));}
 const api=s.api;assert(api.validEmail("teste@example.com"));assert(!api.validEmail("email-invalido"));
 let requests=[];const mock={signUp:async arg=>{requests.push(["signup",arg]);return {data:{session:null},error:null};},signInWithPassword:async arg=>{requests.push(["signin",arg]);return {data:{session:{}},error:null};},resetPasswordForEmail:async(email,options)=>{requests.push(["recovery",email,options]);return {data:{},error:null};}};
 let result=await api.call(mock,"signup","bad","twelve-test-password","https://super-bets.pt");assert(result.error);assert.equal(requests.length,0);
 result=await api.call(mock,"signup","teste@example.com","twelve-test-password","https://super-bets.pt");assert(!result.error);assert.equal(requests[0][1].options.emailRedirectTo,"https://super-bets.pt/profile.html");
 await api.call(mock,"signin","teste@example.com","oldpass","https://super-bets.pt");assert.equal(requests[1][0],"signin","password minimum must not block existing logins");
 await api.call(mock,"recovery","teste@example.com","","https://super-bets.pt");assert.equal(requests[2][2].redirectTo,"https://super-bets.pt/profile.html");assert.match(api.recoveryMessage,/Se existir uma conta/);
 mock.resetPasswordForEmail=async()=>({error:{message:"private account info",status:429}});result=await api.call(mock,"recovery","teste@example.com","","https://super-bets.pt");assert.match(result.error.message,/Demasiados pedidos/);assert(!result.error.message.includes("private account info"));
 let release;mock.signUp=()=>new Promise(resolve=>{release=resolve});const first=api.call(mock,"signup","teste@example.com","twelve-test-password","https://super-bets.pt");assert.match((await api.call(mock,"signup","teste@example.com","twelve-test-password","https://super-bets.pt")).error.message,/Aguarda/);release({data:{session:null}});await first;
 mock.signUp=async()=>{throw Error("network")};assert.match((await api.call(mock,"signup","teste@example.com","twelve-test-password","https://super-bets.pt")).error.message,/temporariamente indisponível/);
 console.log('PASS account password: longer signup, masked confirmation, recovery session binding, cancellation, retry and no duplicate reset.');
})().catch(err=>{console.error(err);process.exitCode=1;});
