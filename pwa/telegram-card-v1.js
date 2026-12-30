/* SUPER BETS — original, deterministic editorial card renderer.
 * Only confirmed fixture crests are used. Missing/ambiguous assets become
 * initials. Mutable results live in the Telegram caption, never in the graphic.
 */
(()=>{'use strict';
const W=1080,H=800,fixtureCache=new Map(),badgeCache=new Map();let brandPromise;
const clean=v=>String(v??'').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim();
const key=v=>clean(v).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function teamKey(v){return key(v).split(' ').filter(x=>!['fc','cf','sc','sl','cp','ac','afc','cd','ud','sv','rc','fk','club','clube'].includes(x)).join(' ');}
function teams(v){const p=clean(v).split(/\s+(?:vs?\.?|v\.?|x|×|[-–—])\s+/i).map(clean);return p.length===2&&p.every(Boolean)?p:null;}
function day(v){const d=v?new Date(v):new Date();if(!Number.isFinite(d.getTime()))return day();const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);const b=Object.fromEntries(p.map(x=>[x.type,x.value]));return `${b.year}-${b.month}-${b.day}`;}
function nextDay(d){const v=new Date(d+'T12:00:00Z');v.setUTCDate(v.getUTCDate()+1);return v.toISOString().slice(0,10);}
function stamp(v){const d=v?new Date(v):new Date();return Number.isFinite(d.getTime())?d.toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit',year:'numeric'}):'—';}
function get(g,ks){for(const k of ks)if(g?.[k]!=null&&g[k]!=='')return g[k];return '';}
const name=v=>typeof v==='object'&&v?clean(v.name||v.short_name||v.title||v.team_name):clean(v);
function fixturePair(g){return [name(get(g,['home','home_name','home_team','team_home'])),name(get(g,['away','away_name','away_team','team_away']))];}
function logoPath(value){try{const u=new URL(String(value));return u.protocol==='https:'&&u.hostname==='img.thesports.com'&&!u.username&&!u.password&&!u.port&&/^\/(football|basketball)\/team\/[a-f0-9]{32}\.png$/i.test(u.pathname)?u.pathname.slice(1):null;}catch{return null;}}
function matchCrests(rows,wanted){
 if(!wanted)return null;const t=wanted.map(teamKey);if(t.some(x=>!x))return null;
 const pairs=new Map();for(const g of rows){const pair=fixturePair(g),k=pair.map(teamKey);
  const direct=k[0]===t[0]&&k[1]===t[1],reverse=k[0]===t[1]&&k[1]===t[0];if(!direct&&!reverse)continue;
  const logos=[logoPath(get(g,['home_logo','home_team_logo'])),logoPath(get(g,['away_logo','away_team_logo']))];if(reverse)logos.reverse();
  // Refuse ambiguous derby/name matches with conflicting logos.
  pairs.set(JSON.stringify(logos),logos);
 }return pairs.size===1?[...pairs.values()][0]:null;
}
function cappedSet(m,k,v,max=35){m.set(k,v);if(m.size>max)m.delete(m.keys().next().value);}
async function fixtures(sport,date){const k=sport+'|'+date,hit=fixtureCache.get(k);if(hit&&Date.now()-hit.at<60000)return hit.promise;
 const promise=(async()=>{try{const u='/api/live?'+new URLSearchParams({sport,date_from:date,date_to:date,status:'all'});const r=await fetch(u,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(5500)});if(!r.ok)return [];const data=await r.json();return Array.isArray(data.matches)?data.matches:[];}catch{return [];}})();cappedSet(fixtureCache,k,{at:Date.now(),promise});return promise;
}
function image(url,cors=false,ms=3200){return new Promise(resolve=>{const img=new Image(),timer=setTimeout(()=>finish(null),ms);let done=false;function finish(value){if(done)return;done=true;clearTimeout(timer);img.onload=null;img.onerror=null;resolve(value);}if(cors)img.crossOrigin='anonymous';img.onload=()=>finish(img);img.onerror=()=>finish(null);img.src=url;});}
async function badge(path,bearer){if(!path)return null;const cached=badgeCache.get(path);if(cached)return cached;
 const job=(async()=>{try{const direct=await image('https://img.thesports.com/'+path,true,1800);if(direct)return direct;if(!bearer)return null;
  const r=await fetch('/api/telegram/crest?path='+encodeURIComponent(path),{headers:{Authorization:'Bearer '+bearer},signal:AbortSignal.timeout(6800)});if(!r.ok||!r.headers.get('Content-Type')?.startsWith('image/png'))return null;const blob=await r.blob();if(blob.size>500000)return null;
  const local=URL.createObjectURL(blob);try{return await image(local,false);}finally{URL.revokeObjectURL(local);}
 }catch{return null;}})();cappedSet(badgeCache,path,job);job.then(v=>{if(!v&&badgeCache.get(path)===job)badgeCache.delete(path);});return job;
}
async function resolveAssets(p,bearer,{lookup=true}={}){if(!brandPromise)brandPromise=image('/pwa/champagne-icon-512.png?v=sb4',false,2200);const pair=teams(p.match),sport=/basket|\bnba\b|\bwnba\b|euroleague|basquetebol/i.test(clean(p.league))?'basketball':'football';
 let logos=null;if(pair&&lookup){const date=day(p.event_date||p.created_at);logos=matchCrests(await fixtures(sport,date),pair);if(!logos&&!p.event_date)logos=matchCrests(await fixtures(sport,nextDay(date)),pair);}
 const [brand,home,away]=await Promise.all([brandPromise,badge(logos?.[0],bearer),badge(logos?.[1],bearer)]);return {brand,home,away,matched:!!(home&&away)};
}
function rr(ctx,x,y,w,h,r){r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function panel(ctx,x,y,w,h,fill,border,r=22){rr(ctx,x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(border){ctx.lineWidth=2;ctx.strokeStyle=border;ctx.stroke();}}
function text(ctx,value,x,y,options={}){const {size=30,weight=600,color='#302D28',align='left',italic=false}=options;ctx.font=`${italic?'italic ':''}${weight>=650?'bold':'normal'} ${size}px Arial, sans-serif`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(clean(value),x,y);}
function splitLine(ctx,value,width){const words=clean(value).split(' ').filter(Boolean),lines=[];let current='';for(const word of words){const combined=current?current+' '+word:word;if(ctx.measureText(combined).width<=width){current=combined;continue;}if(current)lines.push(current);current='';if(ctx.measureText(word).width<=width){current=word;continue;}for(const ch of Array.from(word)){if(current&&ctx.measureText(current+ch).width>width){lines.push(current);current='';}current+=ch;}}
 if(current)lines.push(current);return lines.length?lines:['—'];}
function fitted(ctx,value,x,y,width,{size=42,min=24,maxLines=2,color='#302D28',align='left',weight=750,lineHeight=1.13}={}){
 let lines;for(;size>min;size-=1){ctx.font=`${weight>=650?'bold':'normal'} ${size}px Arial, sans-serif`;lines=splitLine(ctx,value,width);if(lines.length<=maxLines)break;}
 ctx.font=`${weight>=650?'bold':'normal'} ${size}px Arial, sans-serif`;lines=splitLine(ctx,value,width);if(lines.length>maxLines){lines=lines.slice(0,maxLines);let last=lines[maxLines-1];while(last&&ctx.measureText(last+'…').width>width)last=last.slice(0,-1);lines[maxLines-1]=last+'…';}
 const total=(lines.length-1)*size*lineHeight;lines.forEach((v,i)=>text(ctx,v,x,y-total/2+i*size*lineHeight,{size,weight,color,align}));return lines;
}
function contained(ctx,img,x,y,w,h){if(!img)return false;const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;if(!iw||!ih)return false;const scale=Math.min(w/iw,h/ih);ctx.drawImage(img,x+(w-iw*scale)/2,y+(h-ih*scale)/2,iw*scale,ih*scale);return true;}
function initials(v){const a=clean(v).split(/\s+/).filter(Boolean);return (a.length===1?a[0].slice(0,2):a.slice(0,2).map(x=>x[0]).join('')).toUpperCase()||'—';}
function crest(ctx,img,label,cx,cy){ctx.save();ctx.shadowColor='#684C241A';ctx.shadowBlur=22;panel(ctx,cx-82,cy-82,164,164,'#FFFFFF','#D8C8AE',33);ctx.restore();
 if(!contained(ctx,img,cx-60,cy-60,120,120))text(ctx,initials(label),cx,cy,{size:52,weight:900,color:'#684C24',align:'center',italic:true});}
function draw(canvas,p,assets={}){
 canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas indisponível.');
 const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,'#FDFCF9');g.addColorStop(.4,'#F4EEE3');g.addColorStop(1,'#FDFCF9');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 const glow=ctx.createRadialGradient(910,30,20,910,30,650);glow.addColorStop(0,'#C6AD8033');glow.addColorStop(1,'#C6AD8000');ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
 ctx.strokeStyle='#D8C8AE';ctx.lineWidth=2;rr(ctx,18,18,W-36,H-36,24);ctx.stroke();
 ctx.save();rr(ctx,48,42,76,76,18);ctx.clip();ctx.fillStyle='#F4EEE3';ctx.fillRect(48,42,76,76);if(!contained(ctx,assets.brand,48,42,76,76))text(ctx,'SB',86,80,{size:31,weight:900,italic:true,align:'center'});ctx.restore();
 text(ctx,'SUPER BETS',142,65,{size:39,weight:900,italic:true});text(ctx,p.prediction_mode==='LIVE'?'PROGNÓSTICO AO VIVO':'PROGNÓSTICO PÚBLICO',144,105,{size:19,weight:700,color:p.prediction_mode==='LIVE'?'#94323C':'#684C24'});
 text(ctx,'PUBLICADO',1023,64,{size:18,weight:700,color:'#574F42',align:'right'});text(ctx,stamp(p.created_at),1023,100,{size:28,weight:800,align:'right'});
 panel(ctx,42,144,996,355,'#FFFFFF','#D8C8AE',24);
 fitted(ctx,p.prediction_mode==='LIVE'?[p.league||'Competição',clean(p.live_moment),`${p.live_home_score}–${p.live_away_score} na publicação`].filter(Boolean).join(' · '):p.league||'Competição',540,184,920,{size:29,min:20,maxLines:1,color:'#684C24',align:'center',weight:700});
 ctx.strokeStyle='#E3D8C6';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(76,216);ctx.lineTo(1004,216);ctx.stroke();
 const pair=teams(p.match);
 if(pair){crest(ctx,assets.home,pair[0],286,313);crest(ctx,assets.away,pair[1],794,313);panel(ctx,495,284,90,58,'#F4EEE3','#D8C8AE',20);text(ctx,'VS',540,313,{size:25,weight:850,align:'center',color:'#684C24'});fitted(ctx,pair[0],286,448,430,{size:41,min:27,maxLines:2,align:'center'});fitted(ctx,pair[1],794,448,430,{size:41,min:27,maxLines:2,align:'center'});}
 else {fitted(ctx,p.match||'Jogo',540,345,904,{size:57,min:29,maxLines:3,align:'center'});}
 const selectGrad=ctx.createLinearGradient(42,526,1038,720);selectGrad.addColorStop(0,'#FFFFFF');selectGrad.addColorStop(1,'#FAF4E9');panel(ctx,42,523,996,199,selectGrad,'#D8C8AE',24);
 text(ctx,'SELEÇÃO',76,558,{size:20,weight:750,color:'#684C24'});fitted(ctx,p.selection||'—',76,624,675,{size:48,min:25,maxLines:2});fitted(ctx,p.market||'Mercado não indicado',76,689,675,{size:23,min:17,maxLines:1,color:'#574F42',weight:550});
 panel(ctx,796,542,219,161,'#E8D8B9','#C6AD80',20);text(ctx,'ODD PUBLICADA',905,574,{size:17,weight:750,color:'#684C24',align:'center'});const odds=Number(p.odds);fitted(ctx,Number.isFinite(odds)&&odds>1?odds.toFixed(2):'—',905,643,198,{size:73,min:39,maxLines:1,align:'center',weight:900,color:'#302D28'});
 text(ctx,'@SuperBetsPT',50,763,{size:24,weight:800,color:'#684C24'});text(ctx,'18+ · Joga com responsabilidade',1030,763,{size:20,weight:500,color:'#574F42',align:'right'});
 return canvas;
}
async function render(canvas,p,bearer,opts){const assets=await resolveAssets(p,bearer,opts);draw(canvas,p,assets);return assets;}
async function encode(p,bearer,opts){const canvas=document.createElement('canvas');await render(canvas,p,bearer,opts);for(const quality of [.91,.84,.74]){const data=canvas.toDataURL('image/jpeg',quality);if(data.startsWith('data:image/jpeg;base64,')&&data.length<=530000)return data;}throw Error('Não foi possível gerar uma imagem compatível.');}
window.SBTelegramCard={draw,render,encode,teams,teamKey,matchCrests,logoPath};
})();
