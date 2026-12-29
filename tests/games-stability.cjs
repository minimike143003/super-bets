const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('pwa/games-runtime-v14.js','utf8');
const read=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const now=Date.parse('2026-12-29T13:00:00Z');let clock=now;
class Clock extends Date{static now(){return clock;}}
const label={},syncState={},syncSub={},note={},calls=[],dailyCatalogueCache=new Map();
const state={Date:Clock,Intl,URL,Map,Set,Promise,sport:"football",document:{getElementById:()=>note},label,syncState,syncSub,dailyCatalogueCache,
 esc:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
 field:(g,ks,d='')=>ks.map(k=>g[k]).find(x=>x!==undefined&&x!=='')??d,
 mainLeagueDefinitions:[{name:'Liga Portugal Betclic'}],matchMainLeague:()=>true,
 normaliseLiveCompetition:v=>String(v||'').toLowerCase(),fixtureIdentity:g=>g.id,fixtureDay:g=>g.date,statusOf:g=>g.status,matchKickoff:g=>g.time,
 addDaysISO:(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10),
 mergeFixtures:(...sets)=>[...new Map(sets.flat().map(g=>[g.id,g])).values()],
 fetchMatchRange:async(s,st,a,b)=>{calls.push([s,a,b]);return reply(a);}
};
let phase=0;
const fixture=(id,status,time,date='2026-12-29',observed=now-1000)=>({id,status,time,date,_sbObservedAt:observed});
const future=fixture('future','upcoming','2026-12-29T20:45:00Z'),final=fixture('final','finished','2026-12-29T10:00:00Z'),live=fixture('live','live','2026-12-29T12:00:00Z'),started=fixture('started','upcoming','2026-12-29T12:40:00Z'),wrong=fixture('wrong','upcoming','2026-12-30T20:45:00Z','2026-12-30'),old=fixture('stale','finished','2026-12-29T10:00:00Z','2026-12-29',now-200000);
const rangeFuture=fixture('rangeFuture','upcoming','2027-01-05T20:00:00Z','2027-01-05');
function reply(a){if(a==='2026-12-29')return {matches:[future],partial:false};if(phase===0)return {matches:[rangeFuture],partial:true};if(phase===1)throw Error('temporary');return {matches:[],partial:false};}
vm.createContext(state);
vm.runInContext(read('function competitionInitials','function normaliseLiveCompetition')+read('function sbRetainFutureCatalogue','// Short, per-tab snapshot')+read('function sbPrimaryLabel','function sbPaintPrimary')+read('function sbPrimaryRefreshDelay','function sbDuePrimary'),state);
(async()=>{
 const supplied='https://img.thesports.com/football/competition/test.png';
 const html=state.competitionBadgeHtml({competition_logo:supplied},'Liga Portugal Betclic','Portugal');
 assert.match(html,/data-fallback="https:\/\/img\.thesports\.com/);
 state.sport="basketball";assert(!state.competitionBadgeHtml({competition_logo:supplied},"Liga Portugal Betclic","Portugal").includes("media.api-sports.io/football"));state.sport="football";
 const handler=html.match(/onerror="([^"]+)"/)[1],removed=[];
 const parent={textContent:'',classList:{remove(c){removed.push(c);}}};
 const img={dataset:{fallback:supplied,final:'PB'},parentElement:parent};
 Function(handler).call(img);assert.equal(img.src,supplied);assert.equal(img.dataset.fallback,'');
 Function(handler).call(img);assert.equal(parent.textContent,'PB');assert.deepEqual(removed,['has-logo']);
 const team=state.sbTeamBadgeHtml('Sporting CP','https://img.thesports.com/x.png');
 const teamHandler=team.match(/onerror="([^"]+)"/)[1];let placeholder;
 Function('document',teamHandler).call({dataset:{crestText:'SC',crestClass:'team-placeholder'},replaceWith(x){placeholder=x;}},{createElement:()=>({setAttribute(){}})});
 assert.equal(placeholder.textContent,'SC');assert.equal(placeholder.className,'team-placeholder');assert.match(state.sbTeamBadgeHtml('ES Ben Aknoun',null),/>EBA</);
 const retained=state.sbKeepPartialFixtures([{...future,id:'new'}],{at:now,matches:[future,final,live,started,wrong,old]},'2026-12-29','all',now);
 assert.equal(retained.retainedCount,2);assert.deepEqual(Array.from(retained.matches,x=>x.id),['future','final','new']);
 assert.equal(state.sbKeepPartialFixtures([],{at:now,matches:[live]},'2026-12-29','live',now).retainedCount,0);
 state.sbPrimaryLabel({at:now,partial:false});state.sbCatalogueLabel(true);assert.equal(syncState.textContent,'OK');assert.match(label.textContent,/Atualizado às/);assert.match(note.textContent,/14 dias/);
 state.sbPrimaryLabel({at:now,partial:true,retainedCount:2});assert.equal(syncState.textContent,'PARCIAL');assert.match(label.textContent,/2 jogos mantidos/);
 state.sbPrimaryLabel({at:now,refreshFailed:true});assert.match(label.textContent,/Sem ligação/);
 assert.equal(state.sbPrimaryRefreshDelay('2026-12-29','2026-12-29','all',{partial:true}),20000);
 assert.equal(state.sbPrimaryRefreshDelay('2026-12-29','2026-12-29','all',{partial:true,sourceLimited:true}),59000);
 let catalogue=await state.loadDailyCatalogue('football','2026-12-29');assert(catalogue.partial);assert.equal(calls.length,2);
 clock+=61000;phase=1;catalogue=await state.loadDailyCatalogue('football','2026-12-29');assert(catalogue.partial);assert.equal(calls.length,3,'retry only the incomplete range');assert(catalogue.matches.some(x=>x.id==='rangeFuture'),'known future match retained during source failure');
 clock+=61000;phase=2;catalogue=await state.loadDailyCatalogue('football','2026-12-29');assert(!catalogue.partial);assert.equal(calls.length,4);assert(!catalogue.matches.some(x=>x.id==='rangeFuture'),'complete response removes an absent fixture');
 console.log('PASS games stability: actual league/team image failure paths, independent day/catalogue status, exact partial retention, no stale live state, bounded and selective catalogue retry.');
})().catch(err=>{console.error(err);process.exitCode=1;});
