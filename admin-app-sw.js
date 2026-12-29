/* Dedicated SB Admin worker: private HTML is network-only, and no credentials,
   API responses, predictions or Telegram history are stored in Cache Storage. */
const SB_ADMIN_PATH='/admin-app/';
const OFFLINE='<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0b0812"><title>SB Admin · Sem ligação</title><style>html{background:#0b0812;color:#f6f1fc;font:16px/1.5 system-ui,sans-serif}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box}main{max-width:380px;padding:24px;border:1px solid #594072;border-radius:20px;background:#191321;text-align:center}img{width:64px;height:64px;border-radius:16px}h1{font-size:24px}p{color:#b3a5c1}a{display:block;color:#170b24;background:#c69af9;font-weight:700;padding:12px;border-radius:10px;text-decoration:none;margin-top:20px}</style></head><body><main><h1>Sem ligação à internet</h1><p>Por segurança, a central privada não apresenta dados guardados offline. Liga-te à internet e tenta novamente.</p><a href="/admin-app/">Tentar novamente</a></main></body></html>';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||request.mode!=='navigate')return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin||url.pathname!==SB_ADMIN_PATH)return;
 event.respondWith(fetch(request,{cache:'no-store'}).catch(()=>new Response(OFFLINE,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}})));
});
