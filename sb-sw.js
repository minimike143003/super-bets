/* SUPER BETS PWA — network-first, no application caches. */
const PAGES=new Set(['/','/index.html','/jogos','/jogos.html','/profile','/profile.html','/live','/live.html']);
const OFFLINE=`<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#070510"><title>Sem ligação | SUPER BETS</title><style>body{margin:0;min-height:100vh;min-height:100dvh;background:#0d0916;color:#f6eeff;display:grid;place-items:center;font:16px system-ui,sans-serif}main{box-sizing:border-box;width:min(92%,420px);padding:30px;border:1px solid #634483;border-radius:20px;background:#1a1226;text-align:center}.brand{display:inline-grid;place-items:center;width:70px;height:70px;border-radius:19px;background:linear-gradient(145deg,#d9a8ff,#8732d3);color:#160b22;font-size:30px;font-weight:900;font-style:italic}h1{font-size:24px}p{color:#cdbbdc;line-height:1.55}button{padding:13px 22px;min-height:44px;background:#58357b;border:1px solid #ab79db;border-radius:10px;color:#fff;font:700 15px system-ui;cursor:pointer}</style></head><body><main><span class="brand">SB</span><h1>Sem ligação à internet</h1><p>Os jogos, prognósticos e dados da tua conta precisam de uma ligação ativa. Volta a ligar-te para veres informação atualizada.</p><button type="button" onclick="location.reload()">Tentar novamente</button></main></body></html>`;
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{try{if(self.registration.navigationPreload)await self.registration.navigationPreload.enable();}catch{}await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.mode!=='navigate')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  event.respondWith((async()=>{try{const preload=await Promise.resolve(event.preloadResponse).catch(()=>null);if(preload)return preload;return await fetch(request,PAGES.has(url.pathname)?{cache:'no-store'}:undefined);}catch(error){if(!PAGES.has(url.pathname))throw error;return new Response(OFFLINE,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});}})());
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
