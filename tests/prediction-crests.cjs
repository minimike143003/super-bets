const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('pwa/home-runtime-v10.js','utf8');
const code=source.slice(source.indexOf('function predictionNameKey'),source.indexOf('const sbPredictionDialog='));
const club=n=>'https://img.thesports.com/football/team/'+n+'.png';
const db=n=>'https://r2.thesportsdb.com/images/media/team/badge/'+n+'.png';
const fixture=(h,a,hl,al,competition='Portuguese Primeira Liga')=>({home:h,away:a,home_logo:hl,away_logo:al,competition_name:competition});
const calls=[],storage=new Map(),fixtureRows=[];
let clock=Date.parse('2026-12-29T12:00:00Z'),eventRows=[],teamRows={};
class Clock extends Date{static now(){return clock;}}
const context={URL,URLSearchParams,AbortSignal,Date:Clock,setTimeout(){},navigator:{onLine:true},window:{SBFixtureCache:{read:()=>({matches:fixtureRows})}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},sbPredLisbonDay:()=> '2026-12-29',fetch:async url=>{
 calls.push(url);const u=new URL(url,'https://test.invalid');
 if(u.pathname==='/api/live')return {ok:true,json:async()=>({matches:fixtureRows})};
 if(u.pathname.endsWith('searchevents.php'))return {ok:true,json:async()=>({events:eventRows})};
 if(u.pathname.endsWith('searchteams.php'))return {ok:true,json:async()=>({teams:teamRows[u.searchParams.get('t')]||[]})};
 return {ok:false,status:503};
}};
vm.createContext(context);vm.runInContext(code,context);
const run=(fn,...args)=>context[fn](...args);
(async()=>{
 const league='PRIMEIRA LIGA PORTUGUESA',teams=['Benfica','Sporting'];
 const row=fixture('Sporting CP','SL Benfica',club('scp'),club('slb'));
 assert.equal(run('predictionFixtureBadges',[row],teams,league).homeBadge,club('slb'),'reverse fixture correctly ordered');
 assert.equal(run('predictionFixtureBadges',[row],teams,league).awayBadge,club('scp'));
 assert.equal(run('predictionFixtureBadges',[fixture('Benfica U20','Sporting U20',club('y1'),club('y2'))],teams,league).homeBadge,'','never use senior/youth mismatches');
 assert.equal(run('predictionFixtureBadges',[row,fixture('Benfica','Sporting',club('other'),club('scp'))],teams,league).homeBadge,'','ambiguous images are not guessed');
 assert.equal(run('predictionBadgeUrl','https://img.thesports.com.evil.test/a.png'),'');
 assert.equal(run('predictionBadgeUrl','javascript:alert(1)'),'');
 fixtureRows.push(row);const results=await run('predictionResolveBadges',{teams,league,day:'2026-12-29'},()=>{});
 assert.equal(results.homeBadge,club('slb'));assert.equal(results.awayBadge,club('scp'));
 assert(!calls.some(u=>u.includes('searchevents')),'both emblems available from Jogos: no event lookup');
 fixtureRows.length=0;eventRows=[{strHomeTeam:'Sporting CP',strAwayTeam:'Benfica',strHomeTeamBadge:db('sporting'),strAwayTeamBadge:'',strLeague:'Portuguese Primeira Liga',strCountry:'Portugal'}];
 teamRows.benfica=[{strTeam:'Benfica U20',strBadge:db('youth'),strCountry:'Portugal'},{strTeam:'SL Benfica',strBadge:db('benfica'),strCountry:'Portugal'}];
 const fallback=await run('predictionResolveBadges',{teams,league,day:'2026-11-29'},()=>{});
 assert.equal(fallback.homeBadge,db('benfica'),'partial event response filled by exact team search');
 assert.equal(fallback.awayBadge,db('sporting'),'reversed event image mapped to correct side');
 run('predictionSaveCached','partial',{country:'Portugal'},true);
 assert.equal(storage.size,0,'country-only response cannot persist for a week');
 assert(run('predictionGetCached','partial',true));clock+=61000;
 assert.equal(run('predictionGetCached','partial',true),null);
 run('predictionSaveCached','vip',fallback,false);assert.equal(storage.size,0,'VIP association never persisted');
 run('predictionSaveCached','public',fallback,true);assert(storage.has('sb_crest_v2:public'));
 vm.runInContext('predictionFailedImages.set("'+db('benfica')+'",Date.now()+120000)',context);
 assert.equal(run('predictionGetCached','public',true),null,'failed image invalidates a previously complete cached pair');
 // The actual image helper must leave a visible fallback after a decode/network error.
 function node(tag){
  return {tag,children:[],dataset:{},attrs:{},className:"",isConnected:true,append(n){n.parent=this;this.children.push(n);},setAttribute(k,v){this.attrs[k]=v;},querySelector(t){return this.children.find(n=>n.tag===t)||null;},remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}};
 }
 context.document={createElement:node};
 const crest=run('predictionMakeCrest','Sporting CP',db('crest'),{});
 const image=crest.querySelector('img');assert.equal(crest.children[0].textContent,'SC');assert.equal(crest.dataset.loaded,'false');
 image.onload();assert.equal(crest.dataset.loaded,'true');
 image.onerror();assert.equal(crest.dataset.loaded,'false');assert.equal(crest.querySelector('img'),null);assert.equal(crest.children[0].textContent,'SC');
 run('predictionSetCrest',crest,club('alternate'),{});crest.querySelector('img').onload();assert.equal(crest.dataset.loaded,'true');
 console.log('PASS prediction crests: fixture fallback, alias and reversal, youth/ambiguous identity guard, exact team fallback, URL guard, partial expiry, VIP privacy, failed cache invalidation.');
})().catch(error=>{console.error(error);process.exitCode=1;});
