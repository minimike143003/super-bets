/* Shared PWA registration and optional installation control. */
(()=>{
 'use strict';
 let installEvent=null, installedHere=false, prompting=false;
 const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
 const surfaces=new Set();
 const available=()=>!standalone()&&!installedHere;
 function showHelp(surface,open){
  surface.help.hidden=!open;surface.button.setAttribute('aria-expanded',String(open));
 }
 function visibility(){
  for(const surface of surfaces){
   surface.el.hidden=!available();
   surface.button.disabled=prompting;
   if(surface.el.hidden)showHelp(surface,false);
  }
 }
 function instructions(){
  const ua=navigator.userAgent||'';
  const ios=/iPad|iPhone|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const android=/Android/i.test(ua);
  const steps=ios?['Abre a SUPER BETS no Safari.','Toca em Partilhar e escolhe Adicionar ao ecrã principal.','Ativa Abrir como aplicação web, se aparecer, e toca em Adicionar.']:android?['Abre a SUPER BETS no Chrome.','Toca nos três pontos do menu.','Escolhe Instalar aplicação ou Adicionar ao ecrã principal.']:['Abre a SUPER BETS no Chrome ou Edge.','Procura o ícone de instalação na barra de endereço ou no menu do navegador.','Escolhe Instalar SUPER BETS, se disponível.'];
  if(/Instagram|FBAN|FBAV|TikTok|Bytedance|Telegram|\bwv\b/i.test(ua))steps.unshift('Se estás dentro de outra app, abre esta página no navegador do dispositivo.');
  return steps;
 }
 function showInstructions(surface){
  surface.steps.replaceChildren(...instructions().map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
  showHelp(surface,true);
 }
 function mount(el,button,help,steps){
  if(!el||!button||!help||!steps||[...surfaces].some(s=>s.el===el))return;
  const surface={el,button,help,steps};surfaces.add(surface);
  visibility();
  button.addEventListener('click',async()=>{
   if(!available()){visibility();return;}
   if(prompting)return;
   if(installEvent){
    const event=installEvent;installEvent=null;prompting=true;visibility();
    try{
     await event.prompt();const result=await event.userChoice;
     if(available()){
      if(result?.outcome==='accepted'){for(const s of surfaces)showHelp(s,false);}
      else showInstructions(surface);
     }
    }catch{if(available())showInstructions(surface);}
    finally{prompting=false;visibility();}
    return;
   }
   if(!help.hidden){showHelp(surface,false);return;}
   showInstructions(surface);
  });
 }
 // Both Home and the mobile menu can use one browser install event. Never
 // invoke the native prompt except in response to a direct user click.
 // Keep only a public calendar selection when an installed app changes tabs.
 // The return link is optional, tab-local, expires, and never opens a private
 // route, match detail, or an old "today" after the Lisbon day changes.
 const calendarKey='sb_app_calendar_return_v1',calendarTTL=2*60*60*1000;
 const isGames=path=>/^\/jogos(?:\.html)?\/?$/.test(path);
 const lisbonDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 function publicCalendarLink(value){
  if(typeof value!=='string'||value.length>240)return null;
  let u;try{u=new URL(value,location.origin);}catch{return null;}
  if(u.origin!==location.origin||!isGames(u.pathname)||u.hash)return null;
  const seen=new Set(),day=lisbonDay();
  for(const [key,value] of u.searchParams){
   if(seen.has(key)||!value)return null;seen.add(key);
   if(key==='sport'&&['football','basketball'].includes(value)||key==='status'&&['all','live','upcoming','finished'].includes(value))continue;
   if(key==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){
    const ms=Date.parse(value+'T12:00:00Z'),today=Date.parse(day+'T12:00:00Z');
    if(Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value&&Math.abs(ms-today)<=30*86400000)continue;
   }
   return null;
  }
  return '/jogos'+u.search;
 }
 function rememberCalendar(){
  if(!standalone()||!isGames(location.pathname))return;
  const path=publicCalendarLink(location.href);if(!path)return;
  try{
   if(path==='/jogos')sessionStorage.removeItem(calendarKey);
   else sessionStorage.setItem(calendarKey,JSON.stringify({path,day:lisbonDay(),at:Date.now()}));
  }catch{}
 }
 function calendarHref(){
  if(!standalone()||isGames(location.pathname))return '/jogos';
  try{
   const saved=JSON.parse(sessionStorage.getItem(calendarKey)||'null'),age=Date.now()-saved?.at;
   if(saved?.day===lisbonDay()&&age>=0&&age<calendarTTL){
    const path=publicCalendarLink(saved.path);if(path)return path;
   }
   sessionStorage.removeItem(calendarKey);
  }catch{}
  return '/jogos';
 }
 window.SBInstall=Object.freeze({mount,calendarHref});
 window.addEventListener('pagehide',rememberCalendar);
 window.addEventListener('beforeinstallprompt',event=>{
  if(!available())return;
  if(!surfaces.size&&!document.getElementById('sbAppInstall')&&!window.matchMedia('(max-width:850px)').matches)return;
  event.preventDefault();installEvent=event;
 });
 window.addEventListener('appinstalled',()=>{installedHere=true;installEvent=null;visibility();});
 const display=window.matchMedia('(display-mode: standalone)');
 if(display.addEventListener)display.addEventListener('change',visibility);
 else display.addListener?.(visibility);
 // Give immediate visual feedback for real cross-document navigation without
 // preventing native navigation, trapping gestures, or replaying the splash.
 let pendingLink=null,feedbackTimer=null;
 const clearFeedback=()=>{if(pendingLink){pendingLink.removeAttribute('data-sb-navigating');pendingLink.removeAttribute('aria-busy');pendingLink=null;}clearTimeout(feedbackTimer);};
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
  const link=event.target.closest?.('#sbAppDock a[href],#sbAppMore a[href]');if(!link)return;
  const target=new URL(link.href,location.href);
  if(target.origin!==location.origin)return;
  if(isGames(target.pathname)&&isGames(location.pathname)&&!target.search&&!target.hash&&publicCalendarLink(location.href)&&(!location.search||standalone())&&!document.querySelector('#detailOverlay.open')){
   event.preventDefault();window.scrollTo({top:0,left:0,behavior:'instant'});return;
  }
  if(target.pathname===location.pathname&&target.search===location.search)return;
  clearFeedback();pendingLink=link;link.setAttribute('data-sb-navigating','');link.setAttribute('aria-busy','true');feedbackTimer=setTimeout(clearFeedback,4500);
 });
 window.addEventListener('pageshow',clearFeedback);
 const setup=()=>mount(document.getElementById('sbAppInstall'),document.getElementById('sbAppInstallButton'),document.getElementById('sbAppInstallHelp'),document.getElementById('sbAppInstallSteps'));
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
 // The only speculative requests are the two canonical public page shells
 // and their versioned static assets. No match data, account or VIP API calls.
 function connectNavigationWarmup(registration){
  let intentTimer=0,intentLink=null,idleQueued=false,currentWarmed=false;
  const lastWarm=new Map();
  const constrained=()=>navigator.onLine===false||navigator.connection?.saveData||/^(slow-2g|2g|3g)$/.test(navigator.connection?.effectiveType||'');
  const publicRoute=pathname=>/^\/(?:jogos|live)(?:\.html)?\/?$/.test(pathname)?'/jogos':/^\/(?:index\.html)?$/.test(pathname)?'/':null;
  const warm=path=>{
   if(!path||document.hidden||constrained()||lastWarm.has(path)&&Date.now()-lastWarm.get(path)<75000)return false;
   const worker=navigator.serviceWorker.controller||registration.active;if(!worker)return false;
   try{worker.postMessage({type:'SB_WARM_PUBLIC_PAGE',path});lastWarm.set(path,Date.now());return true;}catch{return false;}
  };
  function routeFromLink(link){
   if(!link||link.target==='_blank'||link.hasAttribute('download'))return null;
   const u=new URL(link.href,location.href),path=publicRoute(u.pathname);
   if(u.origin!==location.origin||!path||path===publicRoute(location.pathname))return null;
   // Calendar links on Home may include a date/sport/status. Strip these
   // before messaging the service worker; unknown or private queries do not warm.
   if(u.search){
    const seen=new Set();
    for(const [key,value] of u.searchParams){
     if(seen.has(key))return null;seen.add(key);
     const valid=path==='/jogos'&&(key==='sport'?['football','basketball'].includes(value):key==='status'?['all','live','upcoming','finished'].includes(value):key==='date'?/^\d{4}-\d{2}-\d{2}$/.test(value):false);
     if(!valid)return null;
    }
   }
   return path;
  }
  const linkOf=event=>event.target.closest?.('header a[href],#sbAppDock a[href],#sbAppMore a[href],#home .hero-bottom a[href],#sbHomeAllMatches');
  const intent=event=>{
   if(constrained()||document.hidden||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
   if(event.type==='pointerover'&&event.pointerType!=='mouse'||event.type==='pointerdown'&&event.button!==0)return;
   const link=linkOf(event),path=routeFromLink(link);if(!path)return;
   if(event.type==='pointerdown'){clearTimeout(intentTimer);intentLink=null;warm(path);return;}
   if(intentLink===link)return;clearTimeout(intentTimer);intentLink=link;
   intentTimer=setTimeout(()=>{intentLink=null;warm(path);},150);
  };
  const cancelIntent=event=>{if(intentLink&&event.target.closest?.('a')===intentLink&&!intentLink.contains(event.relatedTarget)){clearTimeout(intentTimer);intentLink=null;}};
  document.addEventListener('pointerover',intent,{passive:true});
  document.addEventListener('pointerdown',intent,{passive:true});
  document.addEventListener('pointerout',cancelIntent,{passive:true});
  document.addEventListener('focusin',intent);
  document.addEventListener('focusout',cancelIntent);
  // During idle time warm the alternate screen. An installed app also warms
  // its initial public screen once, including a first visit not yet controlled.
  const current=publicRoute(location.pathname);
  if(!current)return;
  const opposite=current==='/jogos'?'/':'/jogos';
  const queue=()=>{
   if(idleQueued||document.hidden||constrained()||(!standalone()||currentWarmed)&&lastWarm.has(opposite)&&Date.now()-lastWarm.get(opposite)<75000)return;
   idleQueued=true;
   const run=()=>{idleQueued=false;if(standalone()&&!currentWarmed)currentWarmed=warm(current);warm(opposite);};
   setTimeout(()=>{if('requestIdleCallback' in window)window.requestIdleCallback(run,{timeout:2500});else run();},standalone()||window.matchMedia('(max-width:850px)').matches?1200:1800);
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',queue,{once:true});else queue();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue();});
  navigator.serviceWorker.addEventListener?.('controllerchange',queue);
  window.addEventListener('online',queue);
 }
 if('serviceWorker' in navigator&&window.isSecureContext){
  navigator.serviceWorker.register('/sb-sw.js',{scope:'/',updateViaCache:'none'}).then(connectNavigationWarmup).catch(error=>console.warn('SUPER BETS PWA:',error));
 }
})();
