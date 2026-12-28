/* SUPER BETS — quiet connection recovery and safe, user-controlled app updates. */
(()=>{
"use strict";
const root=document.documentElement;
const header=document.querySelector("body > header");
if(!header)return;
let offline=navigator.onLine===false, updateReady=false, recovered=false, recoveryPending=false;
let hideTimer=0, recoverTimer=0, lastUpdateCheck=0, refreshInFlight=false;
const channel=document.createElement("div");
channel.id="sbConnectionBar";
channel.hidden=true;
channel.innerHTML='<div class="sb-health-inner"><span class="sb-health-symbol" aria-hidden="true"></span><span class="sb-health-message" role="status" aria-live="polite" aria-atomic="true"></span><button type="button" class="sb-health-action" hidden>Atualizar</button></div>';
header.append(channel);
const message=channel.querySelector(".sb-health-message"),action=channel.querySelector(".sb-health-action");
function paint(state,override){
 clearTimeout(hideTimer);
 const mode=state||(offline?"offline":updateReady?"update":recovered?"recovered":"");
 channel.hidden=!mode;root.classList.toggle("sb-connection-offline",offline);
 if(!mode){channel.removeAttribute("data-state");return;}
 channel.dataset.state=mode;
 const label=override||(mode==="offline"?"Sem ligação · os dados podem estar desatualizados":mode==="update"?"Nova versão da SUPER BETS disponível": "Ligação restabelecida · a atualizar dados");
 if(message.textContent!==label)message.textContent=label;
 action.hidden=mode!=="update";
 if(mode==="recovered")hideTimer=setTimeout(()=>{recovered=false;paint();},3200);
}
function visible(el){return !!el&&!el.hidden&&el.getClientRects().length>0;}
function draftPresent(){
 const editor=document.getElementById("editorStatus");
 if(editor?.dataset.state==="dirty"||/A guardar/i.test(editor?.textContent||""))return true;
 if(document.querySelector('dialog[open],#detailOverlay.open,#sbAppMore:not([hidden])'))return true;
 if(document.activeElement?.matches?.('input,textarea,[contenteditable="true"]'))return true;
 if(["profileEmail","profilePassword","vipEmail","vipPassword"].some(id=>{const el=document.getElementById(id);return visible(el)&&!!el.value;}))return true;
 return [...document.querySelectorAll("textarea")].some(el=>el.id!=="profileBio"&&visible(el)&&!!el.value.trim());
}
action.addEventListener("click",()=>{
 if(offline)return;
 if(draftPresent()){paint("update","Guarda as alterações ou fecha a janela antes de atualizar");return;}
 // No forced reloads: only act on an explicit tap, leaving session and favorites untouched.
 location.reload();
});
function clickReady(button){if(!visible(button)||button.disabled||button.classList.contains("is-refreshing")||button.getAttribute("aria-busy")==="true")return false;button.click();return true;}
async function recoverVisible(){
 if(offline||document.hidden){recoveryPending=true;return;}
 if(refreshInFlight)return;
 recoveryPending=false;refreshInFlight=true;
 try{
  const path=location.pathname.replace(/\.html$/,"").replace(/\/$/,"")||"/";
  if(path==="/jogos"||path==="/live"){
   const detail=document.querySelector("#detailOverlay.open");
   if(detail)clickReady(detail.querySelector("[data-detail-refresh]"));
   else clickReady(document.getElementById("refreshLiveButton"));
  }else if(path==="/profile"){
   // Never reload profile or discard changes. Retry only an already-failed load.
   if(!draftPresent())clickReady(document.getElementById("profileRetryButton"));
  }else if(path==="/"||path==="/index"){
   const view=root.dataset.sbView||"home";
   if(view==="home"&&typeof window.SBHomePullRefresh==="function")await window.SBHomePullRefresh();
   else if(view==="news")clickReady(document.getElementById("refreshNewsButton"));
   else if(["predictions","results","stats"].includes(view)&&typeof window.loadPredictions==="function")await window.loadPredictions();
   else if(view==="vip"&&typeof window.sbVipDayAutoRefresh==="function")await window.sbVipDayAutoRefresh(true);
  }
  await window.SBNotifications?.refreshAccount?.(true);
 }catch{}finally{refreshInFlight=false;if(recoveryPending&&!offline&&!document.hidden)queueRecovery();}
}
function queueRecovery(){clearTimeout(recoverTimer);recoveryPending=true;if(!offline&&!document.hidden)recoverTimer=setTimeout(recoverVisible,450);}
function syncConnection(){
 const next=navigator.onLine===false;
 if(next===offline)return;
 offline=next;
 if(offline){recovered=false;recoveryPending=false;clearTimeout(recoverTimer);paint();}
 else{recovered=true;paint();queueRecovery();checkUpdate();}
}
window.addEventListener("offline",syncConnection);
window.addEventListener("online",syncConnection);
window.addEventListener("pageshow",()=>{syncConnection();if(recoveryPending&&!document.hidden)queueRecovery();checkUpdate();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){syncConnection();if(recoveryPending)queueRecovery();checkUpdate();}});
function checkUpdate(){
 if(!("serviceWorker" in navigator)||offline||document.hidden||navigator.connection?.saveData||Date.now()-lastUpdateCheck<300000)return;
 lastUpdateCheck=Date.now();
 navigator.serviceWorker.getRegistration().then(registration=>registration?.update()).catch(()=>{});
}
if("serviceWorker" in navigator){
 let established=!!navigator.serviceWorker.controller;
 navigator.serviceWorker.addEventListener("controllerchange",()=>{
  if(established){updateReady=true;paint();}
  established=!!navigator.serviceWorker.controller;
 });
}
paint();
})();
