const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync('supabase/functions/sb-push/index.ts','utf8').replace(/^import .*;$/gm,'');
let handler,authCalls=0,settingsCalls=0;
const ctx={Response,Request,Headers,URL,Set,Map,Date,JSON,console,
 Deno:{env:{get:()=> 'test-config'},serve:fn=>{handler=fn;}},
 createClient:()=>({auth:{getUser:async()=>{authCalls++;return {error:true};}},from:()=>{settingsCalls++;return {select:()=>({eq:()=>({maybeSingle:async()=>({data:{enabled:true,cron_secret:'test'}})})})};}})};
vm.runInNewContext(src,ctx);
const approved=['https://super-bets.pt','https://www.super-bets.pt','https://super-bets.minimike143003.workers.dev'];
const rejected=['https://super-bets.pt.evil.example','http://super-bets.pt','https://super-bets.pt:444','null','https://evil.example'];
const invoke=(origin,method,body,headers={})=>handler(new Request('https://push.example',{method,headers:{...(origin===null?{}:{Origin:origin}),...headers},...(body===undefined?{}:{body})}));
(async()=>{
 await Promise.all(approved.map(async origin=>{
  const pre=await invoke(origin,'OPTIONS');assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),origin);assert.match(pre.headers.get('vary'),/Origin/i);
  const post=await invoke(origin,'POST','{"action":"config"}',{Authorization:'Bearer invalid'});assert.equal(post.status,401);assert.equal(post.headers.get('access-control-allow-origin'),origin);
  const bad=await invoke(origin,'POST','{');assert.equal(bad.status,400);assert.equal(bad.headers.get('access-control-allow-origin'),origin);
 }));
 assert.equal(authCalls,approved.length);
 for(const origin of rejected)for(const method of ['OPTIONS','POST']){
  const r=await invoke(origin,method,method==='POST'?'{"action":"config"}':undefined,{Authorization:'Bearer invalid'});
  assert.equal(r.status,403);assert.equal(r.headers.get('access-control-allow-origin'),null);
 }
 assert.equal(authCalls,approved.length);
 const cron=await invoke(null,'POST','{"action":"dispatch"}');assert.equal(cron.status,401);assert.equal(cron.headers.get('access-control-allow-origin'),null);assert.equal(settingsCalls,1);
 console.log('PASS push domain allowlist, concurrent origins, rejected lookalikes, preflight, auth and cron');
})().catch(err=>{console.error(err);process.exitCode=1;});
