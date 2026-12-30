/* Dedicated SB Admin worker: private HTML is network-only, and no credentials,
   API responses, predictions or Telegram history are stored in Cache Storage. */
const SB_ADMIN_PATH='/admin-app/';
const OFFLINE='<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#FDFCF9"><title>SB Admin · Sem ligação</title><style>html{background:#FDFCF9;color:#302D28;font:16px/1.5 system-ui,sans-serif}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box}main{max-width:380px;padding:24px;border:1px solid #C6AD80;border-radius:20px;background:#FFFFFF;text-align:center}img{width:64px;height:64px;border-radius:16px}h1{font-size:24px}p{color:#574F42}a{display:block;color:#302D28;background:#E1D2B8;font-weight:700;padding:12px;border-radius:10px;text-decoration:none;margin-top:20px}</style></head><body><main><h1>Sem ligação à internet</h1><p>Por segurança, a central privada não apresenta dados guardados offline. Liga-te à internet e tenta novamente.</p><a href="/admin-app/">Tentar novamente</a></main></body></html>';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||request.mode!=='navigate')return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin||url.pathname!==SB_ADMIN_PATH)return;
 event.respondWith(fetch(request,{cache:'no-store'}).catch(()=>new Response(OFFLINE,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}})));
});
