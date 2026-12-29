/* Install helper for the private app. Does not register the public push worker. */
(()=>{
'use strict';
const appPath='/admin-app/',onApp=window.location.pathname===appPath;
const display=window.matchMedia('(display-mode: standalone)');
let installPrompt=null;
const installed=()=>display.matches||navigator.standalone===true;
function render(){for(const section of document.querySelectorAll('[data-admin-install]'))section.hidden=installed();}
function message(section,value){section.querySelector('[data-install-message]').textContent=value;}
window.addEventListener('beforeinstallprompt',event=>{if(!onApp)return;event.preventDefault();installPrompt=event;render();});
window.addEventListener('appinstalled',()=>{installPrompt=null;for(const section of document.querySelectorAll('[data-admin-install]'))section.hidden=true;});
display.addEventListener?.('change',render);
for(const section of document.querySelectorAll('[data-admin-install]')){
 const button=section.querySelector('button'),guide=section.querySelector('[data-install-guide]');
 button.addEventListener('click',async()=>{
  if(!onApp){window.location.assign(appPath);return;}
  if(installPrompt){const prompt=installPrompt;installPrompt=null;button.disabled=true;try{await prompt.prompt();const choice=await prompt.userChoice;message(section,choice?.outcome==='accepted'?'Instalação aceite.':'Podes instalar a app mais tarde.');}catch{guide.hidden=false;}finally{button.disabled=false;}return;}
  guide.hidden=!guide.hidden;button.setAttribute('aria-expanded',String(!guide.hidden));
 });
}
render();
if(onApp&&'serviceWorker' in navigator&&window.isSecureContext){
 navigator.serviceWorker.register('/admin-app-sw.js',{scope:appPath,updateViaCache:'none'}).catch(()=>{/* Safari can still install a web app without the worker. */});
}
})();
