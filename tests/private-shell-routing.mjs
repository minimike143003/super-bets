import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';

// Model the deployment's asset-first router, not just worker.fetch(). The
// existing private headers do not protect a static asset if the worker is
// skipped. Check every supported alias and ensure public assets stay fast.
const config = JSON.parse(fs.readFileSync('wrangler.jsonc','utf8'));
const routes = config.assets.run_worker_first;
const workerFirst = path => routes === true || routes.some(rule => {
  const regex = new RegExp('^'+rule.split('*').map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*')+'$');
  return regex.test(path);
});
const privateRoutes = ['/admin','/admin.html','/admin/','/admin.html/','/admin-app','/admin-app/','/profile','/profile.html','/profile/','/profile.html/'];
for(const path of privateRoutes)assert(workerFirst(path),'private route must invoke Worker: '+path);
for(const path of ['/api/telegram/status','/api/live','/api/news'])assert(workerFirst(path),path);
for(const path of ['/','/jogos','/pwa/champagne-icon-192.png','/pwa/admin-center-v1.css','/admin-app-sw.js'])assert(!workerFirst(path),'keep ordinary static assets asset-first: '+path);

const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/index.js','utf8')).toString('base64'));
const assetCalls=[];
const env={ASSETS:{fetch:async r=>{assetCalls.push(r);return new Response(r.method==='HEAD'?null:'static shell',{headers:{'Content-Type':'text/html','Cache-Control':'public, max-age=60'}});}}};
const request=(path,method='GET')=>new Request('https://test.invalid'+path,{method});
const deployed=async (path,method='GET')=>{
  const req=request(path,method);
  return workerFirst(new URL(req.url).pathname)?worker.fetch(req,env,{}):env.ASSETS.fetch(req);
};
for(const path of privateRoutes){
  for(const method of ['GET','HEAD']){
    const r=await deployed(path,method);
    if(path==='/admin-app'){assert.equal(r.status,308);assert.equal(new URL(r.headers.get('Location')).pathname,'/admin-app/');continue;}
    assert.equal(r.status,200,path);
    assert.match(r.headers.get('Cache-Control'),/private, no-store/,path);
    assert.equal(r.headers.get('X-Frame-Options'),'DENY',path);
    assert.equal(r.headers.get('Content-Security-Policy'),"frame-ancestors 'none'",path);
    assert.equal(r.headers.get('Referrer-Policy'),'no-referrer',path);
    assert.equal(r.headers.get('X-Robots-Tag'),'noindex, nofollow',path);
    if(method==='HEAD')assert.equal(await r.text(),'');
  }
  const before=assetCalls.length;
  const r=await deployed(path,'POST');assert.equal(r.status,405,path);
  assert.equal(assetCalls.length,before,'non-read request cannot reach the asset binding');
}
const normal=await deployed('/jogos');assert.equal(normal.headers.get('Cache-Control'),'public, max-age=60');
// All admin static bundles carry exact Git blob fingerprints and are not in
// the public cache map. Catch accidental stale styles as well as stale JS.
const html=fs.readFileSync('admin.html','utf8');
const sw=fs.readFileSync('sb-sw.js','utf8');
const publicVersions=JSON.parse(sw.match(/const ASSET_VERSIONS=Object\.freeze\((\{[^\n]*\})\);/)[1]);
let count=0;
for(const m of html.matchAll(/(?:src|href)="(\/pwa\/[^"?]+\.(?:js|css))(?:\?v=([a-f0-9]+))?"/g)){
  const b=fs.readFileSync(m[1].slice(1));
  const expected=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex').slice(0,12);
  assert.equal(m[2],expected,'admin fingerprint: '+m[1]);
  assert(!Object.hasOwn(publicVersions,m[1]),'admin bundle must not enter public cache: '+m[1]);
  count++;
}
assert(count>=6,'expected the admin bundles');
console.log('PASS private deployment routes: all admin/profile aliases invoke Worker, deny framing and storage, reject writes; admin asset fingerprints are exact.');
