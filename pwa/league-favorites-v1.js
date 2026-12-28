/* SUPER BETS — persistent public competition shortcuts, using the existing favorite keys. */
(()=>{
"use strict";
const SAVED="sb_favorite_leagues",META="sb_league_favorite_meta_v1",SPORTS=["football","basketball"];
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f;}catch{return f;}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}};
const keyOK=k=>typeof k==="string"&&k.length>2&&k.length<=240&&k.includes("|")&&!/[\x00-\x1f\x7f]/.test(k);
const saved=()=>{const raw=read(SAVED,[]);return new Set((Array.isArray(raw)?raw:[]).filter(keyOK));};
const validSlug=v=>typeof v==="string"&&/^[a-z0-9][a-z0-9_-]{0,119}$/i.test(v)?v:"";
const logo=v=>{try{const u=new URL(String(v||""));return u.protocol==="https:"&&!u.username&&!u.password&&u.href.length<=600?u.href:"";}catch{return "";}};
const text=(v,max)=>typeof v==="string"?v.trim().slice(0,max):"";
const tag=(sport,key)=>sport+"|"+key;
function normalize(sport,x){
 if(!SPORTS.includes(sport)||!keyOK(x?.key))return null;
 const name=text(x.name,120),country=text(x.country,100);if(!name)return null;
 return {sport,key:x.key,name,country,slug:validSlug(x.slug),logo:logo(x.logo),aliases:(Array.isArray(x.aliases)?x.aliases:[]).filter(keyOK).slice(0,20)};
}
function metadata(){const raw=read(META,[]),m=new Map();for(const x of Array.isArray(raw)?raw:[]){const e=normalize(x?.sport,x);if(e)m.set(tag(e.sport,e.key),e);}return m;}
function saveMeta(m){const list=[...m.values()];if(JSON.stringify(list)!==JSON.stringify(read(META,[])))write(META,list);}
function isSaved(key,aliases=[]){const s=saved();return s.has(key)||aliases.some(k=>s.has(k));}
function reconcile(sport,entries){
 const marks=saved(),before=JSON.stringify([...marks]),meta=metadata(),current=new Map();
 for(const x of entries||[]){
  const e=normalize(sport,x);if(!e)continue;
  const known=meta.get(tag(sport,e.key));
  if(!marks.has(e.key)&&!e.aliases.some(k=>marks.has(k)))continue;
  // Canonicalize previously saved provider aliases while keeping the legacy key store.
  if(!marks.has(e.key))marks.add(e.key);
  for(const a of e.aliases)if(a!==e.key)marks.delete(a);
  const item={...e,slug:e.slug||known?.slug||"",logo:e.logo||known?.logo||""};
  meta.set(tag(sport,e.key),item);
  current.set(e.key,{...item,available:true,count:Number(x.count)||0,live:Number(x.live)||0});
 }
 if(JSON.stringify([...marks])!==before)write(SAVED,[...marks]);
 // A favorited competition remains visible even if today's catalogue omits it.
 for(const e of meta.values())if(e.sport===sport&&marks.has(e.key)&&!current.has(e.key))current.set(e.key,{...e,available:false,count:null,live:null});
 saveMeta(meta);
 const order=[...marks];return [...current.values()].sort((a,b)=>order.indexOf(a.key)-order.indexOf(b.key));
}
function toggle(sport,x){
 const e=normalize(sport,x);if(!e)return null;
 const marks=saved(),meta=metadata(),was=marks.has(e.key)||e.aliases.some(k=>marks.has(k));
 if(was){marks.delete(e.key);for(const a of e.aliases)marks.delete(a);meta.delete(tag(sport,e.key));}
 else{marks.add(e.key);const known=meta.get(tag(sport,e.key));meta.set(tag(sport,e.key),{...e,slug:e.slug||known?.slug||"",logo:e.logo||known?.logo||""});}
 if(!write(SAVED,[...marks]))return null;saveMeta(meta);paintHome();return !was;
}
function get(sport,key){return metadata().get(tag(sport,key))||null;}
function homeEntries(){const marks=saved();return [...metadata().values()].filter(e=>marks.has(e.key));}
const element=(type,cls,value)=>{const el=document.createElement(type);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;return el;};
function crest(e){
 const wrap=element("span","sb-lf-crest",(e.name.split(/\s+/).slice(0,2).map(p=>p[0]||"").join("")||"LG").toUpperCase());wrap.setAttribute("aria-hidden","true");
 if(e.logo){const img=element("img");img.alt="";img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";img.addEventListener("load",()=>wrap.classList.add("has-logo"),{once:true});img.addEventListener("error",()=>img.remove(),{once:true});img.src=e.logo;wrap.append(img);}
 return wrap;
}
function chip(e,selected=false,link=false){
 const el=element(link?"a":"button","sb-lf-chip");
 if(link){el.href="/jogos?"+new URLSearchParams({sport:e.sport,league:e.key});}
 else{el.type="button";el.dataset.sbLeagueShortcut=e.key;el.setAttribute("aria-pressed",String(selected));}
 el.classList.toggle("is-active",selected);
 el.append(crest(e),element("span","sb-lf-name",e.name));
 if(e.live>0)el.append(element("span","sb-lf-live",String(e.live)));
 return el;
}
function paintHome(){
 const parent=document.querySelector("#sbPersonalHome .sbh-home-inner");if(!parent)return;
 const items=homeEntries(),signature=JSON.stringify(items);
 let root=parent.querySelector(".sb-lf-home");
 if(!items.length){root?.remove();return;}
 if(!root){root=element("div","sb-lf-section sb-lf-home");parent.append(root);}
 if(root.dataset.signature===signature)return;root.dataset.signature=signature;
 const heading=element("div","sb-lf-heading");heading.append(element("h3","","Ligas favoritas"));
 const all=element("a","sb-lf-all","Ver ligas ›");all.href="/jogos?"+new URLSearchParams({sport:items[0].sport,leagueview:"favorites"});heading.append(all);
 const row=element("div","sb-lf-scroll");for(const e of items.slice(0,8))row.append(chip(e,false,true));root.replaceChildren(heading,row);
}
function paintGames(items,active){
 const root=document.getElementById("sbLeagueShortcuts");if(!root)return;
 const signature=JSON.stringify([items,active]);root.hidden=!items.length;
 if(root.dataset.signature===signature)return;root.dataset.signature=signature;
 if(!items.length){root.replaceChildren();return;}
 const heading=element("div","sb-lf-heading");heading.append(element("h3","","Ligas favoritas"));
 const manage=element("button","sb-lf-all","Ver todas ›");manage.type="button";manage.dataset.sbLeagueManage="";heading.append(manage);
 const oldRow=root.querySelector(".sb-lf-scroll"),scroll=oldRow?.scrollLeft||0,focused=document.activeElement,focusKey=root.contains(focused)?focused?.dataset.sbLeagueShortcut:null,manageFocus=root.contains(focused)&&focused?.hasAttribute("data-sb-league-manage");
 const row=element("div","sb-lf-scroll");for(const e of items.slice(0,12))row.append(chip(e,e.key===active));root.replaceChildren(heading,row);row.scrollLeft=scroll;
 if(focusKey)[...row.children].find(el=>el.dataset.sbLeagueShortcut===focusKey)?.focus({preventScroll:true});else if(manageFocus)manage.focus({preventScroll:true});
}
window.SBLeagueFavorites={reconcile,toggle,isSaved,get,paintGames,paintHome,keyOK};
window.addEventListener("storage",e=>{if(e.key===SAVED||e.key===META){paintHome();window.SBHubBridge?.render?.();}});
window.addEventListener("pageshow",paintHome);
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",paintHome,{once:true});else{paintHome();document.addEventListener("DOMContentLoaded",paintHome,{once:true});}
})();
