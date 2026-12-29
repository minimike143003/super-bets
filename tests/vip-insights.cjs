const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(require('node:path').join(__dirname,'..',f),'utf8');
const html=read('index.html'),runtime=read('pwa/home-runtime-v10.js'),insights=read('pwa/vip-insights-v1.js'),notifications=read('pwa/notifications-v1.js');
assert.match(runtime,/window\.SBVipInsights\?\.reset\(\)/);
assert.match(runtime,/window\.SBVipInsights\?\.update\(rows,sbVipDayDate\)/);
assert.match(runtime,/!b\.analysesOnly\|\|sbVipHasAnalysis\(p\)/);
assert.match(runtime,/analysesOnly:false/);
assert.match(runtime,/dailyRows\.filter\(sbVipHasAnalysis\)\.length/);
assert.match(notifications,/activeFilter==='vip'&&isVipNotice\(n\)/);
assert.match(notifications,/if\(vipPrefs\)vipPrefs\.hidden=activeFilter!=='vip'\|\|!account\.user/);
assert.match(notifications,/\(!isVipNotice\(row\)\|\|settings\.vip\)/);
assert.doesNotMatch(insights,/fetch\(|localStorage|vipDb|innerHTML|style\.display/);
function node(){return {textContent:'',children:[],dataset:{},attrs:{},style:{},handlers:{},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,v){this.handlers[k]=v},replaceChildren(...args){this.children=args},append(...args){this.children.push(...args)}}}
const ids={};for(const id of ['sbVipWeeklyReport','sbVipWeekRange','sbVipWeekDays','sbVipWeekTotal','sbVipWeekWon','sbVipWeekLost','sbVipWeekPending','sbVipWeekRate','sbVipAlertsLink','sbVipGate']){assert.equal(html.split('id="'+id+'"').length,2);ids[id]=node();}
const current=node(),previous=node();current.dataset.vipReportPeriod='current';previous.dataset.vipReportPeriod='previous';
ids.sbVipWeeklyReport.querySelectorAll=()=>[current,previous];let opened=0;
const context={document:{getElementById:id=>ids[id],createElement:()=>node()},window:{SBNotifications:{openVip(){opened++}}},Intl,Date};
vm.runInNewContext(insights,context);
const api=context.window.SBVipInsights,text=id=>ids['sbVipWeek'+id].textContent;
const rows=[
 {created_at:'2026-03-29T23:15:00Z',status:'WON'}, // Monday 00:15 Lisbon, DST
 {created_at:'2026-03-30T12:00:00Z',status:'LOST'},
 {created_at:'2026-03-31T12:00:00Z',status:'PENDING'},
 {created_at:'2026-03-29T21:59:00Z',status:'WON'}, // previous week Sunday
 {created_at:'2026-03-23T12:00:00Z',status:'LOST'},
 {created_at:'2026-03-24T12:00:00Z',status:'WON'},
 {created_at:'2026-03-22T12:00:00Z',status:'WON'}, // outside both weeks
 {created_at:'2026-04-04T12:00:00Z',status:'WON'}, // future
 {created_at:'invalid',status:'WON'}
];
api.update(rows,'2026-03-31');
assert.deepEqual(['Total','Won','Lost','Pending','Rate'].map(text),['3','1','1','1','50%']);
assert.equal(ids.sbVipWeekDays.children.length,7);
assert.equal(ids.sbVipWeekDays.children[0].children[0].textContent,'2');
assert.equal(ids.sbVipWeekDays.children[2].children[0].textContent,'—','future days excluded');
previous.handlers.click();assert.deepEqual(['Total','Won','Lost','Pending','Rate'].map(text),['3','2','1','0','67%']);
assert.equal(previous.attrs['aria-pressed'],'true');
api.update([],'2026-12-29');assert.equal(text('Total'),'0');assert.equal(text('Rate'),'—');
current.handlers.click();assert.equal(text('Total'),'0');assert.equal(text('Rate'),'—');
api.update([{created_at:'2026-12-28T10:00:00Z',status:'WON'},{created_at:'2027-01-01T10:00:00Z',status:'PENDING'}],'2027-01-01');
assert.equal(text('Total'),'2');assert.equal(text('Rate'),'100%');
api.reset();assert.equal(text('Total'),'—');assert.equal(ids.sbVipWeekDays.children.length,0);assert.equal(current.attrs['aria-pressed'],'true');
ids.sbVipGate.dataset.access='guest';ids.sbVipAlertsLink.handlers.click();assert.equal(opened,0);
ids.sbVipGate.dataset.access='approved';ids.sbVipAlertsLink.handlers.click();assert.equal(opened,1);
const vipClassifier=notifications.match(/function isVipNotice\(n\)\{[^}]+\}/)[0];
const isVip=vm.runInNewContext('('+vipClassifier+')');
assert(isVip({category:'account',kind:'VIP_APPROVED'}));assert(isVip({category:'account',kind:'NEW_PREDICTION',predictionId:1}));assert(!isVip({category:'account',kind:'FREE_PUBLISHED',predictionId:1}));assert(!isVip({category:'account',kind:'NEW_FREE_PREDICTION',predictionId:1}));assert(!isVip({category:'account',kind:'FREE_PREDICTION_RESULT',predictionId:1}));assert(!isVip({category:'game',kind:'VIP',predictionId:2}));assert(!isVip({category:'account',kind:'WELCOME'}));
console.log('PASS VIP insights: Lisbon calendar weeks and DST/year rollover, publication date grouping, real totals and empty states, reset on revoke, member-only alert shortcut, VIP-only account classification.');
