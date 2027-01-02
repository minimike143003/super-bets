/* SUPER BETS PWA — versioned public page shells, live data always fetched separately. */
const PAGES=new Set(['/','/index.html','/jogos','/jogos.html','/profile','/profile.html','/live','/live.html','/privacidade.html','/termos.html','/contacto.html','/jogo-responsavel.html']);
const OFFLINE=`<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#FAF8F3"><title>Sem ligação | SUPER BETS</title><style>body{margin:0;min-height:100vh;min-height:100dvh;background:#FAF8F3;color:#25282E;display:grid;place-items:center;font:16px system-ui,sans-serif}main{box-sizing:border-box;width:min(92%,420px);padding:30px;border:1px solid #D9CBB3;border-radius:20px;background:#fff;text-align:center}.brand{display:inline-grid;place-items:center;width:70px;height:70px;border-radius:19px;background:linear-gradient(145deg,#F9F5EC,#E1D2B8);color:#684C24;font-size:30px;font-weight:900;font-style:italic}h1{font-size:24px}p{color:#574F42;line-height:1.55}button{padding:13px 22px;min-height:44px;background:#E1D2B8;border:1px solid #C6AD80;border-radius:10px;color:#302D28;font:700 15px system-ui;cursor:pointer}button:focus-visible{outline:2px solid #684C24;outline-offset:3px}</style></head><body><main><span class="brand">SB</span><h1>Sem ligação à internet</h1><p>Os jogos, prognósticos e dados da tua conta precisam de uma ligação ativa. Volta a ligar-te para veres informação atualizada.</p><button type="button" onclick="location.reload()">Tentar novamente</button></main></body></html>`;
// Only bundled, public documents. Never cache APIs, private profile/admin, auth
// callbacks, or cross-origin responses. Strictly public deep links may READ
// the canonical static shell, but their responses are never written to it.
const SHELL_CACHE='sb-public-shell-v46-e41f4d70014c', SHELL_MAX_AGE=86400000, SHELL_FRESH_AGE=75000;
const PUBLIC_SHELLS=new Set(['/','/index.html','/jogos','/jogos.html']);
const shellURL=u=>u.origin===self.location.origin&&PUBLIC_SHELLS.has(u.pathname)&&!u.search;
const canonicalShell=path=>path==='/'||path==='/index.html'?'/':'/jogos';
// Only recognised sports parameters use an existing public shell. Unknown,
// duplicated, credential/recovery and account parameters always use the network.
function publicQueryShell(u){
 if(u.origin!==self.location.origin||!PUBLIC_SHELLS.has(u.pathname)||!u.search||u.search.length>700)return null;
 const root=canonicalShell(u.pathname)==='/',seen=new Set();
 const slug=/^[a-zA-Z0-9_-]{1,160}$/;
 for(const [key,value] of u.searchParams){
  if(seen.has(key)||!value)return null;seen.add(key);
  if(root){if(!((key==='news'&&value==='transfers')||(key==='prediction'&&/^[1-9]\d{0,14}$/.test(value))))return null;continue;}
  const valid=key==='sport'?['football','basketball'].includes(value):
   key==='date'?/^\d{4}-\d{2}-\d{2}$/.test(value):
   key==='status'?['all','live','upcoming','finished'].includes(value):
   ['match','matchId','matchSlug','club','player'].includes(key)?slug.test(value):
   key==='league'?/^[\p{L}\p{N} ._'’|&()/-]{1,150}$/u.test(value):
   key==='leagueview'?value==='favorites':
   key==='hub'?['mine','search','compare'].includes(value):
   key==='tab'?['overview','matches','fixtures','results','standings','squad','transfers','stats','summary','h2h','lineups','odds','statistics'].includes(value):false;
  if(!valid)return null;
 }
 if(root&&seen.size!==1)return null;
 return new URL(canonicalShell(u.pathname),u.origin);
}

const shellKey=u=>new Request(u.origin+canonicalShell(u.pathname),{credentials:'omit'});
// Versioned public static CSS and JavaScript only. Never intercept API calls, account data or arbitrary assets.
const STYLE_CACHE='sb-style-bundles-v33-1b5eccc26432', STYLE_FRESH_AGE=300000;
const STYLE_BUNDLES=new Set(['/pwa/sports-layout-v1.css','/pwa/app-v7.js','/pwa/notifications-v1.js','/pwa/notifications-v1.css','/pwa/app-v6.css','/pwa/install-v5.js','/pwa/public-fixture-cache-v1.js','/pwa/home-base-v1.css','/pwa/home-finish-v1.css','/pwa/games-base-v1.css','/pwa/games-finish-v4.css','/pwa/home-runtime-v10.js','/pwa/home-matchday-v3.js','/pwa/home-matchday-v1.css','/pwa/home-personal-v1.css','/pwa/public-insights-v1.css','/pwa/predictions-vip-v1.css','/pwa/news-runtime-v3.js','/pwa/newsroom-v4.css','/pwa/games-runtime-v14.js','/pwa/match-series-v2.js','/pwa/match-series-v2.css','/pwa/match-journey-v1.js','/pwa/match-journey-v1.css','/pwa/match-context-v1.js','/pwa/match-centre-v3.css','/pwa/games-account-v2.js','/pwa/sports-hub-v3.css','/pwa/sports-hub-v7.js','/pwa/compact-polish-v1.css','/pwa/compact-polish-v2.css','/pwa/brand-icon-v3.css','/pwa/home-matchday-v4.js','/pwa/app-pull-refresh-v1.css','/pwa/app-pull-refresh-v1.js','/pwa/app-health-v1.css','/pwa/app-health-v1.js','/pwa/saved-sync-v1.js','/pwa/saved-sync-v1.css','/pwa/league-favorites-v1.js','/pwa/league-favorites-v1.css']);
// Fingerprints are Git blob prefixes: only exact, known public asset URLs are immutable.
const ASSET_VERSIONS=Object.freeze({"/pwa/account-password-v1.css":"5015622940a4","/pwa/account-password-v1.js":"61f5e6145607","/pwa/app-health-v1.css":"95cb0d6b093f","/pwa/app-health-v1.js":"3591c100994b","/pwa/app-pull-refresh-v1.css":"b3bf535bee7c","/pwa/app-pull-refresh-v1.js":"8b2108f7a957","/pwa/app-v6.css":"059fa9a735b3","/pwa/app-v7.js":"e6c62b53fcb9","/pwa/brand-icon-v3.css":"e7758a31591c","/pwa/compact-polish-v1.css":"4577f804146d","/pwa/compact-polish-v2.css":"5750f66ec119","/pwa/competition-centre-v2.css":"ebdf62f4830f","/pwa/competition-tables-champagne-v1.css":"42bae1cb6202","/pwa/entities.css":"9f139b3cde96","/pwa/entities.js":"8d66d08e1304","/pwa/entity-champagne-v1.css":"c6e2b870d57b","/pwa/games-account-v2.js":"5a7d84a5e72a","/pwa/games-base-v1.css":"aa44429495ba","/pwa/games-finish-v4.css":"fd6cd40ebeb6","/pwa/games-runtime-v14.js":"14ff371246b6","/pwa/games-simple-v1.css":"0f301ae62d30","/pwa/home-base-v1.css":"4b3d8cf478ff","/pwa/home-day-centre-v1.css":"23e389e14cba","/pwa/home-finish-v1.css":"0148989e1ad5","/pwa/home-first-impression-v1.css":"cf348fd1b87f","/pwa/home-matchday-v1.css":"fddb02c9fd60","/pwa/home-matchday-v4.js":"8fe316b4e12d","/pwa/home-personal-v1.css":"b838269dc490","/pwa/home-runtime-v10.js":"3fb5de38c79d","/pwa/install-v5.js":"3193b38cf298","/pwa/league-favorites-v1.css":"3115b0a2b3a3","/pwa/league-favorites-v1.js":"5bcc3aa56015","/pwa/match-centre-v3.css":"7a5867b8d3da","/pwa/match-centre-v4.css":"1e187d27ae54","/pwa/match-context-v1.js":"8ef7a795094e","/pwa/match-data-champagne-v1.css":"01e7747fbc39","/pwa/match-events-champagne-v1.css":"94828e3dbabe","/pwa/match-journey-v1.css":"d00e8db4d717","/pwa/match-journey-v1.js":"6e46bee1def7","/pwa/match-series-v2.css":"3b9a1dda777d","/pwa/match-series-v2.js":"604b4daf7e10","/pwa/match-simple-v1.css":"b9129e8b2939","/pwa/news-runtime-v3.js":"a5578cc61f1c","/pwa/newsroom-v4.css":"67c9bb2fc632","/pwa/notifications-v1.css":"13abdaec01b7","/pwa/notifications-v1.js":"a4e93ea9ef13","/pwa/personal-hub-v1.css":"da6262974f46","/pwa/personal-hub-v1.js":"6366f858129f","/pwa/predictions-vip-v1.css":"beaf0cf2bc20","/pwa/public-fixture-cache-v1.js":"2d1d8d1d9760","/pwa/public-insights-v1.css":"64f42bfdafa8","/pwa/saved-sync-v1.css":"4e1928f240ca","/pwa/saved-sync-v1.js":"9cac321a6a85","/pwa/site-information-v1.css":"14c98b5bade0","/pwa/sports-hub-v3.css":"a041f16dbf04","/pwa/sports-hub-v7.js":"d02c77fa7c90","/pwa/sports-layout-v1.css":"f664808da87c","/pwa/theme-ivory-v1.css":"4cb3e96dedec","/pwa/theme-ivory-v1.js":"e43536c56c7a","/pwa/vip-insights-v1.css":"d401b3aee8c8","/pwa/vip-insights-v1.js":"e33792c493b9","/pwa/vip-launch-v1.css":"df3017d6653f","/pwa/vip-launch-v1.js":"8cb49154f69e","/pwa/vip-library-v1.js":"a52ba349fd3a","/pwa/vip-members-v1.css":"1b98efcc650c","/pwa/vip-members-v1.js":"b40f44acd172"});
const versionedAsset=u=>Object.prototype.hasOwnProperty.call(ASSET_VERSIONS,u.pathname)&&u.search==='?v='+ASSET_VERSIONS[u.pathname];
const versionedPath=p=>ASSET_VERSIONS[p]?p+'?v='+ASSET_VERSIONS[p]:p;
const stylePending=new Map();
// Public CSS/JS are cached by exact URL, with bounded freshness. Never migrate
// older bundles by filename: the same path may have changed between releases.
const assetKey=url=>new Request(url.href,{credentials:'omit'});
async function networkStyle(url,priority='auto',cache=null){
 const key=assetKey(url);
 if(stylePending.has(url.href))return (await stylePending.get(url.href)).clone();
 const work=(async()=>{
  const response=await fetch(key,{priority,cache:'no-cache'});
  if(cache&&response.ok&&!response.redirected&&(url.pathname.endsWith('.js')?/javascript|ecmascript/i.test(response.headers.get('Content-Type')||''):response.headers.get('Content-Type')?.includes('text/css'))){
   try{
    const copy=response.clone(),headers=new Headers(copy.headers);
    headers.delete('Content-Encoding');headers.delete('Content-Length');headers.set('X-SB-Asset-Time',String(Date.now()));
    await cache.put(key,new Response(copy.body,{status:response.status,headers}));
   }catch{}
  }
  return response;
 })();
 stylePending.set(url.href,work);
 try{return (await work).clone();}finally{stylePending.delete(url.href);}
}
async function getStyle(url,priority='auto'){
 let cache,hit;
 try{cache=await caches.open(STYLE_CACHE);hit=await cache.match(assetKey(url));}catch{}
 if(!hit)return {response:await networkStyle(url,priority,cache),background:Promise.resolve()};
 // A content fingerprint changes with every asset edit. Return the exact cached
 // revision instantly; the bounded legacy policy remains for unversioned scripts.
 if(versionedAsset(url))return {response:hit,background:Promise.resolve()};
 const at=Number(hit.headers.get('X-SB-Asset-Time'));
 if(at>0&&Date.now()-at>=0&&Date.now()-at<STYLE_FRESH_AGE)return {response:hit,background:Promise.resolve()};
 const background=networkStyle(url,'low',cache).then(response=>response.ok?response:null).catch(()=>null);
 // Give a fast revalidation a chance, but never block navigation on a slow connection.
 const fresh=await Promise.race([background,new Promise(resolve=>setTimeout(()=>resolve(null),220))]);
 return {response:fresh||hit,background};
}
async function warmStyles(path){
 // The shell lists the exact versioned resources for its own page. Only
 // known local CSS/JS are eligible; no CDN, images, API or account data.
 const u=new URL(path,self.location.origin),hit=await readShell(u);
 if(!hit)return;
 const html=await hit.text(),paths=[];
 for(const m of html.matchAll(/(?:src|href)="(\/pwa\/[^"?]+\.(?:js|css)\?v=[a-f0-9]{12})"/g)){
  const asset=new URL(m[1],self.location.origin);
  if(versionedAsset(asset)&&!paths.includes(asset.href))paths.push(asset.href);
 }
 // Render-blocking CSS first; bounded batches avoid saturating the radio.
 paths.sort((a,b)=>Number(new URL(b).pathname.endsWith('.css'))-Number(new URL(a).pathname.endsWith('.css')));
 for(let i=0;i<paths.length;i+=3)await Promise.allSettled(paths.slice(i,i+3).map(async p=>{
  const result=await getStyle(new URL(p),'low');await result.background;
 }));
}
async function cleanStyleCache(){
 const oldNames=(await caches.keys()).filter(key=>key.startsWith('sb-style-bundles-')&&key!==STYLE_CACHE);
 const current=await caches.open(STYLE_CACHE);
 for(const name of oldNames){
  if(/^sb-style-bundles-v33-[a-f0-9]{12}$/.test(name)){
   try{
    const prior=await caches.open(name);
    await Promise.allSettled(Object.keys(ASSET_VERSIONS).map(async path=>{
     const u=new URL(versionedPath(path),self.location.origin),key=assetKey(u);
     if(await current.match(key))return;
     const hit=await prior.match(key);
     if(!hit?.ok||!hit.headers.get('X-SB-Asset-Time'))return;
     const type=hit.headers.get('Content-Type')||'';
     if(!(path.endsWith('.js')?/javascript|ecmascript/i.test(type):type.includes('text/css')))return;
     await current.put(key,hit);
    }));
   }catch{}
  }
  await caches.delete(name);
 }
}
async function readShell(url){
 try{const cache=await caches.open(SHELL_CACHE),hit=await cache.match(shellKey(url));
  if(!hit)return null;const stored=Number(hit.headers.get('X-SB-Shell-Time'));
  if(!Number.isFinite(stored)||stored<=0||Date.now()-stored<0||Date.now()-stored>=SHELL_MAX_AGE){await cache.delete(shellKey(url));return null;}
  return hit;
 }catch{return null;}
}
async function storeShell(url,response){
 if(!shellURL(url)||!response.ok||response.redirected||response.status!==200||
    !response.headers.get('Content-Type')?.includes('text/html')||/\b(?:private|no-store)\b/i.test(response.headers.get('Cache-Control')||''))return;
 const finalUrl=response.url?new URL(response.url):url;
 if(!shellURL(finalUrl)||canonicalShell(finalUrl.pathname)!==canonicalShell(url.pathname))return;
 const copy=response.clone(),headers=new Headers(copy.headers);
 headers.delete('Content-Encoding');headers.delete('Content-Length');headers.set('X-SB-Shell-Time',String(Date.now()));
 const cache=await caches.open(SHELL_CACHE);
 await cache.put(shellKey(url),new Response(copy.body,{status:200,headers}));
}
const documentWarmPending=new Map();
async function warmPublicDocument(u){
 if(!shellURL(u))return;
 const key=canonicalShell(u.pathname);
 if(documentWarmPending.has(key))return documentWarmPending.get(key);
 const work=(async()=>{
  const hit=await readShell(u);
  if(hit&&Date.now()-Number(hit.headers.get('X-SB-Shell-Time'))<SHELL_FRESH_AGE)return;
  try{const response=await fetch(u.href,{credentials:'omit',cache:'no-store',priority:'low'});await storeShell(u,response);}catch{}
 })();
 documentWarmPending.set(key,work);
 try{await work;}finally{documentWarmPending.delete(key);}
}
const warmPending=new Map();
let warmQueue=Promise.resolve();
async function warmShell(path){
 const u=new URL(path,self.location.origin);if(!shellURL(u))return;
 if(warmPending.has(path))return warmPending.get(path);
 // One speculative download batch at a time, even when both app screens are warmed.
 const work=warmQueue.then(async()=>{await warmPublicDocument(u);await warmStyles(path);});
 warmQueue=work.catch(()=>{});warmPending.set(path,work);try{await work;}finally{warmPending.delete(path);}
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 try{if(self.registration.navigationPreload)await self.registration.navigationPreload.enable();}catch{}
 try{for(const key of await caches.keys())if(key.startsWith('sb-public-shell-')&&key!==SHELL_CACHE)await caches.delete(key);}catch{}
 try{await cleanStyleCache();}catch{}
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data?.type!=='SB_WARM_PUBLIC_PAGE'||!event.source?.url)return;
 const source=new URL(event.source.url);if(source.origin!==self.location.origin)return;
 const path=event.data.path;if(path!=='/'&&path!=='/jogos')return;
 event.waitUntil(warmShell(path));
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);if(url.origin!==self.location.origin)return;
 if((request.destination==='style'||request.destination==='script')&&(versionedAsset(url)||(!url.search&&STYLE_BUNDLES.has(url.pathname)))){
  const result=getStyle(url);
  event.respondWith(result.then(x=>x.response).catch(()=>fetch(request)));
  event.waitUntil(result.then(x=>x.background).catch(()=>{}));
  return;
 }
 if(request.mode!=='navigate')return;
 const publicPage=shellURL(url),queryShell=publicQueryShell(url);
 const network=Promise.resolve(event.preloadResponse).catch(()=>null).then(preload=>preload||fetch(request,PAGES.has(url.pathname)?{cache:'no-store'}:undefined));
 // Cache hits return immediately; network preload refreshes the shell for next time.
 // Expired/missing entries and all non-public routes always wait for the network.
 if(publicPage)event.waitUntil(network.then(response=>storeShell(url,response)).catch(()=>{}));
 // Deep links reuse only the already-cached canonical document. On a cold visit
 // the real navigation proceeds; warm the canonical URL separately in the background.
 const queryHit=queryShell?readShell(queryShell):null;
 if(queryHit)network.catch(()=>{});
 if(queryHit)event.waitUntil(queryHit.then(hit=>hit?warmPublicDocument(queryShell):network.then(response=>response.ok?warmPublicDocument(queryShell):null)).catch(()=>{}));
 event.respondWith((async()=>{
  if(queryHit&&request.cache!=='reload'&&request.cache!=='no-cache'){const hit=await queryHit;if(hit)return hit;}
  if(publicPage){const hit=await readShell(url);if(hit){if(request.cache==="reload"||request.cache==="no-cache"){try{const fresh=await network;return fresh.ok?fresh:hit;}catch{return hit;}}return hit;}}
  try{return await network;}catch(error){if(!PAGES.has(url.pathname))throw error;
   return new Response(OFFLINE,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  }
 })());
});

