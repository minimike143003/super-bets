const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const s=fs.readFileSync('pwa/notifications-v1.js','utf8'),code=s.slice(s.indexOf('async function monitorGames()'),s.indexOf('async function monitorNews()'));
let now=Date.parse('2026-12-29T13:00:00Z');class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
const calls=[],fetch=(path,opts)=>new Promise(resolve=>calls.push({path,opts,resolve}));
const context={window:{},document:{hidden:false},navigator:{onLine:true},settings:{start:true,final:true,goals:true},targets:()=>({clubs:[],favorites:[{sport:'football'}]}),sportOf:x=>x,Date:Clock,Intl,URLSearchParams,AbortSignal,monitorPending:new Set(),fixtureFetched:{football:0},fixtureAttempt:{football:0},liveFetched:{football:0},liveAttempt:{football:0},lisbonDay:()=>new Date(now).toISOString().slice(0,10),fetch,observeFixtures:()=>{}};
vm.createContext(context);vm.runInContext(code,context);
const response=()=>new Response('{"matches":[]}');
(async()=>{
 const first=context.monitorGames();assert.equal(calls.length,2);assert.match(calls[0].path,/status=live/);assert.match(calls[1].path,/status=all/);
 calls[0].resolve(response());await new Promise(r=>setImmediate(r));
 now+=10000;const next=context.monitorGames();assert.equal(calls.length,3,'next live check runs while full calendar remains pending');assert.match(calls[2].path,/status=live/);
 await context.monitorGames();assert.equal(calls.length,3,'overlapping live poll does not duplicate');
 calls[1].resolve(response());calls[2].resolve(response());await Promise.all([first,next]);
 context.document.hidden=true;now+=60000;await context.monitorGames();assert.equal(calls.length,3,'hidden tab does not poll');
 context.document.hidden=false;now=Date.parse('2027-07-01T13:00:00Z');const summer=context.monitorGames();assert.equal(calls.length,5);assert.match(calls[3].path,/date_from=2027-06-30/);calls[3].resolve(response());calls[4].resolve(response());await summer;
 console.log('PASS notification polling: independent fast and full polls, no overlapping duplicates, hidden-tab pause, Lisbon DST range.');
})().catch(err=>{console.error(err);process.exitCode=1;});
