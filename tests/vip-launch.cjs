const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync('pwa/vip-launch-v1.js','utf8');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('pwa/vip-launch-v1.css','utf8');
const promo=html.slice(html.indexOf('<div id="sbHomeVipPromo"'),html.indexOf('</section>',html.indexOf('<div id="sbHomeVipPromo"')));
assert(promo.includes('Pré-lançamento')&&promo.includes('2,99 €')&&promo.includes('href="#vip"')&&promo.includes('sem pagamento'));
assert(html.indexOf('<div id="sbHomeVipPromo"')>html.indexOf('id="home" data-sb-view="home"'));
assert(!/class="[^"]*(?:vip|stat|card|panel|feature|news|result|prediction)[^"]*"/.test(promo),'Avoid old substring palette selectors on the home teaser');
const launch=html.slice(html.indexOf('<div id="sbVipLaunch"'),html.indexOf('<div class="section-head" id="sbVipHeading"'));
assert(launch.includes('Pré-lançamento')&&launch.includes('Sem pagamento agora')&&launch.includes('nem ativa o acesso VIP'));
assert(!/class="[^"]*(?:vip|stat|card|panel|feature|news|result|prediction)[^"]*"/.test(launch),'Avoid old substring palette selectors');
assert(css.includes('[data-mode="withdraw"] #sbVipLaunchAction')&&css.includes('background:transparent!important'),'Withdrawal is secondary, not the call to action');
const ids=Object.fromEntries(['sbVipLaunch','sbVipGate','sbVipLaunchAction','sbVipLaunchPrice','sbVipLaunchStatus','sbHomeVipPromoPrice','vipEmail'].map(id=>[id,{dataset:{},hidden:true,textContent:'',disabled:false,focus(){},addEventListener(e,fn){this[e]=fn;}}]));
const route={dataset:{sbView:'home'}},events={};let observe,person=null,record=null,opened=0,reads=0,mutations=0,fail=false;
const db={auth:{getUser:async()=>({data:{user:person}})},from(table){reads++;let op='read',id,value;const run=()=>{if(fail)return {error:{message:'unavailable'}};if(table==='sb_vip_offer')return {data:{price_cents:299,currency:'EUR',billing_interval:'month',phase:'interest'}};if(op==='insert'){record=value;mutations++;return {data:{user_id:value.user_id}}}if(op==='delete'){const old=record;record=null;mutations++;return {data:old?[{user_id:old.user_id}]:[]}}return {data:record&&record.user_id===id?record:null};};const q={select(){return q},eq(k,v){id=v;return q},maybeSingle:async()=>run(),single:async()=>run(),insert(v){value=v;op='insert';return q},delete(){op='delete';return q},then(resolve){return Promise.resolve(run()).then(resolve)}};return q;}};
const context={document:{getElementById:id=>ids[id],documentElement:route},window:{addEventListener:(e,fn)=>events[e]=fn},vipDb:db,currentVipUser:person,openUserMenu(){opened++},MutationObserver:class{constructor(fn){observe=fn}observe(){}},Intl};
const gate=ids.sbVipGate,button=ids.sbVipLaunchAction,show=()=>ids.sbVipLaunch;
const tick=()=>new Promise(r=>setTimeout(r,5));
function state(s,p=null){gate.dataset.access=s;person=p;context.currentVipUser=p;observe();}
(async()=>{
 gate.dataset.access='guest';vm.runInNewContext(script,context);await tick();assert.equal(reads,0,'no private or public waitlist calls on other pages');assert(show().hidden);
 route.dataset.sbView='vip';events.hashchange();await tick();assert(!show().hidden);assert.match(ids.sbVipLaunchPrice.textContent,/2,99/);assert.equal(ids.sbHomeVipPromoPrice.textContent,ids.sbVipLaunchPrice.textContent);assert.match(button.textContent,/Entrar/);await button.click();assert.equal(opened,1);assert.equal(mutations,0);
 state('eligible',{id:'a'});await tick();assert.equal(button.textContent,'Registar interesse');assert.equal(show().dataset.mode,'register');await button.click();await tick();assert.equal(record.price_cents,299);assert.match(button.textContent,/Retirar/);assert.equal(show().dataset.mode,'withdraw');assert.equal(mutations,1);
 state('approved',{id:'a'});await tick();assert(!show().hidden);assert.equal(show().dataset.existing,'true');await button.click();await tick();assert.equal(record,null);assert(show().hidden);assert.equal(mutations,2);
 state('eligible',{id:'b'});await tick();assert.equal(button.textContent,'Registar interesse');fail=true;events.pageshow();await tick();assert.equal(button.textContent,'Tentar novamente');assert.equal(mutations,2);fail=false;await button.click();await tick();assert.equal(button.textContent,'Registar interesse');
 state('guest');await tick();assert.match(button.textContent,/Entrar/);route.dataset.sbView='home';events.hashchange();await tick();assert(show().hidden);const n=reads;state('guest');await tick();assert.equal(reads,n);
 console.log('PASS VIP launch: no requests outside VIP, authentic interest and withdrawal, current VIP intact, errors fail closed, price read from database.');
})().catch(e=>{console.error(e);process.exitCode=1;});
