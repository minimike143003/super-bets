const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('pwa/install-v5.js','utf8');
const start=source.indexOf(' const calendarKey='),end=source.indexOf(" window.addEventListener('beforeinstallprompt'",start);
assert(start>0&&end>start);
const origin='https://sb.test',storage=new Map(),events={};let now=Date.parse('2027-01-02T12:00:00Z'),app=true;
class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
const ctx={URL,Date:Clock,Intl,Set,location:new URL('/jogos',origin),window:{addEventListener:(k,fn)=>events[k]=fn},standalone:()=>app,mount(){},sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}};
vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
const api=ctx.window.SBInstall,move=path=>ctx.location=new URL(path,origin),save=path=>{move(path);events.pagehide();move('/#news');},key='sb_app_calendar_return_v1';
const selection='/jogos?sport=basketball&status=upcoming&date=2027-01-03';
save(selection);assert.equal(api.calendarHref(),selection);
for(const invalid of ['/jogos?access_token=secret','/jogos?match=abc','/jogos?date=2027-02-31','/jogos?date=2027-04-01','/jogos?sport=football&sport=basketball','/jogos#favoritos','/jogos?status=unknown','/profile?date=2027-01-02']){
 save(invalid);assert.equal(api.calendarHref(),selection,'deep link cannot overwrite calendar: '+invalid);
}
move(selection);assert.equal(api.calendarHref(),'/jogos','current games tab preserves the active calendar');
move('/');assert.equal(api.calendarHref(),selection);
now+=2*60*60*1000;assert.equal(api.calendarHref(),'/jogos');assert(!storage.has(key));
now=Date.parse('2027-01-02T23:55:00Z');save(selection);now+=600000;assert.equal(api.calendarHref(),'/jogos','Lisbon day rollover clears selection');
now=Date.parse('2027-01-02T12:00:00Z');save(selection);save('/jogos');assert.equal(api.calendarHref(),'/jogos');
app=false;save(selection);assert.equal(api.calendarHref(),'/jogos');assert(!storage.has(key),'normal web does not store app selection');
app=true;storage.set(key,JSON.stringify({day:'2027-01-02',path:'https://outside.test/jogos?sport=football',at:now}));assert.equal(api.calendarHref(),'/jogos');
storage.set(key,JSON.stringify({day:'2027-01-02',path:selection,at:now+1000}));assert.equal(api.calendarHref(),'/jogos');
// Exercise the real dock click handler. Re-selecting Jogos in the app
// scrolls to the top without reloading/resetting the selected date or filter.
let scrolled=0,prevented=0,openDetail=false;
ctx.window.scrollTo=()=>{scrolled++;};
ctx.document={addEventListener:(k,fn)=>events[k]=fn,querySelector:()=>openDetail?{}:null};
ctx.setTimeout=()=>1;ctx.clearTimeout=()=>{};
const clickStart=source.indexOf(' let pendingLink='),clickEnd=source.indexOf(' const setup=',clickStart);
vm.runInContext(source.slice(clickStart,clickEnd),ctx);
const tap=()=>events.click({button:0,target:{closest:()=>({href:origin+'/jogos',setAttribute(){},removeAttribute(){}})},preventDefault(){prevented++;}});
move(selection);tap();assert.equal(scrolled,1);assert.equal(prevented,1);
openDetail=true;tap();assert.equal(prevented,1);openDetail=false;
app=false;tap();assert.equal(prevented,1,'desktop or mobile browser keeps normal navigation');
app=true;move('/jogos?match=abc');tap();assert.equal(prevented,1,'explicit detail route may navigate back to normal games');
// The actual dock updater reads the return link, including on pageshow.
const appSrc=fs.readFileSync('pwa/app-v7.js','utf8'),dockStart=appSrc.indexOf('function paintDock()'),dockEnd=appSrc.indexOf('function toast(',dockStart);
const attrs=new Map([['href','/jogos']]),node={dataset:{appTab:'games'},getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};
ctx.currentTab=()=>ctx.location.pathname==='/jogos'?'games':'news';ctx.el=()=>({querySelectorAll:()=>[node]});
vm.runInContext(appSrc.slice(dockStart,dockEnd),ctx);
save(selection);ctx.paintDock();assert.equal(attrs.get('href'),selection);assert(!attrs.has('aria-current'));
move(selection);ctx.paintDock();assert.equal(attrs.get('href'),'/jogos');assert.equal(attrs.get('aria-current'),'page');
console.log('PASS app navigation: return to public calendar within same app session, preserve explicit deep links, expiry/day rollover, no browser or account data');