/* Native web push: display only bounded text and same-origin links. */
function pushDestination(value){try{const u=new URL(String(value||'/'),self.location.origin);if(u.origin!==self.location.origin)return '/';if(u.pathname==='/'||u.pathname==='/index.html')return u.hash==='#vip'?'/#vip':'/#home';if(u.pathname==='/jogos'||u.pathname==='/jogos.html')return '/jogos#favoritos';}catch{}return '/';}
/* Public game push history only. Never persist VIP/account push payloads. */
const PUBLIC_PUSH_DB='sb-public-push-history-v1',PUBLIC_PUSH_TTL=14*86400000;
function publicPushDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(PUBLIC_PUSH_DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('rows'))r.result.createObjectStore('rows',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function publicPushRows(db,mode,operation){return new Promise((resolve,reject)=>{const tx=db.transaction('rows',mode),store=tx.objectStore('rows');let result;operation(store,v=>result=v);tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
async function recordPublicPush(p,title,body){if(typeof p.tag!=='string'||!p.tag.startsWith('match-')||pushDestination(p.url)!=='/jogos#favoritos')return;const tag=p.tag.slice(0,200),score=tag.match(/^match-([a-z0-9_-]{1,160})-score-(\d{1,3})-(\d{1,3})$/i),id=score?'m:football:'+score[1]+':score:'+score[2]+'-'+score[3]:'push:'+tag,record={id,category:'game',kind:score?'goal':'push',title, message:body,at:Date.now(),read:false,url:'/jogos#favoritos'};try{const db=await publicPushDB();try{await publicPushRows(db,'readwrite',(store,done)=>{const r=store.getAll();r.onsuccess=()=>{const rows=r.result||[],existing=rows.find(x=>x.id===id);if(!existing)store.put(record);const keep=[...(existing?[]:[record]),...rows].filter(x=>Date.now()-x.at<PUBLIC_PUSH_TTL).sort((a,b)=>b.at-a.at).slice(0,100);const keys=new Set(keep.map(x=>x.id));for(const row of rows)if(!keys.has(row.id))store.delete(row.id);done(true);};});}finally{db.close();}const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const c of clients)if(new URL(c.url).origin===self.location.origin)c.postMessage({type:'SB_PUBLIC_PUSH_HISTORY',rows:[record]});}catch{}}
self.addEventListener('message',event=>{const type=event.data?.type;if(!['SB_READ_PUBLIC_PUSH_HISTORY','SB_CLEAR_PUBLIC_PUSH_HISTORY'].includes(type)||!event.source?.url)return;try{if(new URL(event.source.url).origin!==self.location.origin)return;}catch{return;}event.waitUntil((async()=>{try{const db=await publicPushDB();try{if(type==='SB_CLEAR_PUBLIC_PUSH_HISTORY'){await publicPushRows(db,'readwrite',(store,done)=>{store.clear();done(true);});return;}const rows=await publicPushRows(db,'readonly',(store,done)=>{const r=store.getAll();r.onsuccess=()=>done((r.result||[]).filter(x=>Date.now()-x.at<PUBLIC_PUSH_TTL).sort((a,b)=>b.at-a.at).slice(0,100));});event.ports?.[0]?.postMessage({type:'SB_PUBLIC_PUSH_HISTORY',rows});}finally{db.close();}}catch{event.ports?.[0]?.postMessage({type:'SB_PUBLIC_PUSH_HISTORY',rows:[]});}})());});
self.addEventListener('push',event=>{
 let p={};try{p=event.data?.json()||{};}catch{}
 const title=String(p.title||'SUPER BETS').slice(0,90),body=String(p.body||'Tens uma nova atualização.').slice(0,240);
 const options={body,icon:'/pwa/champagne-icon-192.png?v=sb4',badge:'/pwa/champagne-icon-192.png?v=sb4',data:{url:pushDestination(p.url)}};
 if(typeof p.tag==='string'&&p.tag)options.tag=p.tag.slice(0,100);
 event.waitUntil(Promise.allSettled([self.registration.showNotification(title,options),recordPublicPush(p,title,body)]));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();const target=new URL(pushDestination(event.notification.data?.url),self.location.origin).href;
 event.waitUntil((async()=>{const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of windows){if(new URL(client.url).origin===self.location.origin&&!/^\/admin(?:[\/.]|$|-app(?:\/|$))/.test(new URL(client.url).pathname)&&'focus' in client){try{await client.navigate(target);return await client.focus();}catch{}}}return self.clients.openWindow(target);})());
});

