/* SUPER BETS PWA — short-lived public page shells, live data always fetched separately. */
const PAGES=new Set(['/','/index.html','/jogos','/jogos.html','/profile','/profile.html','/live','/live.html']);
const OFFLINE=`<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#070510"><title>Sem ligação | SUPER BETS</title><style>body{margin:0;min-height:100vh;min-height:100dvh;background:#0d0916;color:#f6eeff;display:grid;place-items:center;font:16px system-ui,sans-serif}main{box-sizing:border-box;width:min(92%,420px);padding:30px;border:1px solid #634483;border-radius:20px;background:#1a1226;text-align:center}.brand{display:inline-grid;place-items:center;width:70px;height:70px;border-radius:19px;background:linear-gradient(145deg,#d9a8ff,#8732d3);color:#160b22;font-size:30px;font-weight:900;font-style:italic}h1{font-size:24px}p{color:#cdbbdc;line-height:1.55}button{padding:13px 22px;min-height:44px;background:#58357b;border:1px solid #ab79db;border-radius:10px;color:#fff;font:700 15px system-ui;cursor:pointer}</style></head><body><main><span class="brand">SB</span><h1>Sem ligação à internet</h1><p>Os jogos, prognósticos e dados da tua conta precisam de uma ligação ativa. Volta a ligar-te para veres informação atualizada.</p><button type="button" onclick="location.reload()">Tentar novamente</button></main></body></html>`;
// Only bundled, public documents. Never cache APIs, private profile/admin, auth
// callbacks, URLs with query strings, or cross-origin responses.
const SHELL_CACHE='sb-public-shell-v30', SHELL_MAX_AGE=600000, SHELL_FRESH_AGE=75000;
const PUBLIC_SHELLS=new Set(['/','/index.html','/jogos','/jogos.html']);
const shellURL=u=>u.origin===self.location.origin&&PUBLIC_SHELLS.has(u.pathname)&&!u.search;
const canonicalShell=path=>path==='/'||path==='/index.html'?'/':'/jogos';
const shellKey=u=>new Request(u.origin+canonicalShell(u.pathname),{credentials:'omit'});
// Versioned public static CSS and JavaScript only. Never intercept API calls, account data or arbitrary assets.
const STYLE_CACHE='sb-style-bundles-v17';
const STYLE_BUNDLES=new Set(['/pwa/app-v6.js','/pwa/app-v6.css','/pwa/install-v5.js','/pwa/public-fixture-cache-v1.js','/pwa/home-base-v1.css','/pwa/home-finish-v1.css','/pwa/games-base-v1.css','/pwa/games-finish-v4.css','/pwa/home-runtime-v9.js','/pwa/home-matchday-v2.js','/pwa/home-matchday-v1.css','/pwa/home-personal-v1.css','/pwa/public-insights-v1.css','/pwa/predictions-vip-v1.css','/pwa/news-runtime-v1.js','/pwa/newsroom-v4.css','/pwa/games-runtime-v10.js','/pwa/match-journey-v1.js','/pwa/match-journey-v1.css','/pwa/match-context-v1.js','/pwa/match-centre-v3.css','/pwa/games-account-v1.js','/pwa/sports-hub-v3.css','/pwa/sports-hub-v5.js']);
const stylePending=new Map();
async function getStyle(url,priority='auto'){
 const key=new Request(url.href,{credentials:'omit'});
 if(stylePending.has(url.href)){const response=await stylePending.get(url.href);return response.clone();}
 const work=(async()=>{
  let cache;try{cache=await caches.open(STYLE_CACHE);const hit=await cache.match(key);if(hit)return hit;}catch{}
  const response=await fetch(key,{priority});
  if(cache&&response.ok&&!response.redirected&&(url.pathname.endsWith('.js')?/javascript|ecmascript/i.test(response.headers.get('Content-Type')||''):response.headers.get('Content-Type')?.includes('text/css')))try{await cache.put(key,response.clone());}catch{}
  return response;
 })();
 stylePending.set(url.href,work);
 try{return (await work).clone();}finally{stylePending.delete(url.href);}
}
async function warmStyles(path){
 const type=canonicalShell(path)==='/'?'home':'games';
 const bundle=[...STYLE_BUNDLES].filter(p=>p.includes('/'+type+'-')||p.includes('/sports-hub-')||p.includes('/app-v6')||p.includes('/install-v5')||p.includes('/public-fixture-cache-')||p.includes('/match-journey-')||(type==='games'&&p.includes('/match-'))||(type==='home'&&(p.includes('/newsroom-')||p.includes('/news-runtime-')||p.includes('/public-insights-')||p.includes('/predictions-vip-'))));
 // Two low-priority transfers at most, in the background rather than a burst competing with the page.
 for(let i=0;i<bundle.length;i+=2)await Promise.allSettled(bundle.slice(i,i+2).map(p=>getStyle(new URL(p,self.location.origin),'low')));
}
async function migrateStyleCache(){
 const keys=await caches.keys(),previous='sb-style-bundles-v16';
 if(keys.includes(previous)){
  const source=await caches.open(previous),dest=await caches.open(STYLE_CACHE);
  await Promise.allSettled([...STYLE_BUNDLES].map(async path=>{
   const request=new Request(new URL(path,self.location.origin),{credentials:'omit'});
   if(await dest.match(request))return;const hit=await source.match(request);if(hit&&hit.ok&&!hit.redirected)await dest.put(request,hit);
  }));
 }
 for(const key of keys)if(key.startsWith('sb-style-bundles-')&&key!==STYLE_CACHE)await caches.delete(key);
}
async function readShell(url){
 try{const cache=await caches.open(SHELL_CACHE),hit=await cache.match(shellKey(url));
  if(!hit)return null;const stored=Number(hit.headers.get('X-SB-Shell-Time'));
  if(!stored||Date.now()-stored>=SHELL_MAX_AGE){await cache.delete(shellKey(url));return null;}
  return hit;
 }catch{return null;}
}
async function storeShell(url,response){
 if(!shellURL(url)||!response.ok||response.redirected||response.status!==200||
    !response.headers.get('Content-Type')?.includes('text/html'))return;
 const finalUrl=response.url?new URL(response.url):url;
 if(!shellURL(finalUrl)||canonicalShell(finalUrl.pathname)!==canonicalShell(url.pathname))return;
 const copy=response.clone(),headers=new Headers(copy.headers);
 headers.delete('Content-Encoding');headers.delete('Content-Length');headers.set('X-SB-Shell-Time',String(Date.now()));
 const cache=await caches.open(SHELL_CACHE);
 await cache.put(shellKey(url),new Response(copy.body,{status:200,headers}));
}
const warmPending=new Map();
async function warmShell(path){
 const u=new URL(path,self.location.origin);if(!shellURL(u))return;
 if(warmPending.has(path))return warmPending.get(path);
 const work=(async()=>{const hit=await readShell(u);if(!hit||Date.now()-Number(hit.headers.get('X-SB-Shell-Time'))>=SHELL_FRESH_AGE){
  try{const response=await fetch(u.href,{credentials:'omit',cache:'no-store',priority:'low'});await storeShell(u,response);}catch{}}
  await warmStyles(path);
 })();warmPending.set(path,work);try{await work;}finally{warmPending.delete(path);}
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 try{if(self.registration.navigationPreload)await self.registration.navigationPreload.enable();}catch{}
 try{for(const key of await caches.keys())if(key.startsWith('sb-public-shell-')&&key!==SHELL_CACHE)await caches.delete(key);}catch{}
 try{await migrateStyleCache();}catch{}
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
 if((request.destination==='style'||request.destination==='script')&&!url.search&&STYLE_BUNDLES.has(url.pathname)){event.respondWith(getStyle(url).catch(()=>fetch(request)));return;}
 if(request.mode!=='navigate')return;
 const publicPage=shellURL(url);
 const network=Promise.resolve(event.preloadResponse).catch(()=>null).then(preload=>preload||fetch(request,PAGES.has(url.pathname)?{cache:'no-store'}:undefined));
 // Cache hits return immediately; network preload refreshes the shell for next time.
 // Expired/missing entries and all non-public routes always wait for the network.
 if(publicPage)event.waitUntil(network.then(response=>storeShell(url,response)).catch(()=>{}));
 event.respondWith((async()=>{
  if(publicPage){const hit=await readShell(url);if(hit){if(Date.now()-Number(hit.headers.get('X-SB-Shell-Time'))<SHELL_FRESH_AGE)return hit;const fresh=await Promise.race([network.catch(()=>null),new Promise(resolve=>setTimeout(()=>resolve(null),300))]);return fresh?.ok?fresh:hit;}}
  try{return await network;}catch(error){if(!PAGES.has(url.pathname))throw error;
   return new Response(OFFLINE,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  }
 })());
});

/* Native web push: display only bounded text and same-origin links. */
function pushDestination(value){try{const u=new URL(String(value||'/'),self.location.origin);if(u.origin!==self.location.origin)return '/';if(u.pathname==='/'||u.pathname==='/index.html')return u.hash==='#vip'?'/#vip':'/#home';if(u.pathname==='/jogos'||u.pathname==='/jogos.html')return '/jogos#favoritos';}catch{}return '/';}
self.addEventListener('push',event=>{
 let p={};try{p=event.data?.json()||{};}catch{}
 const title=String(p.title||'SUPER BETS').slice(0,90),body=String(p.body||'Tens uma nova atualização.').slice(0,240);
 const options={body,icon:'/pwa/icon-192.png',badge:'/pwa/icon-192.png',data:{url:pushDestination(p.url)}};
 if(typeof p.tag==='string'&&p.tag)options.tag=p.tag.slice(0,100);
 event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();const target=new URL(pushDestination(event.notification.data?.url),self.location.origin).href;
 event.waitUntil((async()=>{const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of windows){if(new URL(client.url).origin===self.location.origin&&'focus' in client){try{await client.navigate(target);return await client.focus();}catch{}}}return self.clients.openWindow(target);})());
});

