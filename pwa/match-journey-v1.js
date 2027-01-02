/* SUPER BETS — recent public matches & direct match sharing. No account data or network requests. */
(()=>{
'use strict';
const KEY='sb_recent_public_matches_v1', MAX=8, TTL=14*86400000;
const pick=(v,max=120)=>String(v&&typeof v==='object'?v.name||v.title||v.label||'':v??'').trim().slice(0,max);
const idOf=(v,max)=>{const s=pick(v,max+1);return new RegExp('^[a-zA-Z0-9_-]{1,'+max+'}$').test(s)?s:'';};
const logoOf=v=>{try{const u=new URL(String(v||''));return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=600?u.href:'';}catch{return '';}};
const dateOf=v=>{const s=String(v||'').trim();if(/^\d{4}-\d{2}-\d{2}$/.test(s)){const d=new Date(s);return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:'';}const d=new Date(s);if(!s||!Number.isFinite(+d))return '';const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`;};
const placeholder=/^equipa (?:da casa|casa|visitante|da visita)$/i;
function normalize(raw,at=Date.now()){
 if(!raw||typeof raw!=='object')return null;
 const id=idOf(raw.matchId||raw.id,100),slug=idOf(raw.matchSlug||raw.slug,160),sport=raw.matchSport||raw.sport;
 if(!['football','basketball'].includes(sport)||(!id&&!slug))return null;
 return {id,slug,sport,home:pick(raw.home,100),away:pick(raw.away,100),competition:pick(raw.competition||'Jogo'),homeLogo:logoOf(raw.homeLogo||raw.home_logo),awayLogo:logoOf(raw.awayLogo||raw.away_logo),date:dateOf(raw.date||raw.kickoff||raw.time),at};
}
const same=(a,b)=>a.sport===b.sport&&!!((a.id&&b.id&&a.id===b.id)||(!a.id||!b.id)&&a.slug&&a.slug===b.slug);
const hasNames=m=>!!(m.home&&m.away&&!placeholder.test(m.home)&&!placeholder.test(m.away));
function cleanList(raw,now=Date.now()){
 const clean=[];for(const m of (Array.isArray(raw)?raw:[]).slice(0,MAX*3)){
  if(!m||typeof m.at!=='number'||m.at>now||now-m.at>=TTL)continue;
  const n=normalize(m,m.at);if(n&&hasNames(n))clean.push(n);
 }
 const unique=[];for(const m of clean.sort((a,b)=>b.at-a.at))if(!unique.some(x=>same(x,m)))unique.push(m);
 return unique.slice(0,MAX);
}
function read(){try{return cleanList(JSON.parse(localStorage.getItem(KEY)||'[]'));}catch{return [];}}
let history=read(),current=null,rendered='',expanded=false,feedbackTimer;
function store(items){history=cleanList(items);try{localStorage.setItem(KEY,JSON.stringify(history));}catch{}render();}
function remember(m){if(!m||!hasNames(m))return;const old=history.find(x=>same(x,m));const item={...m,id:m.id||old?.id||'',slug:m.slug||old?.slug||'',competition:m.competition==='Jogo'&&old?old.competition:m.competition,homeLogo:m.homeLogo||old?.homeLogo||'',awayLogo:m.awayLogo||old?.awayLogo||'',date:m.date||old?.date||''};store([item,...history.filter(x=>!same(x,item))]);}
function matchURL(m){const q=new URLSearchParams({sport:m.sport,match:m.id||m.slug});if(m.id)q.set('matchId',m.id);if(m.slug)q.set('matchSlug',m.slug);if(m.date)q.set('date',m.date);return '/jogos?'+q.toString();}
const el=(tag,cls,label)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n;};
const svg=(kind)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('width','18');s.setAttribute('height','18');s.setAttribute('aria-hidden','true');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.8');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',kind==='bell'?'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4':kind==='share'?'M12 16V3m-5 5 5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6':kind==='copy'?'M8 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3M11 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z':'M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z');s.append(p);return s;};
function crest(name,logo){const wrap=el('span','sbj-crest',name.split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase());wrap.setAttribute('aria-hidden','true');if(logo){const img=el('img');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.addEventListener('load',()=>wrap.classList.add('has-logo'),{once:true});img.addEventListener('error',()=>img.remove(),{once:true});img.src=logo;wrap.append(img);}return wrap;}
function entry(m){const a=el('a','sbj-card');a.href=matchURL(m);a.dataset.sbjKey=m.sport+':'+(m.id||m.slug);a.setAttribute('aria-label',`${m.home} – ${m.away}, abrir centro de jogo`);const meta=el('div','sbj-meta');meta.append(el('span','',m.competition),el('span','',m.date?new Intl.DateTimeFormat('pt-PT',{day:'2-digit',month:'2-digit',timeZone:'UTC'}).format(new Date(m.date)):(m.sport==='football'?'Futebol':'Basquetebol')));const teams=el('div','sbj-teams');for(const [name,logo] of [[m.home,m.homeLogo],[m.away,m.awayLogo]]){const row=el('div','sbj-team');row.append(crest(name,logo),el('strong','',name));teams.append(row);}const arrow=el('span','sbj-arrow','›');arrow.setAttribute('aria-hidden','true');a.append(meta,teams,arrow);a.addEventListener('click',e=>{if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||!window.SBOpenEntityMatch)return;e.preventDefault();window.SBOpenEntityMatch({id:m.id,slug:m.slug,home:m.home,away:m.away,home_logo:m.homeLogo,away_logo:m.awayLogo,competition:m.competition,date:m.date},m.sport,a);});return a;}
function render(){const host=document.getElementById('sbRecentMatches');if(!host)return;const inGames=!host.hasAttribute('data-sb-view'),sig=JSON.stringify([history,expanded,inGames]);if(sig===rendered)return;rendered=sig;host.hidden=!history.length;if(!history.length){host.replaceChildren();return;}const head=el('div','sbj-head'),title=el('div','sbj-title');title.append(svg('clock'));const copy=el('div');copy.append(el('h2','','Continuar a acompanhar'),el('p','','Jogos que consultaste recentemente'));title.append(copy);head.append(title);if(inGames){const toggle=el('button','sbj-toggle',expanded?'Recolher':'Ver '+history.length+(history.length===1?' jogo':' jogos'));toggle.type='button';toggle.setAttribute('aria-expanded',String(expanded));toggle.addEventListener('click',()=>{expanded=!expanded;render();host.querySelector('.sbj-toggle')?.focus();});head.append(toggle);if(!expanded){host.replaceChildren(head);host.classList.add('sbj-collapsed');return;}}host.classList.remove('sbj-collapsed');const clear=el('button','sbj-clear','Limpar');clear.type='button';clear.setAttribute('aria-label','Limpar jogos consultados neste dispositivo');clear.addEventListener('click',()=>{store([]);document.getElementById('sbRecentCleared')?.remove();const info=el('p','sbj-cleared','Histórico local limpo.');info.id='sbRecentCleared';info.setAttribute('role','status');host.after(info);setTimeout(()=>info.remove(),3500);});head.append(clear);const grid=el('div','sbj-grid');history.slice(0,expanded?MAX:3).forEach(m=>grid.append(entry(m)));host.replaceChildren(head,grid);if(!inGames&&history.length>3){const more=el('button','sbj-more',expanded?'Mostrar menos':'Ver todos os '+history.length+' jogos');more.type='button';more.setAttribute('aria-expanded',String(expanded));more.addEventListener('click',()=>{expanded=!expanded;render();host.querySelector('.sbj-more')?.focus();});host.append(more);}}
function refreshHistory(){history=read();render();}
function feedback(message){const status=document.getElementById('sbMatchShareStatus');if(!status)return;status.textContent=message;clearTimeout(feedbackTimer);feedbackTimer=setTimeout(()=>{if(status.textContent===message)status.textContent='';},4500);}
function showManual(url){const input=document.getElementById('sbMatchShareUrl');if(!input)return;input.hidden=false;input.value=url;input.focus();input.select();feedback('Seleciona e copia o link.');}
async function share(copyOnly=false){const m=current;if(!m)return;const url=new URL(matchURL(m),location.origin).href,title=hasNames(m)?`${m.home} – ${m.away} | SUPER BETS`:'Centro de jogo | SUPER BETS';if(!copyOnly&&typeof navigator.share==='function'){try{await navigator.share({title,url});if(current===m)feedback('Link partilhado.');return;}catch(e){if(e?.name==='AbortError')return;}}
 try{if(!navigator.clipboard?.writeText)throw new Error('clipboard unavailable');await navigator.clipboard.writeText(url);if(current===m)feedback('Link copiado!');}catch{if(current===m)showManual(url);}}
function setActions(open){const button=document.getElementById('sbMatchActionsToggle'),panel=document.getElementById('sbMatchActions');if(!button||!panel)return;button.setAttribute('aria-expanded',String(Boolean(open)));panel.hidden=!open;}
function setShare(){const row=document.getElementById('sbMatchShare');if(!row)return;row.hidden=!current;const toggle=document.getElementById('sbMatchActionsToggle');if(toggle)toggle.hidden=!current;setActions(false);document.getElementById('sbMatchTeamActions')?.replaceChildren();const shareBtn=document.getElementById('sbMatchShareNative');if(shareBtn)shareBtn.hidden=typeof navigator.share!=='function';const input=document.getElementById('sbMatchShareUrl');if(input){input.hidden=true;input.value='';}const status=document.getElementById('sbMatchShareStatus');if(status)status.textContent='';clearTimeout(feedbackTimer);}
function open(raw){current=normalize(raw);if(current){const old=history.find(x=>same(x,current));if(old){current={...current,id:current.id||old.id,slug:current.slug||old.slug,home:hasNames(current)?current.home:old.home,away:hasNames(current)?current.away:old.away,homeLogo:current.homeLogo||old.homeLogo,awayLogo:current.awayLogo||old.awayLogo,competition:current.competition==='Jogo'?old.competition:current.competition,date:current.date||old.date};}remember(current);}setShare();}
function refine(raw){if(!current)return;const m=normalize({...current,...raw,date:raw.date||current.date,at:current.at},current.at);if(!m||!same(current,m))return;const changed=JSON.stringify(current)!==JSON.stringify(m);current=m;if(changed)remember(current);}
function close(){current=null;setShare();}
// Extra controls mount only when the confirmed match shell is rendered. The
// direct-child observer never watches live stats, player rows or its own changes.
function mountMatchTools(){
 const content=document.getElementById('detailContent'),shell=content?.querySelector('.sb-match-centre-shell');
 const target=document.getElementById('sbMatchTeamActions');
 if(!shell){target?.replaceChildren();return;}
 if(!target&&shell.querySelector('.my-match-tools'))return;
 const hero=shell.querySelector('.match-hero'),row=el('div','my-match-tools');row.setAttribute('aria-label','Acompanhamento personalizado');
 for(const b of shell.querySelectorAll('.match-hero-team[data-sb-team]')){
  const c={slug:b.dataset.sbTeam,name:b.dataset.sbName,logo:b.dataset.sbLogo,sport:b.dataset.sbSport};
  if(!idOf(c.slug,160)||!c.name)continue;
  const item=el('div','my-team-tool');item.append(el('span','',c.name));const wrap=el('span');wrap.innerHTML=window.SBHub?.followButton?.(c)||'';if(!wrap.firstElementChild)continue;item.append(wrap);row.append(item);
 }
 if(target){target.replaceChildren();if(row.childElementCount)target.append(row);}
 else if(row.childElementCount)hero?.after(row);
}
function init(){const row=document.getElementById('sbMatchShare');if(row){const toggle=document.getElementById('sbMatchActionsToggle');toggle?.addEventListener('click',()=>setActions(toggle.getAttribute('aria-expanded')!=='true'));const btn=document.getElementById('sbMatchShareNative'),copy=document.getElementById('sbMatchShareCopy');btn.prepend(svg('share'));copy.prepend(svg('copy'));btn.addEventListener('click',()=>share(false));copy.addEventListener('click',()=>share(true));const alerts=document.getElementById('sbMatchAlerts');if(alerts){alerts.prepend(svg('bell'));alerts.addEventListener('click',()=>window.SBNotifications?.openPreferences?.(alerts));}setShare();}const content=document.getElementById("detailContent");if(content&&typeof MutationObserver==="function"){new MutationObserver(mountMatchTools).observe(content,{childList:true});mountMatchTools();}render();}
function restoreFocus(trigger){if(!trigger?.dataset?.sbjKey)return;const replacement=[...document.querySelectorAll('#sbRecentMatches [data-sbj-key]')].find(x=>x.dataset.sbjKey===trigger.dataset.sbjKey);(replacement||document.querySelector('#sbRecentMatches .sbj-toggle'))?.focus();}
window.SBMatchJourney={open,refine,close,restoreFocus};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.addEventListener('pageshow',refreshHistory);window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)refreshHistory();});
})();
