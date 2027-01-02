const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('pwa/games-runtime-v14.js','utf8');
const code=source.slice(source.indexOf('const sbFixtureNodeSignatures='),source.indexOf('function sbFavoriteLeagueMeta'));
const doc={activeElement:null};
let created=0;
class Node{
 constructor(className='',dataset={}){this.className=className;this.dataset=dataset;this.children=[];this.parentElement=null;}
 get firstElementChild(){return this.children[0]||null;}
 get nextElementSibling(){const p=this.parentElement;return p?.children[p.children.indexOf(this)+1]||null;}
 matches(q){return q==='button'?this.tag==='button':q.startsWith('#')?this.id===q.slice(1):q.startsWith('.')?this.className.split(' ').includes(q.slice(1)):false;}
 querySelectorAll(q){return this.children.flatMap(n=>[...(n.matches(q)?[n]:[]),...n.querySelectorAll(q)]);}
 querySelector(q){return this.querySelectorAll(q)[0]||null;}
 contains(n){return this===n||this.children.some(c=>c.contains(n));}
 append(n){this.insertBefore(n,null);}
 insertBefore(n,b){if(n===b)return; if(n.parentElement)n.remove();const i=b===null?this.children.length:this.children.indexOf(b);assert(i>=0);this.children.splice(i,0,n);n.parentElement=this;}
 remove(){if(!this.parentElement)return;if(this.contains(doc.activeElement))doc.activeElement=doc.body;const p=this.parentElement;p.children.splice(p.children.indexOf(this),1);this.parentElement=null;}
 replaceWith(n){const p=this.parentElement;p.insertBefore(n,this);this.remove();}
 focus(){doc.activeElement=this;}
}
const box=new Node('matches');doc.body=new Node('body');doc.body.append(box);doc.activeElement=doc.body;
const panel=new Node('favorites');panel.id='sbMatchFavorites';box.append(panel);
function parse(markup){
 created++;
 if(markup.includes('class="live-fixtures-layout"'))return new Node('live-fixtures-layout');
 if(markup.startsWith('<section')){const n=new Node('live-section');n.append(new Node('live-competition-grid'));return n;}
 if(markup.includes('class="live-section-title"')){const n=new Node('live-section-title');n.markup=markup;return n;}
 const key=markup.match(/data-fold-key="([^"]+)"/)[1],id=markup.match(/data-match-id="([^"]+)"/)?.[1];
 const n=new Node('competition-block'),b=new Node('sb-fixture-group-toggle',{foldKey:key});b.tag='button';n.append(b);
 if(id){const match=new Node('fixture-card',{matchId:id});match.tag='button';match.markup=markup;n.append(match);}
 return n;
}
doc.createElement=(tag)=>{assert.equal(tag,'template');return {content:{},set innerHTML(markup){this.content.firstElementChild=parse(markup);}};};
const ctx={document:doc,box,WeakMap,Map,Set,queueMicrotask,requestAnimationFrame:cb=>cb()};
vm.createContext(ctx);vm.runInContext(code,ctx);
const make=(key,score,start=100,open=true)=>{const markup='<div class="competition-block"><button data-fold-key="'+key+'"></button>'+(open?'<button data-match-id="'+key+'" data-live-start="'+start+'">'+score+'</button>':'')+'</div>';return {key,markup,signature:ctx.sbFixtureMarkupSignature(markup)};};
const section=(key,groups)=>({key,className:'live-section sb-rank-'+key,header:'<div class="live-section-title">'+key+groups.length+'</div>',groups});
const a=make('premier','1:0'),b=make('liga','0:0'),c=make('serie','2:0');
ctx.sbPaintFixtureLayout([section('main',[a,b]),section('other',[c])]);
const layout=box.querySelector('.live-fixtures-layout'),main=layout.children[0],grid=main.querySelector('.live-competition-grid'),first=grid.children[0],second=grid.children[1],other=layout.children[1];
const star=new Node('sb-match-star',{favoriteKey:'liga'});star.tag='button';second.append(star);star.focus();
const count=created;
ctx.sbPaintFixtureLayout([section('main',[make('premier','1:0',999),make('liga','0:0',999)]),section('other',[c])]);
assert.equal(created,count,'clock timestamp alone does not parse or replace DOM');
assert.equal(doc.activeElement,star);assert.equal(box.children[0],panel);
ctx.sbPaintFixtureLayout([section('main',[make('premier','2:0'),b]),section('other',[c])]);
assert.notEqual(grid.children[0],first);assert.equal(grid.children[1],second);assert.equal(layout.children[1],other);assert.equal(doc.activeElement,star);
const edited=grid.children[0],focus=edited.querySelector('.fixture-card');focus.focus();
ctx.sbPaintFixtureLayout([section('main',[make('premier','3:0'),b]),section('other',[c])]);
assert.notEqual(grid.children[0],edited);assert.equal(doc.activeElement.dataset.matchId,'premier','focus restored to the replaced match');
const kept=grid.children[0];
ctx.sbPaintFixtureLayout([section('other',[c]),section('main',[b,make('premier','3:0'),make('new','0:0',100,false)])]);
assert.equal(layout.children[0],other);assert.equal(layout.children[1],main);assert.equal(grid.children[0],second);assert.equal(grid.children[1],kept);assert.equal(grid.children[2].querySelector('.fixture-card'),null);
ctx.sbPaintFixtureLayout([section('main',[b])]);
assert.deepEqual(layout.children,[main]);assert.deepEqual(grid.children,[second]);
assert.equal(box.children[0],panel);

