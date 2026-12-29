const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('pwa/public-live-transport-v1.js','utf8');
const calls=[],window={};
const origin='https://test.invalid';
const fetch=(path,options)=>{
 const request={path,options};calls.push(request);
 return new Promise((resolve,reject)=>{
  request.resolve=resolve;request.reject=reject;
  options.signal?.addEventListener('abort',()=>reject(options.signal.reason),{once:true});
 });
};
const context={window,location:{origin},URL,URLSearchParams,Response,Headers,AbortController,DOMException,fetch,setTimeout,clearTimeout};
vm.runInNewContext(source,context);
const api=window.SBLiveTransport;
const day='/api/live?sport=football&status=all&date_from=2026-12-29&date_to=2026-12-29';
const reordered='/api/live?date_to=2026-12-29&date_from=2026-12-29&status=all&sport=football';
const live=day.replace('status=all','status=live');
const data=()=>new Response('{"matches":[{"id":"1","home_score":1}]}',{headers:{'Content-Type':'application/json'}});
(async()=>{
 const controller=new AbortController();
 const a=api.fetch(day,{signal:controller.signal}),b=api.fetch(reordered);
 assert.equal(calls.length,1,'same public calendar, different query order: one network request');
 assert.equal(calls[0].options.credentials,'omit');
 controller.abort();await assert.rejects(a,{name:'AbortError'});
 assert.equal(calls[0].options.signal.aborted,false,'aborting one consumer must not cancel others');
 calls[0].resolve(data());assert.equal((await (await b).json()).matches[0].home_score,1);
 const c=api.fetch(day),d=api.fetch(reordered),e=api.fetch(live);
 assert.equal(calls.length,3,'completed response not reused; separate status always independent');
 calls[1].resolve(data());calls[2].resolve(data());const [x,y,z]=await Promise.all([c,d,e]);
 const parsed=await x.json();parsed.matches[0].home_score=99;
 assert.equal((await y.json()).matches[0].home_score,1,'each consumer receives an independent body');
 assert.equal((await z.json()).matches[0].id,'1');
 const lonely=new AbortController(),cancelled=api.fetch(day,{signal:lonely.signal});
 lonely.abort();await assert.rejects(cancelled,{name:'AbortError'});assert(calls[3].options.signal.aborted);
 const retry=api.fetch(day);assert.equal(calls.length,5,'a cancelled request cannot poison the next request');
 calls[4].reject(Error('offline'));await assert.rejects(retry,/offline/);
 const again=api.fetch(day);calls[5].resolve(new Response('{"error":"unavailable"}',{status:502}));assert.equal((await again).status,502);
 const protectedPaths=['/api/live?status=live&sport=football&date_from=2026-12-29&date_to=2026-12-29&access_token=secret','/api/live?status=live&sport=football&date_from=2026-12-29&date_to=2026-12-29&sport=football','/api/private','https://other.invalid/api/live-detail?sport=football&id=42',day+'&coverage=priority'];
 for(const path of protectedPaths){const n=calls.length,p=api.fetch(path),q=api.fetch(path);assert.equal(calls.length,n+2,'not shared: '+path);calls[n].resolve(data());calls[n+1].resolve(data());await Promise.all([p,q]);}
 const detail='/api/live-detail?sport=football&id=abc&slug=home-away';
 const n=calls.length,p=api.fetch(detail),q=api.fetch(detail);assert.equal(calls.length,n+1);
 calls[n].resolve(data());await Promise.all([p,q]);
 for(const html of ['index.html','jogos.html','profile.html'])assert(fs.readFileSync(html,'utf8').includes('<script id="sb-live-transport">\n'+source+'</script>'));
 console.log('PASS live transport: exact public requests share an in-flight download, independent cancellation and bodies, no completed-result cache, different status and private requests isolated, all shells synchronized.');
})().catch(err=>{console.error(err);process.exitCode=1;});
