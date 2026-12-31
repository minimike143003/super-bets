/* SUPER BETS — public fixture snapshots, never account or VIP information.
   Cache entries are only provisional displays; game data is revalidated by the caller. */
(()=>{
"use strict";
const PREFIX="sb_public_fixture_snapshot_v2:", LEGACY="sb_public_fixtures_return_v1";
const INDEX=PREFIX+"index", MAX_ENTRY=620000, MAX_TOTAL=1400000, MAX_COUNT=6, MAX_AGE=300000;
const validKey=k=>/^(football|basketball)\|(all|live|upcoming|finished)\|\d{4}-\d{2}-\d{2}$/.test(k||"");
function decode(raw,key,age,now){
 if(!raw||raw.length>MAX_ENTRY)return null;
 try{const item=JSON.parse(raw);if(item?.key!==key||!Number.isFinite(item.at)||item.at>now||now-item.at>=age||!Array.isArray(item.matches))return null;
 return {key,at:item.at,partial:!!item.partial,sourceLimited:!!item.sourceLimited,matches:item.matches};}catch{return null;}
}
function read(key,maxAge=90000){
 if(!validKey(key))return null;
 try{const now=Date.now(),age=Math.min(MAX_AGE,maxAge),fresh=decode(sessionStorage.getItem(PREFIX+key),key,age,now);
 if(fresh)return fresh;const legacy=decode(sessionStorage.getItem(LEGACY),key,age,now);
 const dayLegacy=decode(sessionStorage.getItem(LEGACY+":"+key.split("|").at(-1)),key,age,now);
 return [legacy,dayLegacy].filter(Boolean).sort((a,b)=>b.at-a.at)[0]||null;}catch{return null;}
}
function write(key,item){
 if(!validKey(key)||!Array.isArray(item?.matches)||!Number.isFinite(item.at)||item.at>Date.now()||Date.now()-item.at>=MAX_AGE)return false;
 try{
  const prev=read(key,MAX_AGE);if(prev&&prev.at>item.at)return false;
  const raw=JSON.stringify({key,at:item.at,partial:!!item.partial,sourceLimited:!!item.sourceLimited,matches:item.matches});
  if(raw.length>MAX_ENTRY)return false;
  let index=[];try{const old=JSON.parse(sessionStorage.getItem(INDEX)||"[]");if(Array.isArray(old))index=old.filter(x=>validKey(x?.key)&&x.key!==key&&Number.isFinite(x.at)&&Number.isFinite(x.size)&&x.size>0&&x.size<=MAX_ENTRY);}catch{}
  index=index.filter(x=>{if(Date.now()-x.at>=MAX_AGE){sessionStorage.removeItem(PREFIX+x.key);return false;}return true;}).sort((a,b)=>b.at-a.at);
  let budget=raw.length;
  const keep=[];for(const x of index){if(keep.length+1<MAX_COUNT&&budget+x.size<=MAX_TOTAL){keep.push(x);budget+=x.size;}else sessionStorage.removeItem(PREFIX+x.key);}
  sessionStorage.setItem(PREFIX+key,raw);keep.unshift({key,size:raw.length,at:item.at});sessionStorage.setItem(INDEX,JSON.stringify(keep));
  // Existing home widgets still read this single key. Keep it only for today's full football list.
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value]));const day=parts.year+"-"+parts.month+"-"+parts.day;
  if(key==="football|all|"+day)try{sessionStorage.setItem(LEGACY,raw);}catch{}
  return true;
 }catch{return false;}
}
// Preview only an exact fixture from the same sport. Slugs are reused
// across seasons, so a slug-only match needs an explicit date and uniqueness.
function identity(row){
 const nested=row?.match||row?.fixture||{},path=String(row?.url||"").split(/[?#]/)[0].split("/").filter(Boolean),slugOnly=path.length===3&&path[0]==="basketball"&&path[1]==="match";
 const id=String(row?.id||row?.match_id||row?.fixture_id||row?.event_id||row?.matchId||nested.id||nested.match_id||(!slugOnly?path.at(-1):"")||""),slug=String(row?.slug||row?.match_slug||row?.matchSlug||nested.slug||(slugOnly?path.at(-1):path.at(-2))||"");
 return {id,slug:slugOnly&&slug==="match"?path.at(-1):slug};
}
const validId=(x,max=160)=>typeof x==="string"&&x.length>0&&x.length<=max&&/^[a-zA-Z0-9_-]+$/.test(x);
function findMatch(sport,day,id,slug){
 if(!["football","basketball"].includes(sport)||id&&!validId(id,100)||slug&&!validId(slug)||!id&&!slug)return null;
 const dateValid=/^\d{4}-\d{2}-\d{2}$/.test(day||"");
 if(!id&&!dateValid)return null;
 try{
  const index=JSON.parse(sessionStorage.getItem(INDEX)||"[]"),keys=new Set();
  if(dateValid)for(const state of ["all","live","upcoming","finished"])keys.add([sport,state,day].join("|"));
  if(id&&Array.isArray(index))for(const x of index.slice(0,MAX_COUNT))if(validKey(x?.key)&&x.key.startsWith(sport+"|"))keys.add(x.key);
  const hits=[];
  for(const key of keys){
   const item=read(key,90000);if(!item)continue;
   for(const match of item.matches){
    if(!match||typeof match!=="object")continue;const identityOf=identity(match);
    if(id?identityOf.id===id&&(!slug||!identityOf.slug||identityOf.slug===slug):identityOf.slug===slug)hits.push({match,at:item.at,id:identityOf.id});
   }
  }
  if(!id&&new Set(hits.map(x=>x.id||"")).size>1)return null;
  hits.sort((a,b)=>b.at-a.at);return hits[0]||null;
 }catch{return null;}
}
// Small tab-local LRU for a re-opened match. No persistence of detail data;
// every opening still makes a fresh request and cached values never emit alerts.
const details=new Map(),detailMax=8;
const detailKey=(sport,id,slug)=>["football","basketball"].includes(sport)&&(!id||validId(id,100))&&(!slug||validId(slug))&&(id||slug)?[sport,id||"",slug||""].join("|"):"";
function readDetail(sport,id,slug){
 const key=detailKey(sport,id,slug),entry=details.get(key);
 if(!entry)return null;const age=Date.now()-entry.at;
 if(age<0||age>=entry.ttl){details.delete(key);return null;}
 details.delete(key);details.set(key,entry);return entry;
}
function writeDetail(sport,id,slug,data,state){
 const key=detailKey(sport,id,slug),root=data?.match||data?.fixture||data?.data?.match||data?.data||data;
 if(!key||!root||typeof root!=="object")return false;
 const actual=identity(root);
 if(id?actual.id!==id:actual.slug!==slug)return false;
 if(slug&&actual.slug&&actual.slug!==slug)return false;
 const ttl=state==="finished"?300000:state==="upcoming"?120000:45000,now=Date.now(),observed=Number(data._sbObservedAt)||now,at=Math.min(now,observed);
 if(at<=0||now-at>=ttl)return false;
 try{if(JSON.stringify(data).length>MAX_ENTRY)return false;}catch{return false;}
 const old=details.get(key);if(old&&old.at>at)return false;
 details.delete(key);details.set(key,{data,at,ttl});while(details.size>detailMax)details.delete(details.keys().next().value);
 return true;
}
window.SBFixtureCache=Object.freeze({read,write,findMatch,readDetail,writeDetail});
})();
