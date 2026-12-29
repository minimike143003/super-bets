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
 // Give immediate visual feedback for real cross-document navigation without
 // preventing native navigation, trapping gestures, or replaying the splash.
 let pendingLink=null,feedbackTimer=null;
 const clearFeedback=()=>{if(pendingLink){pendingLink.removeAttribute('data-sb-navigating');pendingLink.removeAttribute('aria-busy');pendingLink=null;}clearTimeout(feedbackTimer);};
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
  const link=event.target.closest?.('#sbAppDock a[href],#sbAppMore a[href]');if(!link)return;
  const target=new URL(link.href,location.href);
  if(target.origin!==location.origin)return;
  const isGames=path=>/^\/jogos(?:\.html)?\/?$/.test(path);
  if(isGames(target.pathname)&&isGames(location.pathname)&&!target.search&&!location.search&&!target.hash&&!location.hash&&!document.querySelector('#detailOverlay.open')){
   event.preventDefault();window.scrollTo({top:0,left:0,behavior:'instant'});return;
  }
  if(target.pathname===location.pathname&&target.search===location.search)return;
  clearFeedback();pendingLink=link;link.setAttribute('data-sb-navigating','');link.setAttribute('aria-busy','true');feedbackTimer=setTimeout(clearFeedback,4500);
 });
 window.addEventListener('pageshow',clearFeedback);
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
  navigator.serviceWorker.register('/sb-sw.js',{scope:'/',updateViaCache:'none'}).then(registration=>{
   // Desktop hover / keyboard intent warms only public page assets, not match or account APIs.
   let intentTimer=0,intentLink=null;
   const constrained=()=>navigator.onLine===false||navigator.connection?.saveData||/^(slow-2g|2g|3g)$/.test(navigator.connection?.effectiveType||'');
   const publicRoute=pathname=>/^\/(?:jogos|live)(?:\.html)?\/?$/.test(pathname)?'/jogos':/^\/(?:index\.html)?$/.test(pathname)?'/':null;
   const intent=event=>{
    if(constrained()||document.hidden)return;
    const link=event.target.closest?.('header a[href],#sbAppDock a[href],#sbAppMore a[href]');if(!link)return;
    if(event.type==='pointerover'&&event.pointerType!=='mouse')return;
    const u=new URL(link.href,location.href),path=publicRoute(u.pathname);
    if(u.origin!==location.origin||!path||u.search||path===publicRoute(location.pathname))return;
    if(intentLink===link)return;clearTimeout(intentTimer);intentLink=link;
    intentTimer=setTimeout(()=>{if(constrained()||document.hidden)return;(navigator.serviceWorker.controller||registration.active)?.postMessage({type:'SB_WARM_PUBLIC_PAGE',path});},180);
   };
   const cancelIntent=event=>{if(intentLink&&event.target.closest?.('a')===intentLink&&!intentLink.contains(event.relatedTarget)){clearTimeout(intentTimer);intentLink=null;}};
   document.addEventListener('pointerover',intent,{passive:true});
   document.addEventListener('pointerout',cancelIntent,{passive:true});
   document.addEventListener('focusin',intent);
   document.addEventListener('focusout',cancelIntent);
   // Warm the opposite public page once the current screen is interactive.
   // This is especially important on iOS, which has no hover and may never
   // fire load promptly while remote badges or photos are still downloading.
   if(!publicRoute(location.pathname)||(!standalone()&&!matchMedia('(max-width:850px)').matches)||constrained())return;
   const warm=()=>{if(document.hidden||constrained())return;const worker=navigator.serviceWorker.controller||registration.active;if(!worker)return;
    const path=publicRoute(location.pathname)==='/jogos'?'/':'/jogos';
    worker.postMessage({type:'SB_WARM_PUBLIC_PAGE',path});
   };
   let idleQueued=false;
   const queue=()=>{if(idleQueued||document.hidden)return;idleQueued=true;setTimeout(()=>{if('requestIdleCallback' in window)requestIdleCallback(warm,{timeout:2500});else warm();},1200);};
   if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',queue,{once:true});else queue();
   // If the app was backgrounded before the idle task ran, try on return.
   document.addEventListener('visibilitychange',()=>{if(!document.hidden){idleQueued=false;queue();}});

  }).catch(error=>console.warn('SUPER BETS PWA:',error));
 }
})();