// Same shared registration code is used on desktop site and installed app.
const install=fs.readFileSync('pwa/install-v5.js','utf8');
const start=install.indexOf(' function connectNavigationWarmup('),end=install.indexOf(" if('serviceWorker' in navigator&&window.isSecureContext)",start);
function warmHarness({path='/',mobile=false,installed=false,saveData=false,active=true}={}){
 let now=Date.parse('2027-01-02T00:00:00Z'),timers=[],calls=[],events={},winEvents={},swEvents={};
 class Clock extends Date{static now(){return now;}}
 const worker={postMessage:v=>calls.push(v)},registration={active:active?worker:null};
 const location=new URL(path,'https://sb.test');
 const document={hidden:false,readyState:'complete',addEventListener:(k,fn)=>events[k]=fn};
 const window={matchMedia:()=>({matches:mobile}),addEventListener:(k,fn)=>winEvents[k]=fn};
 const navigator={onLine:true,connection:{saveData,effectiveType:'4g'},serviceWorker:{controller:null,addEventListener:(k,fn)=>swEvents[k]=fn}};
 const ctx={document,window,navigator,location,URL,Date:Clock,standalone:()=>installed,setTimeout:fn=>{timers.push(fn);return fn;},clearTimeout:fn=>{timers=timers.filter(x=>x!==fn)}};
 vm.createContext(ctx);vm.runInContext(install.slice(start,end),ctx);ctx.connectNavigationWarmup(registration);
 const flush=()=>{while(timers.length){const batch=timers;timers=[];batch.forEach(fn=>fn());}};
 const link=url=>({href:new URL(url,location).href,target:'',hasAttribute:()=>false,contains:()=>false});
 const send=(type,a,extra={})=>events[type]?.({type,button:0,pointerType:'touch',target:{closest:()=>a},...extra});
 return {calls,events,winEvents,swEvents,document,navigator,registration,worker,send,link,flush,advance:ms=>{now+=ms;}};
}
let h=warmHarness();assert.equal(h.calls.length,0);h.flush();assert.equal(h.calls.length,1);assert.equal(h.calls[0].path,'/jogos');
h.send('pointerdown',h.link('/jogos?sport=basketball'));h.events.visibilitychange();h.flush();assert.equal(h.calls.length,1,'idle and pointer intents share a cooldown');
h.advance(76000);h.send('pointerdown',h.link('/jogos?sport=basketball&date=2027-01-03'));assert.equal(h.calls.length,2);assert.equal(h.calls[1].path,'/jogos','public query is stripped before warmup');
h.advance(76000);for(const path of ['/jogos?access_token=secret','/jogos?sport=football&sport=basketball','/profile','/admin','https://outside.test/jogos','/#news'])h.send('pointerdown',h.link(path));assert.equal(h.calls.length,2);
h=warmHarness({mobile:true,installed:true,path:'/jogos'});h.send('pointerdown',h.link('/#home'));assert.equal(h.calls.length,1);assert.equal(h.calls[0].path,'/');h.flush();assert.deepEqual(h.calls.map(x=>x.path),['/','/jogos'],'installed app also warms initial screen once');h.events.visibilitychange();h.flush();assert.equal(h.calls.length,2);
h.advance(76000);h.events.visibilitychange();h.flush();assert.deepEqual(h.calls.map(x=>x.path),['/','/jogos','/'],'only the opposite screen warms again');
h=warmHarness({saveData:true});h.flush();h.send('pointerdown',h.link('/jogos'));assert.equal(h.calls.length,0);
h=warmHarness({active:false});h.flush();assert.equal(h.calls.length,0);h.registration.active=h.worker;h.swEvents.controllerchange();h.flush();assert.equal(h.calls.length,1);
h=warmHarness({path:'/profile'});h.flush();assert.equal(h.calls.length,0);h.send('pointerdown',h.link('/jogos'));assert.equal(h.calls.length,1,'profile only warms on navigation intent');
console.log('PASS navigation fluency: unchanged competition nodes, crests and controls retained; focus, reorder, removals; idle/touch public warmups only, cooldown and connection guards.');
