const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const bootstrap=fs.readFileSync('pwa/fixture-start-v1.js','utf8'),games=fs.readFileSync('pwa/games-runtime-v14.js','utf8');
const today='2027-01-01',origin='https://test.invalid';
function setup(path,stored='basketball',extra={}){
 let u=new URL(path,origin),writes=[],requests=[],changes=[],window={};
 class Clock extends Date{constructor(...a){super(...(a.length?a:[today+'T15:00:00Z']));}static now(){return Date.parse(today+'T15:00:00Z');}}
 const localStorage={getItem(){if(extra.noStorage)throw Error('disabled');return stored;},setItem(k,v){writes.push([k,v]);stored=v;}};
 const location={pathname:u.pathname,search:u.search,hash:u.hash,origin};
 const history={state:{kept:true},replaceState(state,_title,url){changes.push([state,url]);}};
 vm.runInNewContext(bootstrap,{window,location,history,localStorage,sessionStorage:{getItem:()=>null},document:{hidden:false,...extra.document},navigator:{onLine:true,...extra.navigator},Date:Clock,Intl,URLSearchParams,AbortController,setTimeout:()=>1,clearTimeout(){},fetch:(url)=>{requests.push(url);return Promise.resolve(new Response('{"matches":[]}'));}});
 return {api:window.SBCalendarState,requests,writes,changes};
}
let s=setup('/jogos');
assert.equal(s.api.initialSport(),'basketball');
assert.equal(s.requests[0],'/api/live?sport=basketball&status=all&date_from=2027-01-01&date_to=2027-01-01');
assert.equal(setup('/#home').requests[0],'/api/live?sport=football&status=all&date_from=2027-01-01&date_to=2027-01-01','home stays football');
assert.equal(setup('/jogos?sport=football').api.initialSport(),'football','explicit links override preferences');
assert.equal(setup('/jogos?date=2027-01-01').api.initialSport(),'football','existing home links stay football');
assert.equal(setup('/jogos?match=abc').requests[0],'/api/live-detail?sport=football&id=abc');
assert.equal(setup('/jogos','invalid').api.initialSport(),'football');
assert.equal(setup('/jogos','basketball',{noStorage:true}).api.initialSport(),'football','storage unavailable');
assert.equal(setup('/jogos','basketball',{navigator:{onLine:false}}).api.initialSport(),'basketball','offline preference is independent of request');
assert.equal(setup('/jogos?sport=basketball&status=finished&date=2026-12-09').requests[0],'/api/live?sport=basketball&status=finished&date_from=2026-12-09&date_to=2026-12-09');
assert(s.api.validDate('2026-12-02',today));assert(s.api.validDate('2027-01-31',today));
assert(!s.api.validDate('2026-12-01',today));assert(!s.api.validDate('2027-02-01',today));assert(!s.api.validDate('2027-02-30','2027-02-25'));assert(!s.api.validDate('bad',today));
s.api.rememberSport('football');s.api.rememberSport('invalid');assert.deepEqual(s.writes,[['sb_calendar_sport_v1','football']]);
const path=s.api.link('basketball','live','2027-01-07');
assert.equal(path,'/jogos?sport=basketball&status=live&date=2027-01-07');
assert.equal(setup(path).requests[0],'/api/live?sport=basketball&status=live&date_from=2027-01-07&date_to=2027-01-07');
assert.equal(s.api.link('invalid','live','2027-01-07'),'');
assert(s.api.sync('basketball','live','2027-01-07'));assert.equal(s.changes[0][1],path);assert.equal(s.changes[0][0].kept,true);
for(const url of ['/jogos?match=abc','/jogos?hub=search','/jogos?league=abc','/jogos?access_token=secret','/jogos?sport=football&sport=basketball','/jogos#favoritos']){
 const blocked=setup(url);assert.equal(blocked.api.sync('basketball','all','2027-01-01'),false,url);assert.equal(blocked.changes.length,0);
}
const html=fs.readFileSync('jogos.html','utf8');assert.match(html,/id="sbCalendarDate" type="date"/);assert.match(html,/id="sbCalendarShare"/);
const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));
assert(manifest.shortcuts.some(x=>x.url==='/jogos?sport=football'));assert(manifest.shortcuts.some(x=>x.url==='/jogos?sport=basketball'));
// Run the actual runtime share handler, with the native mobile share,
// desktop clipboard and manual fallback. Cancelling native share is not copying.
const start=games.indexOf('async function sbShareCalendar(){'),end=games.indexOf('function sbSelectCalendarDate(',start);
assert(start>=0&&end>start);
(async()=>{
 const feedback=[],copied=[],shared=[];
 const context={sbCalendar:s.api,sport:'basketball',status:'live',date:()=> '2027-01-07',location:{origin},URL,fixtureDayName:d=>d,sbPrimarySelectionKey:()=> 'basketball|live|2027-01-07',sbCalendarMessage:(...args)=>feedback.push(args),navigator:{share:async v=>{shared.push(v)},clipboard:{writeText:async url=>copied.push(url)}}};
 vm.createContext(context);vm.runInContext(games.slice(start,end),context);
 await context.sbShareCalendar();assert.equal(shared[0].url,origin+path);assert.equal(copied.length,0);
 context.navigator.share=undefined;await context.sbShareCalendar();assert.equal(copied[0],origin+path);assert.deepEqual(feedback.at(-1),['Link copiado.']);
 context.navigator.clipboard={writeText:async()=>{throw Error('unavailable')}};await context.sbShareCalendar();assert.deepEqual(feedback.at(-1),['Seleciona e copia o link.',origin+path]);
 context.navigator.share=async()=>{throw Object.assign(Error('cancelled'),{name:'AbortError'})};const before=feedback.length;await context.sbShareCalendar();assert.equal(feedback.length,before);
 console.log('PASS calendar: device sport, exact public deep links, 30-day bounds, offline behavior, safe URL sync, native share, copy fallback, PWA shortcuts.');
})().catch(err=>{console.error(err);process.exitCode=1;});
