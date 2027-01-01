/* Exercise the actual production date/refresh helpers with a controllable clock. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const home=fs.readFileSync('pwa/home-matchday-v4.js','utf8'),games=fs.readFileSync('pwa/games-runtime-v14.js','utf8');
const extract=(source,a,b)=>{const start=source.indexOf(a),end=source.indexOf(b,start);assert(start>=0&&end>start);return source.slice(start,end);};
let now=Date.parse('2027-01-01T23:59:55Z');class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
const day=(d=new Clock())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const calls=[],editions=new Map(),homeDoc={hidden:false,documentElement:{dataset:{sbView:'home'}}},homeNav={onLine:true};
const ctx={Date:Clock,day,document:homeDoc,navigator:homeNav,mode:'tomorrow',paintedDate:'2027-01-02',read:d=>editions.get(d),refresh:()=>calls.push('refresh'),paint:(d,item,state)=>calls.push([d,!!item,state.failed])};
vm.createContext(ctx);vm.runInContext(extract(home,' const tomorrow=',' const snapshotKey=')+extract(home,' function freshness(',' function refreshControls(')+extract(home,' function maintainHomeDay(){',' setInterval(maintainHomeEdition'),ctx);
assert.equal(vm.runInContext('selectedDate()',ctx),'2027-01-02');ctx.maintainHomeDay();assert.equal(calls.length,0);
editions.set('2027-01-02',{at:now});ctx.maintainHomeEdition();assert.equal(calls.length,0,'fresh future calendar is not fetched again');
now+=10000;assert.equal(vm.runInContext('selectedDate()',ctx),'2027-01-03');ctx.maintainHomeDay();assert.deepEqual(calls,['refresh'],'tomorrow rolls over at midnight');
ctx.paintedDate='2027-01-03';homeDoc.hidden=true;ctx.maintainHomeEdition();assert.equal(calls.length,1);homeDoc.hidden=false;ctx.maintainHomeEdition();assert.equal(calls.length,2,'stale future day revalidates');
ctx.mode='today';homeNav.onLine=false;ctx.maintainHomeDay();assert.deepEqual(calls.at(-1),['2027-01-02',true,true],'offline rollover displays the correct cached day without fetching');
const gameCalls=[],cache=new Map(),g={Date:Clock,Intl,sport:'basketball',status:'all',day:2,sbPinnedCalendarDate:'',lisbonDay:day,activePrimaryKey:'basketball|all|2027-01-03',lastPrimaryStarted:now,primaryFixtureCache:cache,detailSession:null,document:{hidden:false},navigator:{onLine:true},primaryLoadingKey:'basketball|all|2027-01-03',load:()=>gameCalls.push('load')};
vm.createContext(g);vm.runInContext(extract(games,'function date(){','function renderLiveRadar(')+extract(games,'function sbPrimaryRefreshDelay(','function refresh(force='),g);
assert.equal(g.sbPrimarySelectionKey(),'basketball|all|2027-01-04');assert(g.sbDuePrimary(),'new date requires refresh despite fresh old request');g.sbResumeMatchday();assert.deepEqual(gameCalls,['load'],'old in-flight request cannot block new calendar');g.activePrimaryKey=g.sbPrimarySelectionKey();g.primaryLoadingKey=g.activePrimaryKey;g.sbResumeMatchday();assert.equal(gameCalls.length,1,'same in-flight request not repeated');assert.equal(g.sbDuePrimary(),false);
// Lisbon is UTC+1 in summer: rollover must occur at 23:00 UTC.
now=Date.parse('2027-07-01T22:59:59Z');g.day=0;g.activePrimaryKey='basketball|all|2027-07-01';g.lastPrimaryStarted=now;assert(!g.sbDuePrimary());now+=2000;assert.equal(g.sbPrimarySelectionKey(),'basketball|all|2027-07-02');assert(g.sbDuePrimary());
assert(games.includes('if(generation!==loadGeneration||key!==sbPrimarySelectionKey())return;'),'late old-day results guarded');assert(games.includes('if(activePrimaryKey!==sbPrimarySelectionKey())return;'),'stale rendering and persistence guarded');
console.log('PASS calendar rollover: Lisbon winter/summer boundary, offline behavior, existing fetch deduplication and future-calendar refresh.');
g.sbPinnedCalendarDate='2027-08-01';assert.equal(g.date(),'2027-08-01');now+=86400000;assert.equal(g.date(),'2027-08-01','explicit date stays fixed across Lisbon midnight');
