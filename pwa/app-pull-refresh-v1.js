/* SUPER BETS — Native-style pull to refresh for the installed PWA.
   Ordinary browser scrolling, dialogs, horizontal gestures and drafts are untouched. */
(()=>{
"use strict";
const root=document.documentElement;
if(!(root.classList.contains("sb-app-mode")||matchMedia("(display-mode: standalone)").matches||navigator.standalone===true))return;
const main=document.querySelector("body > main");
if(!main)return;
root.classList.add("sb-ptr-enabled");
const THRESHOLD=102, START=9, MAX_STRETCH=64, WAIT=16000;
const RELOAD_KEY="sb_pull_refresh_pending_v1";
const editingSelector='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="slider"],[draggable="true"]';
let gesture=null,busy=false,indicator=null,hideTimer=0,settleTimer=0,watchdog=0,lastText="",operation=0;
const top=()=>Math.max(window.scrollY||0,document.scrollingElement?.scrollTop||0,document.body?.scrollTop||0,main.scrollTop||0)<=2;
const visible=e=>!!e&&!e.hidden&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden";
function overlayOpen(){
 return root.classList.contains("sb-keyboard-open")||root.classList.contains("sb-app-launching")||
  !!document.querySelector("dialog[open],#detailOverlay.open,#sbAppMore:not([hidden]),#userMenuTrigger[aria-expanded='true']")||
  [...document.querySelectorAll('[aria-modal="true"]')].some(visible)||
  document.body.style.overflow==="hidden"||document.body.classList.contains("sbh-dialog-open");
}
function draftPresent(){
 const editor=document.getElementById("editorStatus");
 if(editor?.dataset.state==="dirty"||/A guardar/i.test(editor?.textContent||""))return true;
 if(["profileEmail","profilePassword","vipEmail","vipPassword"].some(id=>{const el=document.getElementById(id);return visible(el)&&!!el.value;}))return true;
 return [...document.querySelectorAll("textarea")].some(el=>el.id!=="profileBio"&&visible(el)&&!!el.value.trim());
}
function nestedScroller(target){
 for(let node=target;node&&node!==main&&node!==document.body;node=node.parentElement){
  const s=getComputedStyle(node);
  if((/(auto|scroll)/.test(s.overflowY)&&node.scrollHeight>node.clientHeight+3)||
     (/(auto|scroll)/.test(s.overflowX)&&node.scrollWidth>node.clientWidth+3))return true;
 }
 return false;
}
function ready(){
 return !busy&&!document.hidden&&top()&&!overlayOpen()&&
  (window.visualViewport?.scale||1)<=1.035&&
  !document.activeElement?.matches?.(editingSelector)&&
  !/(?:access_token|type=recovery)=/.test(location.hash);
}
function getIndicator(){
 if(indicator)return indicator;
 indicator=document.createElement("div");indicator.id="sbPullRefresh";indicator.hidden=true;
 indicator.setAttribute("role","status");indicator.setAttribute("aria-live","polite");indicator.setAttribute("aria-atomic","true");
 indicator.innerHTML='<span class="sb-ptr-symbol" aria-hidden="true"><svg class="sb-ptr-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v14m-5-5 5 5 5-5"/></svg><svg class="sb-ptr-spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="8" opacity=".22"/><path d="M12 4a8 8 0 0 1 8 8"/></svg><svg class="sb-ptr-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4 10-10"/></svg><svg class="sb-ptr-alert" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v8m0 4h.01"/><circle cx="12" cy="12" r="9"/></svg></span><span class="sb-ptr-label"></span>';
 document.body.append(indicator);return indicator;
}
function position(){
 const header=document.querySelector("body > header");
 const bottom=header?header.getBoundingClientRect().bottom:0;
 return Math.max(0,Math.min(window.innerHeight*.45,bottom))+6;
}
function show(state,label,progress=1){
 const el=getIndicator();clearTimeout(hideTimer);el.hidden=false;el.dataset.state=state;
 el.style.setProperty("--sb-ptr-top",(gesture?.anchor??position())+"px");
 el.style.setProperty("--sb-ptr-offset",state==="pull"||state==="armed"?(Math.min(17,progress*17)-6)+"px":"6px");
 el.style.setProperty("--sb-ptr-opacity",state==="pull"?String(Math.max(.12,Math.min(1,progress*1.8))):"1");
 el.style.setProperty("--sb-ptr-scale",state==="pull"?String(.86+.14*Math.min(1,progress)):"1");
 if(lastText!==label){el.querySelector(".sb-ptr-label").textContent=label;lastText=label;}
}
function hide(){
 clearTimeout(hideTimer);
 if(indicator){indicator.hidden=true;indicator.removeAttribute("data-state");}
 lastText="";
}
function settle(){
 clearTimeout(settleTimer);
 root.classList.remove("sb-ptr-dragging");
 root.classList.add("sb-ptr-settling");
 root.style.setProperty("--sb-ptr-pull","0px");
 settleTimer=setTimeout(()=>{root.classList.remove("sb-ptr-settling");root.style.removeProperty("--sb-ptr-pull");},210);
}
function removeMove(){document.removeEventListener("touchmove",move,true);}
function resetGesture(){
 const dragged=gesture?.locked;
 gesture=null;removeMove();
 if(dragged){settle();if(!busy)hide();}
}
function start(event){
 if(gesture){if(event.touches.length!==1)resetGesture();return;}
 if(event.touches.length!==1||!ready())return;
 const target=event.target?.nodeType===1?event.target:event.target?.parentElement;
 if(!target||!main.contains(target)||target.closest(editingSelector)||nestedScroller(target))return;
 const touch=event.touches[0];
 gesture={id:touch.identifier,x:touch.clientX,y:touch.clientY,anchor:position(),locked:false,armed:false};
 document.addEventListener("touchmove",move,{capture:true,passive:false});
}
function move(event){
 if(!gesture)return;
 if(event.touches.length!==1||!ready()){resetGesture();return;}
 const t=event.touches[0];if(t.identifier!==gesture.id){resetGesture();return;}
 const dx=t.clientX-gesture.x,dy=t.clientY-gesture.y;
 if(!gesture.locked){
  if(dy<-START||Math.abs(dx)>Math.max(START,dy*1.15)){resetGesture();return;}
  if(dy<START||dy<Math.abs(dx)*1.25)return;
  if(!event.cancelable){resetGesture();return;}
  clearTimeout(settleTimer);root.classList.remove("sb-ptr-settling");root.classList.add("sb-ptr-dragging");gesture.locked=true;
 }
 if(!event.cancelable){resetGesture();return;}
 event.preventDefault();
 const distance=Math.max(0,dy);
 gesture.armed=distance>=THRESHOLD;
 const progress=Math.min(1,distance/THRESHOLD);
 const displacement=Math.min(MAX_STRETCH,Math.max(0,distance*.53));
 root.style.setProperty("--sb-ptr-pull",displacement+"px");
 show(gesture.armed?"armed":"pull",gesture.armed?"Solta para atualizar":"Puxa para atualizar",progress);
}
function end(event){
 if(!gesture)return;
 const released=gesture.locked&&gesture.armed&&event.touches.length===0&&Array.from(event.changedTouches).some(t=>t.identifier===gesture.id)&&ready();
 resetGesture();
 if(released)void refreshPage();
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function refreshButton(button,statusId){
 return new Promise(resolve=>{
  let observer,timer,done=false;
  const isWorking=()=>button.disabled||button.classList.contains("is-refreshing")||button.getAttribute("aria-busy")==="true";
  const finish=outcome=>{if(done)return;done=true;clearTimeout(timer);observer?.disconnect();resolve(outcome);};
  const inspect=()=>{
   if(isWorking())return;
   const text=document.getElementById(statusId)?.textContent||"";
   finish(/sem ligação|indispon[ií]vel|não foi possível|sem atualização|erro/i.test(text)?"error":"done");
  };
  observer=new MutationObserver(inspect);observer.observe(button,{attributes:true,attributeFilter:["disabled","aria-busy","class"]});
  timer=setTimeout(()=>finish("pending"),WAIT);
  if(!isWorking())button.click();
  // Existing handlers set their busy state synchronously before awaiting the request.
  inspect();
 });
}
function normalizePath(path){return path.replace(/\.html$/,"").replace(/\/$/,"")||"/";}
function rememberReload(){
 try{sessionStorage.setItem(RELOAD_KEY,JSON.stringify({at:Date.now(),path:normalizePath(location.pathname)}));}catch{}
}
function clearReload(){try{sessionStorage.removeItem(RELOAD_KEY);}catch{}}
function result(kind){
 busy=false;
 if(document.hidden){hide();return;}
 const label=kind==="error"?"Não foi possível atualizar":kind==="offline"?"Sem ligação":kind==="pending"?"Atualização em curso":kind==="draft"?"Guarda as alterações primeiro":kind==="reloaded"?"Página recarregada":"Atualizado";
 show(kind==="error"||kind==="offline"||kind==="draft"?"error":kind==="pending"?"pending":"done",label);
 hideTimer=setTimeout(hide,kind==="error"||kind==="offline"||kind==="draft"?2200:1050);
}
async function refreshPage(){
 if(busy)return;
 busy=true;const id=++operation;
 if(navigator.onLine===false){result("offline");return;}
 if(draftPresent()){result("draft");return;}
 show("loading","A atualizar…");
 const minimum=wait(440);
 try{
  const view=root.dataset.sbView||"";
  let work;
  if(document.getElementById("refreshLiveButton"))work=refreshButton(document.getElementById("refreshLiveButton"),"updateLabel");
  else if(view==="news"&&document.getElementById("refreshNewsButton"))work=refreshButton(document.getElementById("refreshNewsButton"),"newsUpdatedAt");
  else if(view==="home"&&typeof window.SBHomePullRefresh==="function")work=Promise.resolve(window.SBHomePullRefresh()).then(ok=>ok?"done":"error");
  if(work){
   const outcome=await Promise.race([work,wait(WAIT).then(()=>"pending")]);await minimum;
   if(id===operation)result(outcome);return;
  }
  // Other views really reload; location and saved account/favorites are unchanged.
  await minimum;
  if(id!==operation)return;
  if(draftPresent()){result("draft");return;}
  if(overlayOpen()){busy=false;hide();return;}
  rememberReload();
  watchdog=setTimeout(()=>{if(id===operation){clearReload();result("pending");}},8000);
  location.reload();
 }catch{clearReload();clearTimeout(watchdog);if(id===operation)result("error");}
}
document.addEventListener("touchstart",start,{capture:true,passive:true});
document.addEventListener("touchend",end,{capture:true,passive:true});
document.addEventListener("touchcancel",resetGesture,{capture:true,passive:true});
window.addEventListener("scroll",()=>{if(gesture&&!top())resetGesture();},{passive:true});
window.addEventListener("hashchange",()=>{resetGesture();if(busy){operation++;busy=false;clearTimeout(watchdog);hide();}});
document.addEventListener("visibilitychange",()=>{if(document.hidden){resetGesture();if(busy){operation++;busy=false;clearTimeout(watchdog);hide();}}});
window.addEventListener("pagehide",()=>{resetGesture();clearTimeout(watchdog);});
window.addEventListener("pageshow",event=>{if(event.persisted){operation++;busy=false;clearTimeout(watchdog);clearReload();resetGesture();hide();}});
try{
 const marker=JSON.parse(sessionStorage.getItem(RELOAD_KEY)||"null");clearReload();
 if(marker&&marker.path===normalizePath(location.pathname)&&Date.now()-marker.at>=0&&Date.now()-marker.at<30000){
  busy=true;show("loading","A atualizar…");
  const done=()=>setTimeout(()=>result("reloaded"),380);
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",done,{once:true});else done();
 }
}catch{}
})();
