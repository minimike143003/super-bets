/* SUPER BETS — optional account-scoped favorites. Local edits remain usable offline.
   Only public fixture/club identifiers and names are synchronized. Push settings,
   device watch lists, scores, news and browsing history stay on this device. */
(()=>{
"use strict";
const CLUB="sb_followed_clubs_v1",MATCH="sb_match_favorites_v1",WATCH="sb_app_match_watch_v1",SCORES="sb_app_match_scores_v1";
const OWNER="sb_saved_sync_owner_v1",GUEST="sb_saved_sync_guest_v1",PREFIX="sb_saved_sync_account_v1:";
const TABLE="sb_saved_preferences",LIMITS={clubs:30,matches:150},KINDS=["clubs","matches"];
let account=null,db=null,epoch=0,busy=false,timer=0,status="idle",detail="",lastSync=0,unsaved=[];
const read=(key,fallback=null)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
const del=key=>{try{localStorage.removeItem(key);}catch{}};
const str=(v,max)=>typeof v==="string"?v.trim().slice(0,max):"";
const valid=(v,max)=>typeof v==="string"&&v.length>0&&v.length<=max&&/^[A-Za-z0-9_-]+$/.test(v)&&!["__proto__","constructor","prototype"].includes(v);
const sport=v=>["football","basketball"].includes(v)?v:null;
const logo=v=>{try{const u=new URL(String(v||""));return u.protocol==="https:"&&!u.username&&!u.password&&u.href.length<=500?u.href:"";}catch{return "";}};
function club(x){const s=sport(x?.sport),slug=str(x?.slug,160),name=str(x?.name,100);return s&&valid(slug,160)&&name?{sport:s,slug,name,logo:logo(x.logo)}:null;}
function fixture(x){const s=sport(x?.sport),id=valid(x?.id,100)?x.id:"",slug=valid(x?.slug,160)?x.slug:"",home=str(x?.home,100),away=str(x?.away,100);return s&&(id||slug)&&home&&away?{key:s+":"+(id||slug),sport:s,id,slug,home,away,competition:str(x.competition,120)}:null;}
function key(kind,x){return kind==="clubs"?x.sport+":"+x.slug.toLowerCase():x.key;}
function list(kind,raw){const m=new Map();for(const x of Array.isArray(raw)?raw:[]){const item=kind==="clubs"?club(x):fixture(x);if(item)m.set(key(kind,item),item);}return [...m.values()];}
function snapshot(x){return {clubs:list("clubs",x?.clubs),matches:list("matches",x?.matches)};}
function localSnapshot(){return snapshot({clubs:read(CLUB,[]),matches:read(MATCH,[])});}
function device(){return {watch:Array.isArray(read(WATCH,[]))?read(WATCH,[]):[],scores:read(SCORES,{})};}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function tooMany(s){return KINDS.find(k=>s[k].length>LIMITS[k]);}
function record(id){const r=read(PREFIX+id);return r?.enabled?{enabled:true,snapshot:snapshot(r.snapshot),ops:Array.isArray(r.ops)?r.ops.filter(o=>KINDS.includes(o?.kind)&&typeof o.key==="string"&&typeof o.token==="string"):[],device:r.device||{watch:[],scores:{}}}:null;}
const store=(id,r)=>write(PREFIX+id,r);
function applyOps(s,ops){const result=snapshot(s);for(const kind of KINDS){const items=new Map(result[kind].map(x=>[key(kind,x),x]));for(const op of ops)if(op.kind===kind){if(op.value===null)items.delete(op.key);else{const v=kind==="clubs"?club(op.value):fixture(op.value);if(v&&key(kind,v)===op.key)items.set(op.key,v);}}result[kind]=[...items.values()];}return result;}
const token=()=>typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random();
function changes(kind,before,after){const a=new Map(before.map(x=>[key(kind,x),x])),b=new Map(after.map(x=>[key(kind,x),x])),out=[];for(const [k,v] of b)if(!a.has(k)||!same(a.get(k),v))out.push({kind,key:k,value:v,token:token()});for(const k of a.keys())if(!b.has(k))out.push({kind,key:k,value:null,token:token()});return out;}
function combine(old,next){const m=new Map(old.map(o=>[o.kind+"|"+o.key,o]));for(const o of next)m.set(o.kind+"|"+o.key,o);return [...m.values()];}
function applyLocal(s,d=null,force=false){
 const before=localSnapshot();
 const source=d||device(),allowed=new Set(s.matches.map(x=>x.key));
 const watches=(Array.isArray(source?.watch)?source.watch:[]).filter(x=>x&&allowed.has(x.key)&&x.sport!=="basketball").slice(0,5);
 const scores=Object.fromEntries(Object.entries(source?.scores||{}).filter(([k])=>watches.some(m=>m.key===k)));
 const oldDevice=device();
 if(!force&&same(before,s)&&same(oldDevice.watch,watches)&&same(oldDevice.scores,scores))return true;
 const previous=[[CLUB,before.clubs],[MATCH,before.matches],[WATCH,oldDevice.watch],[SCORES,oldDevice.scores]];
 if(!write(CLUB,s.clubs)||!write(MATCH,s.matches)||!write(WATCH,watches)||!write(SCORES,scores)){
  for(const [k,v] of previous)write(k,v);
  return false;
 }
 window.SBHub?.applyCloudClubs?.(s.clubs);
 window.SBApp?.applyCloudFavorites?.(s.matches,watches,scores);
 window.SBNotifications?.clubsChanged?.();window.SBNotifications?.favoritesChanged?.();
 return true;
}
function capture(id){const r=record(id);if(r&&read(OWNER)===id){r.device=device();store(id,r);}}
function leaveOwner(id){
 if(!id||read(OWNER)!==id)return;
 capture(id);
 const backup=read(GUEST);
 // Restore the original device-local selection, not another account's favorites.
 del(OWNER);del(GUEST);
 if(backup?.snapshot)applyLocal(snapshot(backup.snapshot),backup.device);
 else applyLocal({clubs:[],matches:[]},{watch:[],scores:{}});
}
function enterOwner(id,r){
 const owner=read(OWNER);if(owner&&owner!==id)leaveOwner(owner);
 if(read(OWNER)!==id){
  if(!write(GUEST,{snapshot:localSnapshot(),device:device()})||!write(OWNER,id))return false;
  if(!applyLocal(r.snapshot,r.device)){const backup=read(GUEST);if(backup?.snapshot)applyLocal(snapshot(backup.snapshot),backup.device);del(OWNER);del(GUEST);return false;}
 }else if(!applyLocal(r.snapshot))return false;
 return true;
}
function active(id,e){return account===id&&epoch===e&&read(OWNER)===id&&!!record(id);}
function host(container){
 if(!container)return null;
 let el=container.querySelector(":scope > .sb-saved-sync");if(el)return el;
 el=document.createElement("div");el.className="sb-saved-sync";el.hidden=true;
 const label=document.createElement("span");label.className="sb-saved-sync-label";label.setAttribute("role","status");
 const button=document.createElement("button");button.type="button";button.addEventListener("click",()=>{const r=account&&record(account);if(!r)enable();else if(read(OWNER)===account||enterOwner(account,r))queue(0,true);else{status="error";detail="Não foi possível abrir os favoritos da conta.";paint();}});
 el.append(label,button);container.append(el);return el;
}
function paint(){
 const home=document.querySelector("#sbPersonalHome .sbh-personal-heading"),games=document.getElementById("sbSportsHub");
 const r=account&&record(account),enabled=!!r&&read(OWNER)===account;
 const copy=home?.querySelector("p");if(copy)copy.textContent=enabled?"Os teus clubes e jogos, associados à tua conta.":"Os teus clubes e jogos, guardados neste dispositivo.";
 for(const el of [host(home),host(games),host(document.querySelector("#my .my-sync-heading"))].filter(Boolean)){
  el.hidden=!account;el.dataset.state=enabled?status:"local";
  const label=el.querySelector(".sb-saved-sync-label"),b=el.querySelector("button");
  if(!account)continue;
  if(!enabled){label.textContent=detail||"Os teus favoritos no PC e no telemóvel.";b.textContent="Sincronizar";b.hidden=false;b.disabled=false;continue;}
  label.textContent=status==="busy"?"A sincronizar favoritos…":status==="offline"?"Sem ligação · alterações guardadas":status==="error"?(detail||"Sincronização indisponível"):status==="done"?"Favoritos sincronizados":"Sincronização ativa";
  b.hidden=status==="done"||status==="busy"||status==="offline";b.textContent="Tentar novamente";b.disabled=false;
 }
}
function enable(){
 if(!account||!db||record(account))return;
 const initial=localSnapshot(),over=tooMany(initial);
 if(over){detail="Limite de "+LIMITS[over]+" "+(over==="clubs"?"clubes":"jogos")+" para sincronizar.";paint();return;}
 const r={enabled:true,snapshot:initial,device:device(),ops:KINDS.flatMap(k=>changes(k,[],initial[k]))};
 if(!store(account,r)||!enterOwner(account,r)){del(PREFIX+account);detail="Não foi possível preparar a sincronização neste dispositivo.";paint();return;}
 detail="";status="idle";paint();queue(0,true);
}
function setAccount(client,user){
 const id=typeof user?.id==="string"&&/^[0-9a-f-]{36}$/i.test(user.id)?user.id:null;
 if(account===id&&db===client){paint();return;}
 const previous=read(OWNER);
 if(previous&&previous!==id)leaveOwner(previous);
 epoch++;clearTimeout(timer);busy=false;unsaved=[];account=id;db=client||null;status="idle";detail="";lastSync=0;
 const r=id&&record(id);
 if(r){if(enterOwner(id,r))queue(0,true);else{status="error";detail="Não foi possível abrir os favoritos da conta.";}}
 paint();
}
function changed(kind,raw){
 if(!KINDS.includes(kind)||!account||read(OWNER)!==account)return;
 const r=record(account);if(!r)return;
 const next=list(kind,raw),ops=changes(kind,r.snapshot[kind],next);if(!ops.length)return;
 r.ops=combine(combine(r.ops,unsaved),ops);r.snapshot=applyOps(r.snapshot,unsaved);r.snapshot[kind]=next;r.device=device();
 if(!store(account,r)){unsaved=combine(unsaved,ops);status="error";detail="Não foi possível guardar a fila de sincronização.";paint();return;}
 unsaved=[];status=navigator.onLine===false?"offline":"idle";detail="";paint();queue(350,true);
}
function queue(delay=200,force=false){
 clearTimeout(timer);
 if(!account||!record(account)||read(OWNER)!==account)return;
 if(navigator.onLine===false){status="offline";paint();return;}
 if(document.hidden)return;
 if(!force&&Date.now()-lastSync<45000)return;
 timer=setTimeout(sync,delay);
}
const timed=q=>typeof q.abortSignal==="function"&&typeof AbortSignal?.timeout==="function"?q.abortSignal(AbortSignal.timeout(12000)):q;
async function sync(){
 if(busy||!account||!db||document.hidden||navigator.onLine===false)return;
 const id=account,e=epoch,client=db;
 if(!active(id,e))return;
 if(unsaved.length){const r=record(id);r.ops=combine(r.ops,unsaved);r.snapshot=applyOps(r.snapshot,unsaved);r.device=device();if(!store(id,r)){status="error";detail="Não foi possível guardar a fila de sincronização.";paint();return;}unsaved=[];}
 busy=true;status="busy";detail="";paint();
 try{
  for(let attempt=0;attempt<3;attempt++){
   const pending=record(id);if(!pending||!active(id,e))return;
   const ops=pending.ops.slice();
   const query=await timed(client.from(TABLE).select("clubs,matches,revision").eq("user_id",id).maybeSingle());
   if(!active(id,e))return;if(query.error)throw query.error;
   const remote=query.data,base=snapshot(remote),next=applyOps(base,ops),over=tooMany(next);
   if(over){throw Error("Limite de "+LIMITS[over]+" "+(over==="clubs"?"clubes":"jogos")+" na conta. Retira alguns e tenta novamente.");}
   if(!remote){
    const res=await timed(client.from(TABLE).insert({user_id:id,clubs:next.clubs,matches:next.matches,revision:1}));
    if(!active(id,e))return;if(res.error){if(res.error.code==="23505")continue;throw res.error;}
   }else if(!same(base,next)){
    const res=await timed(client.from(TABLE).update({clubs:next.clubs,matches:next.matches,revision:remote.revision+1}).eq("user_id",id).eq("revision",remote.revision).select("revision"));
    if(!active(id,e))return;if(res.error)throw res.error;if(!res.data?.length)continue;
   }
   const latest=record(id);if(!latest||!active(id,e))return;
   const acknowledged=new Set(ops.map(o=>o.token));latest.ops=latest.ops.filter(o=>!acknowledged.has(o.token));
   latest.snapshot=applyOps(next,latest.ops);latest.device=device();
   if(!store(id,latest))throw Error("Não foi possível guardar a sincronização local.");
   if(!applyLocal(latest.snapshot))throw Error("Não foi possível guardar os favoritos neste dispositivo.");lastSync=Date.now();status=latest.ops.length?"idle":"done";paint();
   if(latest.ops.length)queue(300,true);return;
  }
  throw Error("Os favoritos foram alterados noutro dispositivo. Tenta novamente.");
 }catch(error){if(active(id,e)){status=navigator.onLine===false?"offline":"error";detail=/^(Limite|Os favoritos|Não foi possível guardar)/.test(error?.message||"")?error.message:"Não foi possível sincronizar. Os favoritos continuam guardados.";paint();}}
 finally{if(epoch===e){busy=false;if(record(id)?.ops.length&&status==="idle")queue(300,true);}}
}
window.SBSavedSync={setAccount,changed,paint};
window.addEventListener("storage",event=>{
 if(account&&event.key===PREFIX+account&&read(OWNER)===account){
  const r=record(account);if(r&&!busy){applyLocal(r.snapshot,null,true);paint();if(r.ops.length)queue(350,true);}
 }
});
window.addEventListener("online",()=>queue(0,true));
window.addEventListener("offline",()=>{if(account&&record(account)){status="offline";paint();}});
window.addEventListener("pageshow",()=>{paint();queue(0,true);});
window.addEventListener("pagehide",()=>{if(account)capture(account);});
document.addEventListener("visibilitychange",()=>{if(document.hidden){if(account)capture(account);}else queue(0,true);});
setInterval(()=>queue(0),45000);
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",paint,{once:true});else paint();
})();
