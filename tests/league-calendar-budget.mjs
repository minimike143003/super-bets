import fs from 'node:fs';import assert from 'node:assert/strict';
const src=fs.readFileSync('src/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const store=new Map();let calls=0,mode='ok',retry=0,maxCalls=0,requestDates=[];
const add=()=>{calls++;assert(calls<=50,'calendar subrequest budget exceeded')};
globalThis.caches={default:{async match(key){add();if(mode==='cache-fails')throw Error('cache read failed');return store.get(key.url)?.clone();},async put(key,r){add();if(mode==='cache-fails')throw Error('cache write failed');store.set(key.url,r.clone());}}};
globalThis.fetch=async input=>{
 add();const u=new URL(String(input)),date=u.searchParams.get('date');requestDates.push(date);
 assert.equal(u.pathname,'/api/v1/fixtures/');assert.equal(u.searchParams.get('competition'),'portuguese-primeria-liga');
 if(mode==='provider-down')return new Response('unavailable',{status:503});
 if(mode==='invalid-limit'&&u.searchParams.get('limit')==='200'){retry++;return new Response('invalid',{status:400});}
 return Response.json({matches:[{id:'m-'+date,competition_slug:'portuguese-primeria-liga',time:date+'T12:00:00Z'}]});
};
const request=async(part,slug='portuguese-primeria-liga')=>{
 calls=0;const r=await worker.fetch(new Request('https://test.invalid/api/league?sport=football&slug='+slug+'&section=calendar&part='+part),{},{});maxCalls=Math.max(maxCalls,calls);return r;
};
const first=await request(0);assert.equal(first.status,200);const a=(await first.json()).data;assert.equal(a.planVersion,6);assert.equal(a.parts,4);assert.equal(a.dates.length,8);assert.equal(a.partial,false);assert.equal(a.nextPart,1);
const today=new Date().toISOString().slice(0,10);assert.equal(a.dates[0],today,'nearest future first');
const all=[...a.dates];for(let part=1;part<a.parts;part++){const r=await request(part);assert.equal(r.status,200);const c=(await r.json()).data;assert.equal(c.part,part);assert.equal(c.successfulDates.length,8);all.push(...c.dates);}
assert.equal(new Set(all).size,32);assert(maxCalls<=26, 'cache and request operations fit the budget');
assert.equal((await request(4)).status,400);assert.equal((await request('-1')).status,400);assert.equal((await request('0.5')).status,400);
const before=requestDates.length;assert.equal((await request(0)).status,200);assert.equal(requestDates.length,before,'reuses aggregate cache');
store.clear();mode='cache-fails';const c=(await (await request(0)).json()).data;assert.equal(c.matches.length,8);assert.equal(c.partial,false,'cache failure cannot discard successful provider data');
store.clear();mode='invalid-limit';const b=(await (await request(0)).json()).data;assert.equal(b.matches.length,8);assert.equal(retry,8);assert(maxCalls<=34,'bounded retry still fits free quota');
store.clear();mode='provider-down';const failed=(await (await request(0)).json()).data;assert.equal(failed.partial,true);assert.equal(failed.failedDates.length,8);assert.equal(failed.successfulDates.length,0);assert.equal(failed.matches.length,0);
console.log('PASS calendar: bounded day blocks, all dates retained, cache fallback, bounded limit retry, explicit unavailable days');
