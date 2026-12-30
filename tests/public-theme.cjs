/* Isolated theme tests: no network or data writes. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('pwa/theme-ivory-v1.js','utf8');
const {parseColor,createMapper,variableKind,valid,read,KEY}=require('../pwa/theme-ivory-v1.js');
assert.deepEqual(parseColor('#f0a8'),[255,0,170,136/255]);assert.deepEqual(parseColor('rgb(64 58 52 / 50%)'),[64,58,52,.5]);assert.deepEqual(parseColor('hsl(0 100% 50%)'),[255,0,0,1]);assert.equal(parseColor('transparent'),null);
const m=createMapper(),v=(p,s,c={})=>m.value(p,s,c);
assert.match(v('background','#070510'),/canvas-1000,#070510/);assert.match(v('background','#1c142a'),/paper-1000/);
assert.match(v('color','#faf7ff'),/ink-1000,#faf7ff/);assert.match(v('color','#bba4d3'),/muted-1000/);
assert.match(v('background','linear-gradient(145deg,#21162f,#17101f 65%)'),/linear-gradient\(145deg,var\(.+65%\)/);
assert.equal(v('background','url("/pwa/ab#abcd.png")'), 'url("/pwa/ab#abcd.png")');
assert.equal(v('background-image','url("data:image/svg+xml,%23abcdef")'),'url("data:image/svg+xml,%23abcdef")');
assert.equal(v('background','transparent'),'transparent');assert.equal(v('color','currentColor'),'currentColor');assert.equal(v('fill','none'),'none');
assert.equal(v('width','18px'),'18px');assert.equal(v('transform','translateX(10px)'),'translateX(10px)');assert.equal(v('filter','brightness(1.1)'),'brightness(1.1)');
assert.match(v('color','var(--muted)'),/muted-1000,var\(--muted\)/);assert.match(v('background','var(--purple)'),/selected-1000,var\(--purple\)/);
assert.match(v('border','1px solid #6f4a8f'),/1px solid var\(/);
assert.match(v('background','#0009',{backdrop:true}),/overlay-600/);
assert.match(v('color','#22c55e',{semantic:true}),/green-1000/);assert.match(v('background','#ef4444',{semantic:true}),/redbg-1000/);
assert.match(v('background','linear-gradient(90deg, #f8f0ff,#a855f7)',{clipText:true}),/ink-1000/);
assert.match(v('background-color','#d8b4fe',{mask:true}),/ink-1000/);
assert.match(v('text-shadow','0 0 15px #a855f7'),/none-1000/);
assert.match(m.css(),/^html\[data-sb-theme="ivory"\]/);assert(!m.css().includes('data-sb-theme="purple"'));
assert.equal(read({getItem:()=>null}),'ivory');assert.equal(read({getItem:()=> 'purple'}),'purple');assert.equal(read({getItem:()=> 'invalid'}),'ivory');assert.equal(read({getItem(){throw Error('private browsing')}}),'ivory');assert(valid('ivory'));assert(!valid('other'));
class Style{
 constructor(props){this.val={...props};this.prio={color:'important'};this.writes=[];}
 get length(){return Object.keys(this.val).length;}
 [Symbol.iterator](){return Object.keys(this.val)[Symbol.iterator]();}
 getPropertyValue(n){return this.val[n]||'';}
 getPropertyPriority(n){return this.prio[n]||'';}
 setProperty(n,v,priority){this.val[n]=v;this.prio[n]=priority;this.writes.push(n);}
 removeProperty(n){delete this.val[n];}
}
class Elem{
 constructor(tag){this.tagName=tag;this.dataset={};this.style=new Style({});this.attrs={};this.children=[];this.textContent='';}
 append(...c){this.children.push(...c);}
 setAttribute(n,v){this.attrs[n]=v;}
 getAttribute(n){return this.attrs[n]??null;}
 hasAttribute(n){return n in this.attrs;}
 querySelectorAll(){return [];}
}
function app(stored){
 let memory=stored;
 const root=new Elem('html'),head=new Elem('head'),body=new Elem('body'),meta={content:'#070510'},slot=new Elem('div'),events={},globalEvents={};
 const primary=new Style({color:'#faf7ff',background:'#171025',width:'100%'});
 const crest=new Style({'background-image':'url("/logo.png")',width:'36px'});
 const ui=new Style({color:'#cdbca6'});
 const inline=new Elem('div');inline.attrs.style='color:#fff';inline.style=new Style({color:'#fff',display:'none'});
 const sheet={ownerNode:new Elem('link'),href:'https://test.invalid/pwa/app-v6.css',cssRules:[{style:primary,selectorText:'.card'},{cssRules:[{style:crest,selectorText:'.crest'}]}]};
 const controlSheet={ownerNode:new Elem('link'),href:'https://test.invalid/pwa/theme-ivory-v1.css',cssRules:[{style:ui,selectorText:'[data-sb-theme]'}]};controlSheet.ownerNode.id='sbThemeControls';
 const d={documentElement:root,head,body,styleSheets:[sheet,controlSheet],readyState:'loading',createElement:t=>new Elem(t),createTextNode:t=>t,querySelector:s=>s.includes('theme-color')?meta:null,querySelectorAll:s=>s==='[data-sb-theme-slot]'?[slot]:s==='[style]'?[inline]:s==='[data-sb-theme-choice]'?slot.children[1]?.children||[]:[],addEventListener:(e,fn)=>events[e]=fn};
 const global={document:d,localStorage:{getItem:()=>memory,setItem:(k,v)=>{assert.equal(k,KEY);memory=v;}},addEventListener:(e,f)=>globalEvents[e]=f};global.window=global;vm.runInNewContext(source,{window:global,URL,location:{href:'https://test.invalid/',origin:'https://test.invalid'},console});return{global,root,primary,crest,ui,inline,slot,meta,head,events,globalEvents,read:()=>memory};
}
const a=app(null);assert.equal(a.root.dataset.sbTheme,'ivory');assert.equal(a.meta.content,'#FCFBF8');assert.match(a.primary.val.color,/var\(/);assert.equal(a.primary.prio.color,'important');assert.equal(a.primary.val.width,'100%');assert.equal(a.crest.val['background-image'],'url("/logo.png")');assert.equal(a.ui.val.color,'#cdbca6');a.events.DOMContentLoaded();assert.equal(a.inline.style.val.display,'none');assert.equal(a.slot.children.length,2);
const b=a.slot.children[1].children;assert.equal(b[0].attrs['aria-pressed'],'true');assert.equal(b[1].attrs['aria-pressed'],'false');const writes=a.primary.writes.length;b[1].onclick();assert.equal(a.root.dataset.sbTheme,'purple');assert.equal(a.meta.content,'#070510');assert.equal(a.read(),'purple');assert.equal(a.primary.writes.length,writes,'changing theme does not rewrite rules or reload');assert.equal(b[1].attrs['aria-pressed'],'true');b[0].onclick();assert.equal(a.root.dataset.sbTheme,'ivory');assert.equal(a.primary.writes.length,writes);
const p=app('purple');assert.equal(p.primary.val.color,'#faf7ff','purple starts with original literal rules');p.events.DOMContentLoaded();p.global.SBTheme.set('ivory');assert.match(p.primary.val.color,/var\(/);assert.equal(p.read(),'ivory');
for(const f of ['index.html','jogos.html','profile.html']){const html=fs.readFileSync(f,'utf8');assert(html.includes('sb-theme-bootstrap'));assert(html.includes('theme-ivory-v1.css?v='));assert(html.includes('theme-ivory-v1.js?v='));assert(html.indexOf('theme-ivory-v1.js?v=')<html.indexOf('</head>'));assert(html.includes('data-sb-theme-slot'));assert(html.includes('data-sb-no-recolor'));}
const mobile=fs.readFileSync('pwa/app-v7.js','utf8');assert.match(mobile,/data-sb-theme-slot/);assert.match(mobile,/SBTheme\?\.mount\(more\)/);
const sw=fs.readFileSync('sb-sw.js','utf8');assert(sw.includes('"/pwa/theme-ivory-v1.css"'));assert(sw.includes('"/pwa/theme-ivory-v1.js"'));
console.log('PASS Ivory & Sand: default light palette, original purple fallback, persistent live switch, contrast roles, semantic status colors, unmodified layout and images, public shell and offline asset fingerprints.');
