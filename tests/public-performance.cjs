const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const bootstrap=fs.readFileSync('pwa/fixture-start-v1.js','utf8');
const sw=fs.readFileSync('sb-sw.js','utf8');
const origin='https://test.invalid';
function early(path,date='2026-12-28T15:00:00Z',storage={},extra={}){
 const window={},calls=[],timers=[];
 class Clock extends Date{constructor(...v){super(...(v.length?v:[date]));}static now(){return Date.parse(date);}}
 const response=Promise.resolve(new Response('{"matches":[]}',{headers:{'Content-Type':'application/json'}}));
 const u=new URL(path,origin);
 vm.runInNewContext(bootstrap,{window,location:{pathname:u.pathname,search:u.search,hash:u.hash},document:{hidden:false,...extra.document},navigator:{onLine:true,...extra.navigator},sessionStorage:{getItem:k=>storage[k]||null},Intl,Date:Clock,URLSearchParams,AbortController,fetch:(url,opts)=>{calls.push({url,opts});return response;},setTimeout:f=>{timers.push(f);return timers.length;},clearTimeout(){}});
 return {window,calls,response};
}
(async()=>{
 let b=early('/#home');
 assert.equal(b.calls.length,1);const url='/api/live?sport=football&status=all&date_from=2026-12-28&date_to=2026-12-28';
 assert.equal(b.calls[0].url,url);assert.equal(b.window.SBFirstFixtures.take('/wrong'),null);assert.equal(b.window.SBFirstFixtures.take(url),b.response);assert.equal(b.window.SBFirstFixtures.take(url),null,'first request can be consumed only once');
 b=early('/jogos?date=2026-07-04&sport=basketball&status=live','2026-07-03T15:00:00Z');assert.equal(b.calls[0].url,'/api/live?sport=basketball&status=live&date_from=2026-07-03&date_to=2026-07-04','Lisbon summer midnight range');
 for(const path of ['/#news','/#vip','/#predictions','/profile','/jogos?club=abc','/jogos?league=abc','/jogos?access_token=secret','/jogos?match=abc&code=secret','/jogos?match=abc&match=xyz','/jogos?match=abc&matchId=xyz','/jogos?match=abc&sport=tennis','/jogos?match=abc#access_token=secret'])assert.equal(early(path).calls.length,0,path);
 // Explicit public match entry starts the details, not the hidden calendar.
 b=early('/jogos?sport=basketball&date=2026-12-28&match=abc&matchId=abc&matchSlug=home-away');
 const detailURL='/api/live-detail?sport=basketball&id=abc&slug=home-away';
 assert.equal(b.calls.length,1);assert.equal(b.calls[0].url,detailURL);assert.equal(b.window.SBFirstFixtures,undefined);
 assert.equal(b.window.SBFirstMatch.take('/api/live-detail?sport=football&id=abc'),null);
 const ctrl=new AbortController(),first=b.window.SBFirstMatch.take(detailURL,ctrl.signal);assert(first);
 assert.equal(b.window.SBFirstMatch.take(detailURL),null,'first detail consumed exactly once');
 ctrl.abort();assert(b.calls[0].opts.signal.aborted,'closing a detail cancels the early request');
 await first;
 b=early('/jogos?match=home-away&matchSlug=home-away');assert.equal(b.calls[0].url,'/api/live-detail?sport=football&slug=home-away');
 assert.equal(early('/jogos','2026-12-28T15:00:00Z',{}, {document:{hidden:true}}).calls.length,0);
 assert.equal(early('/#home','2026-12-28T15:00:00Z',{'sb_public_fixture_snapshot_v2:index':JSON.stringify([{key:'football|all|2026-12-28',at:Date.parse('2026-12-28T14:59:30Z')}])}).calls.length,0,'fresh home snapshot prevents unnecessary prefetch');
 // Exercise the real service worker handlers against a mock cache/network.
 const cacheNames=new Map(),networkCalls=[],handlers={};
 const self={location:{origin},addEventListener:(name,cb)=>{(handlers[name]??=[]).push(cb);}};
 const caches={async open(name){if(!cacheNames.has(name))cacheNames.set(name,new Map());const map=cacheNames.get(name);return {async match(req){return map.get(req.url)?.clone();},async put(req,res){map.set(req.url,res.clone());},async delete(req){return map.delete(req.url);}};},async keys(){return [...cacheNames.keys()];},async delete(name){return cacheNames.delete(name);}};
 let rejectNetwork=false,blockedNetwork=null;
 const fetch=async input=>{const url=typeof input==='string'?input:input.url;networkCalls.push(url);if(rejectNetwork)throw Error('offline');if(blockedNetwork)await blockedNetwork;return new Response('network '+url,{headers:{'Content-Type':url.includes('.css')?'text/css':'text/html'}});};
 const ctx={self,caches,fetch,URL,Request,Response,Headers,Date,Promise,setTimeout,clearTimeout,console};
 vm.createContext(ctx);vm.runInContext(sw,ctx);
 const api=vm.runInContext('({publicQueryShell,versionedAsset,ASSET_VERSIONS,SHELL_CACHE,STYLE_CACHE,getStyle,shellKey,readShell,storeShell,cleanStyleCache,warmStyles})',ctx);
 for(const p of ['/jogos?date=2026-12-28','/jogos?sport=basketball&match=abc123&matchId=abc123&matchSlug=home-away','/jogos?league=Liga+Portugal%7CPortugal','/?news=transfers','/?prediction=123'])assert(api.publicQueryShell(new URL(p,origin)),p);
 for(const p of ['/profile?date=2026-12-28','/jogos?token=secret','/jogos?code=secret','/jogos?match=x&match=y','/jogos?match=../../evil','/jogos?date=2026-12-28&redirect=other','/?news=transfers&code=secret','/?prediction=abc','/?prediction=123&news=transfers','/?prediction=123&token=secret','/?prediction=0'])assert.equal(api.publicQueryShell(new URL(p,origin)),null,p);
 const canonical=new URL('/jogos',origin);
 const stored=new Response('public shell',{headers:{'Content-Type':'text/html'}});
 await api.storeShell(canonical,stored);
 const exactCache=await caches.open(api.SHELL_CACHE);
 assert.equal(await (await exactCache.match(api.shellKey(canonical))).text(),'public shell');
 // Never put query navigation content into the canonical shell.
 await api.storeShell(new URL('/jogos?match=x',origin),new Response('query',{headers:{'Content-Type':'text/html'}}));
 assert.equal(await (await api.readShell(canonical)).text(),'public shell');
 for(const control of ['private, max-age=60','no-store']){
  await api.storeShell(canonical,new Response('private response',{headers:{'Content-Type':'text/html','Cache-Control':control}}));
  assert.equal(await (await api.readShell(canonical)).text(),'public shell','no private/no-store caching');
 }
 function nav(path,cache='default'){
  const waits=[];let result;const request={method:'GET',mode:'navigate',destination:'document',url:new URL(path,origin).href,cache};
  handlers.fetch[0]({request,preloadResponse:Promise.resolve(null),respondWith:v=>result=v,waitUntil:v=>waits.push(v)});
  return {result,waits};
 }
 rejectNetwork=true;
 let navResult=nav('/jogos?match=abc&date=2026-12-28');
 assert.equal(await (await navResult.result).text(),'public shell','public match deep link uses cached canonical static shell even offline');
 await Promise.allSettled(navResult.waits);
 navResult=nav('/jogos?code=secret');const offlinePage=await navResult.result;assert.equal(offlinePage.status,503,'auth parameter must not use public shell');assert.match(await offlinePage.text(),/#FAF8F3/,'offline fallback uses Pearl & Champagne');
 rejectNetwork=false;
 navResult=nav('/jogos?match=abc','reload');assert.match(await (await navResult.result).text(),/^network /,'explicit reload still fetches actual link');
 await Promise.allSettled(navResult.waits);
 // A still-valid, older shell must not wait for a slow network. Reload is
 // deliberately different: the user asked for a fresh document.
 const oldShell=new Response('older public shell',{headers:{'Content-Type':'text/html','X-SB-Shell-Time':String(Date.now()-12*60*60*1000)}});
 await exactCache.put(api.shellKey(canonical),oldShell);
 let release;blockedNetwork=new Promise(r=>release=r);
 const staleNav=nav('/jogos');
 const outcome=await Promise.race([staleNav.result.then(r=>r.text()),new Promise(r=>setTimeout(()=>r('timed out'),70))]);
 assert.equal(outcome,'older public shell','cached public navigation returns without waiting for the network');
 release();blockedNetwork=null;await Promise.allSettled(staleNav.waits);
 // Static documents survive overnight, but older-than-one-day or future
 // timestamps do not. Explicit reload still obtains a fresh document.
 for(const age of [24*60*60*1000+1000,-1000]){
  await exactCache.put(api.shellKey(canonical),new Response('invalid age',{headers:{'Content-Type':'text/html','X-SB-Shell-Time':String(Date.now()-age)}}));
  assert.equal(await api.readShell(canonical),null);
 }
 await exactCache.put(api.shellKey(canonical),oldShell);
 const reload=nav('/jogos','reload');assert.match(await (await reload.result).text(),/^network /);await Promise.allSettled(reload.waits);
 const css='/pwa/sports-layout-v1.css',asset=new URL(css+'?v='+api.ASSET_VERSIONS[css],origin);
 assert(api.versionedAsset(asset));assert(!api.versionedAsset(new URL(css+'?v=made-up',origin)));
 const ac=await caches.open(api.STYLE_CACHE);
 await ac.put(new Request(asset.href,{credentials:'omit'}),new Response('cached CSS',{headers:{'Content-Type':'text/css','X-SB-Asset-Time':String(Date.now()-86400000)}}));
 const before=networkCalls.length;
 const got=await api.getStyle(asset);
 assert.equal(await got.response.text(),'cached CSS');await got.background;
 assert.equal(networkCalls.length,before,'fingerprinted static asset uses zero revalidation requests');
 // Updates retain only unchanged content-addressed bundled files.
 const previousName='sb-style-bundles-v33-000000000000',previous=await caches.open(previousName);
 const stablePath='/pwa/home-base-v1.css',stableURL=new URL(stablePath+'?v='+api.ASSET_VERSIONS[stablePath],origin);
 const oldURL=new URL(css+'?v=111111111111',origin);
 for(const u of [stableURL,oldURL,new URL('/profile',origin)])await previous.put(new Request(u.href),new Response('previous '+u.pathname,{headers:{'Content-Type':'text/css','X-SB-Asset-Time':String(Date.now())}}));
 await api.cleanStyleCache();
 assert.equal(await (await ac.match(new Request(stableURL.href))).text(),'previous '+stablePath,'unchanged exact asset survives deployment');
 assert.equal(await ac.match(new Request(oldURL.href)),undefined,'obsolete fingerprint never migrates');
 assert.equal(await ac.match(new Request(origin+'/profile')),undefined,'private data never migrates');
 assert(!cacheNames.has(previousName),'obsolete cache cleared after migration');
 // Warm exact assets listed in the next public document, never an unknown
 // revision, external host, arbitrary script, or API.
 const warmAssets=['/pwa/games-base-v1.css','/pwa/match-series-v2.css','/pwa/install-v5.js'];
 const warmMarkup=warmAssets.map(p=>'<link href="'+p+'?v='+api.ASSET_VERSIONS[p]+'">').join('')+
  '<script src="/pwa/unknown.js?v=111111111111"></script><script src="/api/account"></script><script src="https://elsewhere.test/thing.js"></script>'+
  '<link href="/pwa/games-base-v1.css?v=000000000000">';
 await api.storeShell(canonical,new Response(warmMarkup,{headers:{'Content-Type':'text/html'}}));
 const from=networkCalls.length;
 await api.warmStyles('/jogos');
 const warmed=networkCalls.slice(from);
 assert.deepEqual(warmed.sort(),warmAssets.map(p=>origin+p+'?v='+api.ASSET_VERSIONS[p]).sort());
 // Every public HTML file's local stylesheet/script points at its exact declared fingerprint.
 for(const path of ['index.html','jogos.html','profile.html']){
  const html=fs.readFileSync(path,'utf8');
  for(const m of html.matchAll(/(?:src|href)="(\/pwa\/[^"?]+\.(?:js|css))\?v=([a-f0-9]{12})"/g))assert.equal(api.ASSET_VERSIONS[m[1]],m[2],path+' '+m[1]);
  assert(!/(?:src|href)="\/pwa\/[^"?]+\.(?:js|css)"/.test(html),'unversioned public script or stylesheet: '+path);
  if(path!=='profile.html')assert(html.includes('<script id="sb-fixture-start-v1">\n'+bootstrap+'</script>'),'bootstrap synchronized: '+path);
 }
 console.log('PASS performance: one early request, exact date/sport/status, explicit match details start early; no speculative private fetch, public deep links reuse static shell only, immutable asset cache, all HTML fingerprints synchronized.');
})().catch(err=>{console.error(err);process.exitCode=1;});
