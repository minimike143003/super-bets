/* Shared PWA registration and optional installation control. */
(()=>{
 'use strict';
 let installEvent=null;
 const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
 const get=()=>document.getElementById('sbAppInstall');
 const visibility=()=>{const el=get();if(el)el.hidden=standalone();};
 window.addEventListener('beforeinstallprompt',event=>{
  const el=get();
  if(!el||standalone())return;
  event.preventDefault();installEvent=event;
 });
 window.addEventListener('appinstalled',()=>{installEvent=null;const el=get();if(el)el.hidden=true;});
 const display=window.matchMedia('(display-mode: standalone)');
 if(display.addEventListener)display.addEventListener('change',visibility);
 const setup=()=>{
  const el=get();if(!el)return;visibility();
  const button=document.getElementById('sbAppInstallButton'),help=document.getElementById('sbAppInstallHelp'),steps=document.getElementById('sbAppInstallSteps');
  if(!button||!help||!steps)return;
  function showInstructions(){
   const ios=/iPad|iPhone|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
   const android=/Android/i.test(navigator.userAgent);
   const instructions=ios?['Abre a SUPER BETS no Safari.','Toca em Partilhar e escolhe Adicionar ao ecrã principal.','Ativa Abrir como aplicação web, se aparecer, e toca em Adicionar.']:android?['Abre a SUPER BETS no Chrome.','Toca nos três pontos do menu.','Escolhe Instalar aplicação ou Adicionar ao ecrã principal.']:['Abre a SUPER BETS no Chrome ou Edge.','Procura o ícone de instalação na barra de endereço ou no menu do navegador.','Escolhe Instalar SUPER BETS, se disponível.'];
   steps.replaceChildren(...instructions.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
   help.hidden=false;button.setAttribute('aria-expanded','true');
  }
  button.addEventListener('click',async()=>{
   if(standalone()){el.hidden=true;return;}
   if(installEvent){
    const event=installEvent;installEvent=null;
    try{await event.prompt();const result=await event.userChoice;if(result.outcome==='accepted'){help.hidden=true;button.setAttribute('aria-expanded','false');}else showInstructions();}catch(e){showInstructions();}
    return;
   }
   if(!help.hidden){help.hidden=true;button.setAttribute('aria-expanded','false');return;}
   showInstructions();
  });
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
 if('serviceWorker' in navigator&&window.isSecureContext){
  navigator.serviceWorker.register('/sb-sw.js',{scope:'/',updateViaCache:'none'}).catch(error=>console.warn('SUPER BETS PWA:',error));
 }
})();
