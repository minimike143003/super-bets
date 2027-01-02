const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('pwa/games-runtime-v14.js','utf8'),journey=fs.readFileSync('pwa/match-journey-v1.js','utf8'),html=fs.readFileSync('jogos.html','utf8'),css=fs.readFileSync('pwa/match-simple-v1.css','utf8');
const env={};vm.createContext(env);
vm.runInContext(src.slice(src.indexOf('function sbMatchSimpleTabs('),src.indexOf('function showDetail('))+'\nthis.h={sbMatchSimpleTabs,sbMatchSetMoreTabs};',env);
const {sbMatchSimpleTabs,sbMatchSetMoreTabs}=env.h;
for(const sport of ['football','basketball']){
 const {primaryTabs,secondaryTabs}=sbMatchSimpleTabs(sport);
 assert.equal(JSON.stringify(primaryTabs.map(x=>x[0])),JSON.stringify(['overview','tab0','tab1','tab2','form']));
 assert.equal(primaryTabs[3][1],sport==='football'?'Alinhamentos':'Jogadores');
 assert.equal(primaryTabs[4][1],'Histórico');
 const keys=[...primaryTabs,...secondaryTabs].map(x=>x[0]);
 assert.equal(new Set(keys).size,keys.length);
 assert.equal(keys.length,sport==='football'?9:7);
 for(const key of ['table','related'])assert(keys.includes(key));
 assert.equal(keys.includes('players'),sport==='football');assert.equal(keys.includes('goals'),sport==='football');
}
function element(){return {hidden:false,attrs:{},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k];}};}
const extra=element(),more=element(),session={},content={querySelector:q=>q==='#mcExtraTabs'?extra:q==='[data-mc-more-tabs]'?more:null};
sbMatchSetMoreTabs(content,session,false);assert(extra.hidden);assert.equal(session.moreTabsOpen,false);assert.equal(more.attrs['aria-expanded'],'false');
sbMatchSetMoreTabs(content,session,true);assert(!extra.hidden);assert.equal(session.moreTabsOpen,true);assert.equal(more.attrs['aria-expanded'],'true');
sbMatchSetMoreTabs(content,session,false);assert(extra.hidden);
const map={sbMatchActionsToggle:element(),sbMatchActions:element(),sbMatchShare:element(),sbMatchShareNative:element(),sbMatchShareUrl:element(),sbMatchShareStatus:element(),sbMatchTeamActions:{replaceChildren(){this.cleared=true;}}};
const je={document:{getElementById:id=>map[id]},navigator:{},clearTimeout(){},feedbackTimer:null,current:{id:'17'}};
vm.createContext(je);vm.runInContext(journey.slice(journey.indexOf('function setActions('),journey.indexOf('function open(raw)'))+'\nthis.h={setActions,setShare};',je);
je.h.setShare();assert(!map.sbMatchActionsToggle.hidden);assert(map.sbMatchActions.hidden);assert(!map.sbMatchShare.hidden);assert(map.sbMatchTeamActions.cleared);
je.h.setActions(true);assert(!map.sbMatchActions.hidden);assert.equal(map.sbMatchActionsToggle.attrs['aria-expanded'],'true');
je.current=null;je.h.setShare();assert(map.sbMatchActionsToggle.hidden);assert(map.sbMatchActions.hidden);assert(map.sbMatchShare.hidden);
assert(html.includes('id="sbMatchActionsToggle" aria-expanded="false" aria-controls="sbMatchActions" hidden'));
assert(html.includes('id="sbMatchActions" hidden><div id="sbMatchShare" hidden'));
assert(html.includes('id="sbMatchTeamActions"'));
assert(html.includes('data-sb-no-recolor href="/pwa/match-simple-v1.css'));
assert(src.includes('moreOpen=Boolean(session?.moreTabsOpen)'));
assert(src.includes('sbMatchSetMoreTabs(detailContent,session,false);if(wasExtra)more?.focus'));
assert(src.includes('data-detail-refresh>↻ Atualizar</button></div></section></div>'));
assert(journey.includes('target.append(row)'));
assert(css.includes('#detailOverlay #mcExtraTabs[hidden]{display:none!important}'));
assert(css.includes('repeat(6,minmax(0,1fr))'));assert(css.includes('repeat(3,minmax(0,1fr))'));
console.log('PASS match simplification: football and basketball tabs, reversible disclosure, preserved history, share and following actions, mobile layout and score refresh.');
