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
window.SBFixtureCache=Object.freeze({read,write});
})();