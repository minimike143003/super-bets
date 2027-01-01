import fs from 'node:fs';import assert from 'node:assert/strict';
const code=fs.readFileSync('src/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const store=new Map(),calls=[];
globalThis.caches={default:{async match(key){return store.get(key.url)?.clone();},async put(key,r){store.set(key.url,r.clone());}}};
globalThis.fetch=async input=>{const u=new URL(String(input));calls.push(u.href);if(u.pathname.includes('/fixtures/')){const st=u.searchParams.get('status');return Response.json({matches:[{id:st==='live'?'42':st==='upcoming'?'43':'44',home:'Home',away:'Away',status:st,home_score:1,away_score:0}]});}if(u.pathname.includes('/widget/match/'))return Response.json({match:{id:'42',status:'live',home:'Home',away:'Away',home_score:1,away_score:0}});throw Error('unexpected '+u);};
const ctx={waitUntil(){}},env={};const request=p=>worker.fetch(new Request('https://test.invalid'+p),env,ctx);
const d='2026-12-28',p='/api/live?sport=football&date_from='+d+'&date_to='+d+'&status=';
let r=await request(p+'live');assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/max-age=8/);let data=await r.json();assert.equal(data.matches.length,1);assert(Number.isFinite(data.matches[0]._sbObservedAt));const timestamp=data.matches[0]._sbObservedAt;assert.equal(calls.length,1);
r=await request(p+'all');data=await r.json();assert.equal(data.matches.length,3);assert.equal(calls.length,3,'full request reuses live-state bucket');assert.equal(data.matches.find(g=>g.id==='42')._sbObservedAt,timestamp);
r=await request('/api/live-detail?sport=football&id=42');assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/max-age=6/);data=await r.json();assert(Number.isFinite(data._sbObservedAt));assert.equal(data.match.id,'42');
console.log('PASS worker: independent state caching, observed time preserved, live details fast cache');

const basketballCalls=[];
globalThis.fetch=async input=>{
 const u=new URL(String(input));basketballCalls.push(u);
 if(u.pathname.includes('/widget/match/')&&u.searchParams.get('slug')==='phoenix-suns-vs-philadelphia-76ers')return Response.json({match:{id:'4wyrn1to3lv3q86',home:'Phoenix Suns',away:'Philadelphia 76ers',url:'/basketball/match/phoenix-suns-vs-philadelphia-76ers/',status:'live',status_text:'3rd quarter',periods:[{label:'Q1',home:26,away:33}],home_score:105,away_score:107,box_score:{home:[{name:'Player',pts:26}],away:[]}}});
 return new Response('Not found',{status:404});
};
r=await request('/api/live-detail?sport=basketball&id=phoenix-suns-vs-philadelphia-76ers&slug=match');assert.equal(r.status,200);data=await r.json();assert.equal(data.match.home_score,105);assert.equal(data.match.periods[0].home,26);assert.equal(basketballCalls.length,1);assert.equal(basketballCalls[0].searchParams.get('slug'),'phoenix-suns-vs-philadelphia-76ers');assert.equal(basketballCalls[0].searchParams.get('id'),null);
console.log('PASS basketball old fixture URLs resolve through the provider slug lookup');

// A cache failure is not a provider failure. A quick transient gateway error
// is retried once, while a genuine outage returns 502 (never a fake empty list).
globalThis.caches={default:{async match(){throw Error('cache read failed');},async put(){throw Error('cache write failed');}}};
const attempts=new Map();
globalThis.fetch=async input=>{
 const u=new URL(String(input)),st=u.searchParams.get('status');
 const count=(attempts.get(st)||0)+1;attempts.set(st,count);
 if(st==='live'&&count===1)return new Response('temporary',{status:503});
 return Response.json({matches:[{id:'safe-'+st,status:st,home:'Home',away:'Away'}]});
};
r=await request(p+'all');assert.equal(r.status,200,'a cache outage must not invalidate provider data');
data=await r.json();assert.equal(data.matches.length,3);assert.equal(data.partial,false);
assert.equal(attempts.get('live'),2);assert.equal(attempts.get('upcoming'),1);assert.equal(attempts.get('finished'),1);
let calls429=0;globalThis.fetch=async()=>{calls429++;return new Response('limited',{status:429});};
r=await request(p+'all');assert.equal(r.status,502);assert.equal(calls429,3,'do not retry provider rate limits');
assert.equal((await r.json()).matches,undefined);
let calls503=0;globalThis.fetch=async()=>{calls503++;return new Response('unavailable',{status:503});};
r=await request(p+'live');assert.equal(r.status,502);assert.equal(calls503,2,'persistent transient failures are bounded');
console.log('PASS provider recovery: cache read/write failures are nonfatal, gateway retry is bounded, rate limits and outages are not empty calendars.');
