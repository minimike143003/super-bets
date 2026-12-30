import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const manifest=JSON.parse(fs.readFileSync('admin-app.webmanifest','utf8')),publicManifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8')),html=fs.readFileSync('admin.html','utf8');
assert.notEqual(manifest.id,publicManifest.id);assert.equal(manifest.start_url,'/admin-app/');assert.equal(manifest.scope,'/admin-app/');assert.equal(manifest.display,'standalone');assert.match(html,/rel="manifest" href="\/admin-app.webmanifest\?v=champagne1"/);assert.match(html,/apple-touch-icon.*admin-champagne-icon-180.png/);assert.match(html,/apple-mobile-web-app-capable" content="yes"/);
for(const [size,file] of [[180,'pwa/admin-champagne-icon-180.png'],[192,'pwa/admin-champagne-icon-192.png'],[512,'pwa/admin-champagne-icon-512.png']]){const data=fs.readFileSync(file);assert.deepEqual([...data.subarray(0,8)],[137,80,78,71,13,10,26,10]);assert.equal(data.readUInt32BE(16),size);assert.equal(data.readUInt32BE(20),size);}
assert.equal(manifest.theme_color,'#FDFCF9');assert.equal(manifest.background_color,'#FDFCF9');assert(manifest.icons.every(i=>i.src.includes('/admin-champagne-icon-')));
assert.match(html,/name="theme-color" content="#FDFCF9"/);assert.match(html,/admin-champagne-v1.css\?v=[a-f0-9]{12}/);assert(html.indexOf('admin-center-v1.css')<html.indexOf('admin-champagne-v1.css'));assert(!html.includes('fill="#191321"'));
assert(fs.existsSync('pwa/admin-icon-192.png'),'keep original admin icon');
const paint=fs.readFileSync('pwa/admin-champagne-v1.css','utf8');
assert.match(paint,/color-scheme:light/);assert.match(paint,/--bg:#FDFCF9/);assert.match(paint,/--text:#302D28/);
for(const selector of ['.primary','.nav-button.active','.state-pill.pending','.state-pill.won','.state-pill.lost','.live-compose','.live-fixture-card','.auto-result-state.confirmed','.sidebar','.topbar','.ops-icon','.ops-danger','.record'])assert(paint.includes(selector),'missing '+selector);
const luminance=h=>h.match(/[a-f0-9]{2}/gi).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
for(const [fg,bg] of [['302D28','FDFCF9'],['574F42','F8F4EC'],['684C24','E1D2B8'],['302D28','E1D2B8'],['186640','E3F1E7'],['9D2F33','FAE8E7'],['774F14','F9EED8'],['94323C','FDF1ED']])assert(contrast(fg,bg)>=4.5,fg+' on '+bg);
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/index.js','utf8')).toString('base64'));
const requested=[];const env={ASSETS:{fetch:async r=>{requested.push({path:new URL(r.url).pathname,method:r.method});return new Response(r.method==='HEAD'?null:html,{headers:{'Content-Type':'text/html','Cache-Control':'public, max-age=60'}});}}};
const route=(path,method='GET')=>worker.fetch(new Request('https://test.invalid'+path,{method}),env,{});
let r=await route('/admin-app');assert.equal(r.status,308);assert.equal(new URL(r.headers.get('Location')).pathname,'/admin-app/');
r=await route('/admin-app/');assert.equal(r.status,200);assert.match(await r.text(),/Central de administração/);assert.match(r.headers.get('Cache-Control'),/private, no-store/);assert.equal(r.headers.get('X-Robots-Tag'),'noindex, nofollow');assert.deepEqual(requested,[{path:'/admin',method:'GET'}]);
r=await route('/admin-app/','HEAD');assert.equal(r.status,200);assert.equal(await r.text(),'');assert.equal(requested.at(-1).method,'HEAD');
r=await route('/admin-app/','POST');assert.equal(r.status,405);assert.equal(requested.length,2);
for(const path of ['/admin','/admin.html','/admin/','/admin-app/']){const secured=await route(path);assert.match(secured.headers.get('Cache-Control'),/private, no-store/);assert.equal(secured.headers.get('X-Frame-Options'),'DENY');assert.equal(secured.headers.get('Content-Security-Policy'),"frame-ancestors 'none'");assert.equal(secured.headers.get('Referrer-Policy'),'no-referrer');assert.equal(secured.headers.get('X-Robots-Tag'),'noindex, nofollow');}
const publicPage=await route('/');assert.equal(publicPage.headers.get('X-Frame-Options'),null,'admin-only hardening');
const sw=fs.readFileSync('admin-app-sw.js','utf8'),listeners={},fetches=[];let offline=false,claimed=false;
const context={URL,Response,fetch:async (req,opts)=>{fetches.push({req,opts});if(offline)throw Error('offline');return new Response('live');},self:{location:{origin:'https://test.invalid'},addEventListener:(event,fn)=>listeners[event]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{claimed=true;}}}};
vm.runInNewContext(sw,context);
let job;listeners.activate({waitUntil:p=>job=p});await job;assert(claimed);
const navigate=(path,method='GET',mode='navigate')=>{let response;listeners.fetch({request:{url:'https://test.invalid'+path,method,mode},respondWith:p=>response=p});return response;};
r=await navigate('/admin-app/');assert.equal(await r.text(),'live');assert.equal(fetches[0].opts.cache,'no-store');
for(const [path,method,mode] of [['/api/telegram/prediction','POST','cors'],['/api/telegram/status','GET','cors'],['/admin-app/','POST','navigate'],['/','GET','navigate'],['/admin-app/','GET','cors']])assert.equal(navigate(path,method,mode),undefined);
offline=true;r=await navigate('/admin-app/');assert.equal(r.status,503);assert.match(r.headers.get('Cache-Control'),/no-store/);const offlineBody=await r.text();assert.match(offlineBody,/Sem ligação/);assert.match(offlineBody,/#FDFCF9/);assert(!offlineBody.includes('#0b0812'));assert.equal(fetches.length,2);
// Install helper behavior: existing admin redirects to the dedicated entry;
// dedicated browser registers only its own scope; standalone hides the prompt.
const helper=fs.readFileSync('pwa/admin-install-v1.js','utf8');
function setup(path,standalone){const calls=[],handlers={},button={setAttribute(){},addEventListener:(e,fn)=>button[e]=fn},guide={hidden:true},status={textContent:''},section={hidden:false,querySelector:s=>s==='button'?button:s==='[data-install-guide]'?guide:status};const window={location:{pathname:path,assign:p=>calls.push(p)},matchMedia:()=>({matches:standalone,addEventListener(){}}),addEventListener:(n,fn)=>handlers[n]=fn,isSecureContext:true};
const navigator={standalone:false,serviceWorker:{register:async (url,options)=>calls.push({url,scope:options.scope})}};vm.runInNewContext(helper,{window,navigator,document:{querySelectorAll:()=>[section]}});return{calls,button,guide,section,handlers};}
let a=setup('/admin',false);await a.button.click();assert.deepEqual(a.calls,['/admin-app/']);
a=setup('/admin-app/',false);assert.equal(a.calls[0].url,'/admin-app-sw.js');assert.equal(a.calls[0].scope,'/admin-app/');await a.button.click();assert.equal(a.guide.hidden,false);
let prevented=false,prompted=false;a.handlers.beforeinstallprompt({preventDefault:()=>{prevented=true},prompt:async()=>{prompted=true},userChoice:Promise.resolve({outcome:'accepted'})});await a.button.click();assert(prevented&&prompted);
a=setup('/admin-app/',true);assert.equal(a.section.hidden,true);
assert.match(fs.readFileSync('pwa/admin-center-v1.js','utf8'),/storageKey:'sb-admin-app-auth-v1'/);
assert.match(fs.readFileSync('pwa/admin-center-v1.js','utf8'),/signOut\(\{scope:'local'\}\)/);
assert.match(fs.readFileSync('sb-sw.js','utf8'),/admin\(\?:/);
console.log('PASS admin app: Pearl & Champagne with distinct shield icons and semantic contrast, same private shell, dedicated worker, no offline data caching, isolated session key, private route excluded from public push navigation.');
