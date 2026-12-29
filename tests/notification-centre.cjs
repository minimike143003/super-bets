const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('pwa/notifications-v1.js','utf8'),css=fs.readFileSync('pwa/notifications-v1.css','utf8');
const code=source.replace(/\}\)\(\);\s*$/,"window.ncTest={init,seed:(rows,publicRows,user,db)=>{account={db,user,rows:accountRows(rows),channel:null,revision:0,loaded:Date.now(),loading:false,error:false};history=cleanLocal(publicRows);write(KEY,history);paint.signature='';paint();},noticeCategory,noticeDayLabel,accountURL,rowIcon,markAll,paint,showSettings,open,openVip,close};})();");
assert.notEqual(code,source);
let doc;
class Element{
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attributes={};this.events={};this.hidden=false;this.open=false;this._text='';this.className='';this.id='';this.classList={add(){},remove(){}};}
 set textContent(s){this._text=String(s);this.children=[];}get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}
 set innerHTML(html){this.children=[];this._text='';let stack=[this];for(const match of html.matchAll(/<\/(\w+)>|<(\w+)([^>]*)>|([^<]+)/g)){if(match[1]){stack.pop();continue;}if(match[2]){const e=new Element(match[2]);for(const a of match[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g))e.setAttribute(a[1],a[2]??'');stack.at(-1).append(e);if(!['input','img','br'].includes(match[2]))stack.push(e);}else stack.at(-1)._text+=match[4];}}
 setAttribute(k,v){this.attributes[k]=String(v);if(k==='id')this.id=v;if(k==='class')this.className=v;if(k==='hidden')this.hidden=true;if(k.startsWith('data-'))this.dataset[k.slice(5)]=v;}
 getAttribute(k){if(k.startsWith('data-')&&Object.hasOwn(this.dataset,k.slice(5)))return this.dataset[k.slice(5)];return this.attributes[k]??null;}
 removeAttribute(k){delete this.attributes[k];}
 append(...nodes){this.children.push(...nodes);}prepend(...nodes){this.children.unshift(...nodes);}replaceChildren(...nodes){this._text='';this.children=nodes;}
 get lastElementChild(){return this.children.at(-1);}
 addEventListener(name,fn){this.events[name]=fn;}
 focus(){doc.activeElement=this;}
 scrollIntoView(){}
 showModal(){this.open=true;}close(){this.open=false;this.events.close?.();}
 contains(e){return this===e||this.children.some(c=>c.contains(e));}
 matches(sel){
  if(sel[0]==='#')return this.id===sel.slice(1);
  if(sel[0]==='.')return this.className.split(/\s+/).includes(sel.slice(1));
  const attr=sel.match(/^(\w*)\[([\w-]+)(?:=(?:"([^"]+)"|([^\]]+)))?\]$/);
  if(attr){if(attr[1]&&this.tagName!==attr[1].toUpperCase())return false;const v=this.getAttribute(attr[2]);return v!==null&&(attr[3]===undefined&&attr[4]===undefined||v===(attr[3]??attr[4]));}
  return this.tagName===sel.toUpperCase();
 }
 querySelectorAll(sel){const parts=sel.split(' ');if(parts.length>1){return this.querySelectorAll(parts[0]).flatMap(e=>e.querySelectorAll(parts.slice(1).join(' ')));}return this.children.flatMap(e=>[...(e.matches(sel)?[e]:[]),...e.querySelectorAll(sel)]);}
 querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
 async click(){return this.events.click?.({button:0,target:this,preventDefault(){}});}
}
const root=new Element('html'),body=new Element('body');root.append(body);
const trigger=new Element('button');trigger.id='notificationTrigger';body.append(trigger);
doc={body,documentElement:root,activeElement:trigger,readyState:'loading',hidden:true,createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),getElementById:id=>root.querySelector('#'+id),querySelectorAll:sel=>root.querySelectorAll(sel),addEventListener(){}};
const storage=new Map(),fixed=Date.parse('2026-03-30T00:30:00Z');
class Clock extends Date{constructor(...a){super(...(a.length?a:[fixed]));}static now(){return fixed;}}
const context={document:doc,window:{addEventListener(){}},navigator:{},location:{origin:'https://test.example'},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},Date:Clock,Intl,URL,URLSearchParams,setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){}};
vm.runInNewContext(code,context);
const api=context.window.ncTest,$=id=>doc.getElementById(id);
api.init();api.open(trigger);assert.equal(doc.activeElement.id,'sbNcTitle');assert.equal($('sbNotificationCentre').open,true);
const filters=$('sbNcFilters'),filter=k=>filters.querySelector('[data-filter='+k+']'),list=$('sbNcList'),cards=()=>list.querySelectorAll('.sb-nc-row');
assert.equal(filters.querySelectorAll('[data-filter]').length,7);
for(const key of ['game','news','prediction','vip','account'])assert.equal(filter(key).querySelector('svg').getAttribute('data-nc-icon'),key);
assert.equal(filter('vip').hidden,true);
assert.equal($('sbNcMarkAll').disabled,true);
assert.equal($('sbNcUnreadCount').hidden,true);
const accountRows=[
 {id:'f',type:'NEW_FREE_PREDICTION',title:'Novo prognóstico gratuito',message:'Exemplo',created_at:'2026-03-29T23:15:00Z',prediction_id:null},
 {id:'v',type:'VIP_APPROVED',title:'Acesso VIP aprovado',message:'Exemplo',created_at:'2026-03-29T22:30:00Z'},
 {id:'a',type:'WELCOME',title:'Bem-vindo',message:'Exemplo',created_at:'2026-03-27T12:00:00Z',read_at:'2026-03-28T10:00:00Z'},
 {id:'p',type:'NEW_PREDICTION',title:'Nova previsão VIP',message:'Exemplo',created_at:'2026-03-27T11:00:00Z',prediction_id:'vip-1',read_at:'2026-03-28T10:00:00Z'}
];
const local=[{id:'m:1',category:'game',kind:'start',title:'Início do jogo',message:'Exemplo',at:fixed-60000,read:false,url:'/jogos?match=m1&matchId=m1&sport=football'},{id:'n:1',category:'news',kind:'news',title:'Notícia',message:'Exemplo',at:fixed-18000000,read:true,url:'https://example.test/news'}];
const operations=[];const db={from(table){assert.equal(table,'notifications');const q={update(data){operations.push(['update',data]);return q;},eq(col,val){operations.push(['eq',col,val]);return q;},is(col,val){operations.push(['is',col,val]);return q;},then(resolve){return Promise.resolve({error:null}).then(resolve);}};return q;}};
(async()=>{
 api.seed(accountRows,local,'member-a',db);
 assert.equal(cards().length,6);
 assert.deepEqual(cards().map(x=>x.dataset.category),['game','prediction','vip','news','account','vip']);
 assert.deepEqual(list.querySelectorAll('.sb-nc-day').map(x=>x.textContent),['Hoje','Ontem','27 de março de 2026']);
 assert.equal($('sbNcSummary').textContent,'3 notificações por ler');
 assert.equal($('sbNcUnreadCount').textContent,'3');assert.equal(filter('vip').hidden,false);
 assert.equal(api.noticeDayLabel(Date.parse('2026-03-29T23:15:00Z')),'Hoje');
 for(const [type,category,glyph] of [
  ['NEW_FREE_PREDICTION','prediction','prediction'],['FREE_PREDICTION_RESULT','prediction','predictionResult'],
  ['VIP_APPROVED','vip','vip'],['VIP_REJECTED','vip','vipDenied'],['NEW_PREDICTION','vip','vipPrediction'],
  ['VIP_PREDICTION_RESULT','vip','vipResult'],['WELCOME','account','account']
 ]){const n={category:'account',kind:type,predictionId:type==='NEW_PREDICTION'?'vip-1':null};assert.equal(api.noticeCategory(n),category);assert.equal(api.rowIcon(n),glyph);}
 assert.equal(api.accountURL({category:'account',kind:'NEW_FREE_PREDICTION',predictionId:123}),'/?prediction=123#predictions');
 assert.equal(api.accountURL({category:'account',kind:'FREE_PREDICTION_RESULT',predictionId:null}),'/'+'#predictions');
 for(const key of ['start','goal','final','red','penalty','chance','correction'])assert.equal(api.rowIcon({category:'game',kind:key}),key);
 assert.equal(api.rowIcon({category:'news',kind:'news'}),'news');
 assert.equal(api.noticeDayLabel(Date.parse('2026-12-31T23:00:00Z'),Date.parse('2027-01-01T10:00:00Z')),'Ontem');
 await filter('prediction').click();assert.equal(cards().length,1);assert.equal(cards()[0].dataset.category,'prediction');assert.equal(cards()[0].querySelector('.sb-nc-row-link').href,'/#predictions');assert.equal(cards()[0].querySelector('.sb-nc-row-icon').className,'sb-nc-row-icon');assert.equal(cards()[0].querySelector('svg').getAttribute('data-nc-icon'),'prediction');assert.equal(filter('prediction').getAttribute('aria-pressed'),'true');
 await filter('vip').click();assert.equal(cards().length,2);assert.equal($('sbNcVipPrefs').hidden,false);
 await filter('account').click();assert.equal(cards().length,1);assert.equal(cards()[0].dataset.category,'account');
 await filter('unread').click();assert.equal(cards().length,3);assert.equal($('sbNcVipPrefs').hidden,true);
 await cards()[0].querySelector('.sb-nc-read').click();assert.equal(cards().length,2);assert.equal($('sbNcUnreadCount').textContent,'2');
 await cards()[0].querySelector('.sb-nc-read').click();assert.equal(cards().length,1);assert.deepEqual(operations.filter(o=>o[0]==='eq'),[['eq','id','f'],['eq','user_id','member-a']]);
 await api.markAll();assert.equal(cards().length,0);assert.equal($('sbNcMarkAll').disabled,true);assert.equal($('sbNcUnreadCount').hidden,true);assert.equal($('sbNcSummary').textContent,'Estás a par das novidades');
 api.showSettings(true);assert.equal($('sbNcInbox').hidden,true);assert.equal($('sbNcSummary').textContent,'Escolhe os alertas que queres receber.');
 api.showSettings(false);assert.equal($('sbNcInbox').hidden,false);assert.equal($('sbNcTitle').textContent,'Notificações');
 api.close();assert.equal(doc.activeElement,trigger);
 api.seed([],[],'',null);api.open(trigger);await filter('vip').click();assert.equal(cards().length,0);assert.equal($('sbNcVipPrefs').hidden,true);
 for(const shell of ['index.html','jogos.html','profile.html']){const html=fs.readFileSync(shell,'utf8');assert.match(html,/\/pwa\/notifications-v1\.css\?v=[a-f0-9]+/);assert.match(html,/\/pwa\/notifications-v1\.js\?v=[a-f0-9]+/);}
 assert.doesNotMatch(source,/<(?:header|footer) class="sb-nc-/);assert.match(css,/#sbNotificationCentre button\{[\s\S]*?background:none!important;color:var\(--nc-text\)!important;border:0!important/);assert.match(css,/\.sb-nc-categories\{display:flex;flex-wrap:wrap/);assert.match(css,/#sbNotificationCentre#sbNotificationCentre \[hidden\]\{display:none!important\}/);assert.match(css,/#sbNotificationCentre svg path,#sbNcToast svg path\{stroke:currentColor!important;fill:none!important\}/);assert.doesNotMatch(source,/sb-nc-row-icon '\+category/);
 console.log('PASS notification centre: shared shell assets, account type labels, day groups (Lisbon/DST), filters, unread count, local/account marking, mark all, settings, focus, isolated global styles.');
})().catch(err=>{console.error(err);process.exitCode=1;});
