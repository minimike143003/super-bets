const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('jogos.html','utf8'),css=fs.readFileSync('pwa/games-simple-v1.css','utf8'),hub=fs.readFileSync('pwa/sports-hub-v7.js','utf8'),games=fs.readFileSync('pwa/games-runtime-v14.js','utf8'),app=fs.readFileSync('pwa/app-v7.js','utf8');
assert.match(html,/<main class="wrap sb-games-simple">/);
assert.match(html,/<div class="sb-simple-primary">[\s\S]*?data-sport="football"[\s\S]*?data-day="0"[\s\S]*?data-status="live"/);
const advancedHtml=html.slice(html.indexOf('id="sbGamesMoreFilters" hidden>'),html.indexOf('<div id="sbSportsHub"'));
for(const id of ['sbCalendarDate','sbCalendarShare','liveCompetitionFilter','liveMatchSearch','clearLiveFilters','liveCompetitionRail','sbMatchdayHighlight','liveOverviewTotal'])assert(advancedHtml.includes('id="'+id+'"'),'advanced control retained: '+id);
for(const id of ['sbMobileToolsToggle','sbMobileLeagueToggle','sbGamesMoreFilters','sbSportsHub','sbCalendarDate','listTitle','refreshLiveButton','matches'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id+' remains unique');
assert.match(css,/#sbGamesMoreFilters\[hidden\]/);assert.match(css,/#sbMatchFavorites\[hidden\]/);
assert.match(css,/\.sbx-league-options:not\(\[open\]\)>:not\(summary\)/);
// Run the real sports hub mount in a tiny DOM double. Existing nodes and
// handlers must be moved rather than duplicated or recreated.
class N{
 constructor(name){this.name=name;this.children=[];this.attrs=new Map();this.listeners={};this.hidden=false;this.parent=null;this.classList={toggle:(k,on)=>{this[k]=on;}};}
 append(...nodes){for(const node of nodes){node.remove();this.children.push(node);node.parent=this;}}
 remove(){if(this.parent){const parent=this.parent;parent.children.splice(parent.children.indexOf(this),1);this.parent=null;}}
 setAttribute(k,v){this.attrs.set(k,v);}getAttribute(k){return this.attrs.get(k)||null;}
 addEventListener(k,fn){this.listeners[k]=fn;}
 querySelector(q){return this.children.find(n=>n.name===q)||this.children.map(n=>n.querySelector(q)).find(Boolean)||null;}
}
const outside=new N('outside'),root=new N('#sbSportsHub'),advanced=new N('#sbGamesMoreFilters'),slot=new N('#sbDesktopToolsSlot');
outside.append(advanced,slot,root);advanced.hidden=true;
const calendar=new N('#sbCalendarDate'),originalFn=()=>{};calendar.listeners.change=originalFn;advanced.append(calendar);
const toolbar=new N('.sbh-toolbar'),toolsToggle=new N('[data-sbh-tools-toggle]'),toolsPanel=new N('#sbhExtraTools'),toggle=new N('[data-sbh-compact-toggle]'),details=new N('#sbhBoardDetails'),search=new N('.sbh-search-launch'),searchLabel=new N('.sbh-search-launch>span:nth-child(2)'),mine=new N('[data-sbh-mine]');
toolbar.append(search,searchLabel,mine,toolsToggle);toolsPanel.hidden=true;toggle.setAttribute('aria-expanded','false');
Object.defineProperty(root,'innerHTML',{set(){root.append(toolbar,toolsPanel,toggle,details);}});
root.closest=()=>outside;
const ctx={$:()=>root,document:{getElementById:id=>outside.querySelector('#'+id)},paintBoard:()=>{assert.equal(root.querySelector('#sbhExtraTools'),toolsPanel);assert.equal(root.querySelector('#sbhBoardDetails'),details);}};
vm.createContext(ctx);vm.runInContext(hub.slice(hub.indexOf('function board(){'),hub.indexOf('function paintMarket(')),ctx);
ctx.board();assert.equal(slot.parent,toolbar);assert.equal(advanced.parent,root);assert.equal(calendar.parent,advanced);assert.equal(calendar.listeners.change,originalFn);
assert.equal(toolsPanel.parent,advanced);assert.equal(toggle.parent,advanced);assert.equal(details.parent,advanced);assert.equal(root.querySelector('[data-sbh-tools-toggle]'),null);
assert(advanced.hidden,'advanced options remain closed by default');assert(!toolsPanel.hidden);assert.equal(search.getAttribute('aria-label'),'Pesquisar jogo, clube, liga ou jogador');
toggle.listeners.click();assert.equal(toggle.getAttribute('aria-expanded'),'true');assert.equal(root['sbh-compact-open'],true);toggle.listeners.click();assert.equal(root['sbh-compact-open'],false);
// The real game filter state still drives the single advanced panel.
const mobileBtn=new N('button'),leagueAside=new N('aside'),leagueBtn=new N('league'),controls=new N('controls');
Object.assign(ctx,{sbMobileToolsButton:mobileBtn,sbControlPanel:controls,sbGamesMore:advanced,sbMobileLeagueMedia:{matches:true},sbMobileLeagueAside:leagueAside,sbMobileLeagueButton:leagueBtn});
vm.runInContext(games.slice(games.indexOf('function sbMobileSetToolsOpen('),games.indexOf('function sbPlaceMatchdayTools(')),ctx);
ctx.sbMobileSetToolsOpen(true);assert(!advanced.hidden);assert.equal(mobileBtn.getAttribute('aria-expanded'),'true');
ctx.sbMobileSetLeagueOpen(true);assert(advanced.hidden);assert.equal(leagueBtn.getAttribute('aria-expanded'),'true');assert.equal(mobileBtn.getAttribute('aria-expanded'),'false');
// No empty favorites panel unless requested explicitly; populated panels stay.
const p={open:false,hidden:false,dataset:{favoritesSignature:'[]'},querySelector:()=>({})};
const fctx={favorites:[],location:{hash:''},document:{},JSON};vm.createContext(fctx);
const favoriteSrc=app.slice(app.indexOf('function paintFavoritePanel('),app.indexOf('function refreshFavorites('));
vm.runInContext(favoriteSrc,fctx);fctx.paintFavoritePanel(p);assert(p.hidden);
fctx.location.hash='#favoritos';fctx.paintFavoritePanel(p);assert(!p.hidden);fctx.location.hash='';p.open=true;fctx.paintFavoritePanel(p);assert(!p.hidden);
console.log('PASS simplified Jogos: all primary and extended controls retained, one advanced disclosure, native mobile league toggle, no duplicate empty favorites; existing game actions preserved.');
