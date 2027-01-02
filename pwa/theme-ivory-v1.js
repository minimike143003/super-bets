/* SUPER BETS — six optional light palettes and the original purple.
 * Original stylesheets are unmodified on disk. Paint declarations receive
 * scoped CSS custom-property fallbacks; changing theme never reloads a view,
 * modifies a stored account, or rewrites component layout, images or data.
 */
(function(global){
'use strict';
const KEY='sb_public_theme_v2', DEFAULT='champagne';
const THEMES=Object.freeze({
 champagne:{label:'Pearl & Champagne',swatches:['#FAF8F3','#F1F2F4','#C4A574','#25282E'],muted:'#515761',accent:'#745421',focus:'#88662F'},
 ivory:{label:'Ivory & Sand',swatches:['#FCFBF8','#F0EBE3','#CDBCA6','#403A34']},
 graphite:{label:'Pearl & Graphite',swatches:['#F8F9FB','#E5E7EB','#9CA3AF','#252830'],muted:'#4B5360',accent:'#405067',focus:'#58677C'},
 sage:{label:'Cloud & Sage',swatches:['#F8FAF7','#E4EBE3','#94AC98','#34483D'],muted:'#405748',accent:'#375A42',focus:'#4D7658'},
 mocha:{label:'Vanilla & Mocha',swatches:['#FFF9EF','#F0E3D3','#B49B83','#614737'],muted:'#624C40',accent:'#684630',focus:'#8B5C40'},
 slate:{label:'Ice & Slate',swatches:['#F5F8FC','#E1E9F2','#8DA3BA','#293B50'],muted:'#43566D',accent:'#36516F',focus:'#4A6584'},
 purple:{label:'Roxo original',swatches:['#070510','#21142E','#A855F7','#F7ECFF']}
});
const PALETTES=Object.freeze(Object.fromEntries(Object.entries(THEMES).map(([id,t])=>[id,t.swatches[0]])));
const COLORS={canvas:[252,251,248],paper:[255,255,255],raised:[246,242,235],sand:[234,224,210],selected:[221,206,185],ink:[64,58,52],muted:[98,86,74],accent:[111,83,60],line:[229,222,211],edge:[183,163,140],focus:[123,96,73],shadow:[64,58,52],overlay:[64,58,52],green:[24,102,64],greenBg:[227,241,231],greenLine:[134,184,147],red:[157,47,51],redBg:[250,232,231],redLine:[221,160,158],amber:[119,79,20],amberBg:[249,238,216],amberLine:[214,184,133]};
// All light themes share semantic status colors and use the same paint roles.
// Accent text is intentionally darker than the swatch for legibility.
const fromHex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
function roleColors(id){
 if(id==='ivory')return COLORS;
 // Champagne is an accent, not the default surface. Semantic foregrounds
 // are darker than their decorative swatches to remain readable on white.
 if(id==='champagne')return {...COLORS,
  canvas:fromHex('#FAF8F3'),paper:fromHex('#FFFFFF'),raised:fromHex('#F1F2F4'),
  sand:fromHex('#F1EBDE'),selected:fromHex('#E8D8B9'),ink:fromHex('#25282E'),
  muted:fromHex('#515761'),accent:fromHex('#745421'),line:fromHex('#E1E2E4'),
  edge:fromHex('#A9A39A'),focus:fromHex('#88662F'),shadow:fromHex('#25282E'),overlay:fromHex('#25282E'),
  red:fromHex('#B13B45'),redBg:fromHex('#FCEEF0'),redLine:fromHex('#E4A5AB'),
  green:fromHex('#206D4B'),greenBg:fromHex('#E8F4ED'),greenLine:fromHex('#9BC7AC')
 };
 const t=THEMES[id], [canvas,raised,highlight,ink]=t.swatches.map(fromHex);
 return {...COLORS,canvas,paper:[255,255,255],raised,sand:mix(raised,highlight,.28),selected:mix(raised,highlight,.40),ink,
  muted:fromHex(t.muted),accent:fromHex(t.accent),focus:fromHex(t.focus),line:mix(canvas,highlight,.34),edge:mix(highlight,ink,.12),shadow:ink,overlay:ink};
}
const LIGHT_SELECTOR='html[data-sb-theme]:not([data-sb-theme="purple"])';
const themeRoleCSS=()=>Object.keys(THEMES).filter(id=>id!=='purple').map(id=>'html[data-sb-theme="'+id+'"]{'+Object.entries(roleColors(id)).map(([role,c])=>'--sb-theme-rgb-'+role+':'+c.join(',')).join(';')+'}').join('\n');
const NAME_COLORS={white:[255,255,255],black:[0,0,0],red:[255,0,0],green:[0,128,0],lime:[0,255,0],orange:[255,165,0],gold:[255,215,0],purple:[128,0,128],gray:[128,128,128],grey:[128,128,128],whitesmoke:[245,245,245],ivory:[255,255,240]};
const tokenRe=/url\((?:[^()"']|"[^"]*"|'[^']*'|\([^)]*\))*\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[0-9a-f]{3,8}\b|rgba?\([^()]*\)|hsla?\([^()]*\)|\b(?:white|black|red|green|lime|orange|gold|purple|gray|grey|whitesmoke|ivory)\b/gi;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function parseColor(s){
 const t=s.toLowerCase();if(NAME_COLORS[t])return [...NAME_COLORS[t],1];
 if(t[0]==='#'){let h=t.slice(1);if(h.length===3||h.length===4)h=[...h].map(c=>c+c).join('');if(h.length!==6&&h.length!==8)return null;return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length===8?parseInt(h.slice(6),16)/255:1];}
 if(/^rgba?\(/.test(t)){
  const a=t.slice(t.indexOf('(')+1,-1).trim().split(/[,\s/]+/).filter(Boolean);if(a.length<3||a.length>4)return null;
  const n=a.slice(0,3).map(v=>v.endsWith('%')?Number(v.slice(0,-1))*2.55:Number(v));const alpha=a[3]==null?1:a[3].endsWith('%')?Number(a[3].slice(0,-1))/100:Number(a[3]);if(![...n,alpha].every(Number.isFinite))return null;return [...n.map(v=>clamp(v,0,255)),clamp(alpha,0,1)];
 }
 if(/^hsla?\(/.test(t)){
  const a=t.slice(t.indexOf('(')+1,-1).trim().split(/[,\s/]+/).filter(Boolean);
  if(a.length<3||a.length>4||!a[1].endsWith('%')||!a[2].endsWith('%'))return null;
  const h=((Number(a[0].replace('deg',''))%360)+360)%360/60,sat=Number(a[1].slice(0,-1))/100,l=Number(a[2].slice(0,-1))/100,alpha=a[3]==null?1:a[3].endsWith('%')?Number(a[3].slice(0,-1))/100:Number(a[3]);if(![h,sat,l,alpha].every(Number.isFinite))return null;
  const c=(1-Math.abs(2*l-1))*sat,x=c*(1-Math.abs(h%2-1)),m=l-c/2,arr=h<1?[c,x,0]:h<2?[x,c,0]:h<3?[0,c,x]:h<4?[0,x,c]:h<5?[x,0,c]:[c,0,x];
  return [...arr.map(v=>clamp((v+m)*255,0,255)),clamp(alpha,0,1)];
 }
 return null;
}
function variableKind(n){
 const k=n.toLowerCase();
 if(/(?:^|-)green$/.test(k))return 'green';
 if(/(?:^|-)red$/.test(k))return 'red';
 if(/(?:^|-)amber$/.test(k))return 'amber';
 if(/shadow|glow/.test(k))return 'shadow';
 if(/(?:^|-)bg$|background/.test(k))return 'canvas';
 if(/panel2|surface-2|raised|hover|panel-deep/.test(k))return 'raised';
 if(/(?:^|-)(?:panel|surface|card)$/.test(k))return 'paper';
 if(/line-hi|line2|edge/.test(k))return 'edge';
 if(/line|border|rule/.test(k))return 'line';
 if(/muted|soft-text/.test(k))return 'muted';
 if(/(?:^|-)(?:ink|text|white)$/.test(k))return 'ink';
 if(/purple|lilac|lime|acid|lav|blue|cyan|gold|accent|ice|active/.test(k))return 'accent';
 return '';
}
function propertyRole(prop,context={}){
 if(prop.startsWith('--'))return variableKind(prop);
 if(prop==='text-shadow')return 'noShadow';
 if(prop==='box-shadow'||prop==='filter')return 'shadow';
 if(prop==='outline'||prop==='outline-color'||prop==='accent-color')return 'focus';
 if(prop.startsWith('border')&& !/width|radius|style|image/.test(prop))return 'border';
 if(prop==='color'||prop==='fill'||prop==='stroke'||prop==='caret-color'||prop==='text-decoration-color'||prop==='-webkit-text-fill-color'||prop==='stop-color')return 'text';
 if(prop==='background'||prop==='background-color'||prop==='background-image')return context.clipText||context.mask?'text':context.backdrop?'overlay':'surface';
 if(prop==='scrollbar-color')return 'border';
 return '';
}
function contextFor(selector,style){
 const sel=String(selector||'').toLowerCase();
 const target=sel.split(',').map(part=>part.trim().split(/\s+|[>+~]/).at(-1)).join(' ');
 return {
  semantic:/\b(won|lost|win|loss|lose|winning|losing|success|positive|negative|danger|error|fail(?:ed)?|green|red|amber|warning|victory|defeat|gol|goal|redcard|yellowcard|card-red|card-yellow|live-dot|live-badge|live-status|status-live|is-live|sb-nc-match-goal)\b/.test(sel),
  backdrop:/::backdrop|(?:^|[-_#.])(?:backdrop|scrim|overlay)(?:$|[-_ .:#\[>])|sbappmorebackdrop|sbncbackdrop/.test(target),
  clipText:style&&(/\btext\b/.test(style.getPropertyValue('background-clip')+' '+style.getPropertyValue('-webkit-background-clip'))||style.getPropertyValue('color').trim()==='transparent'&&/gradient\(/.test(style.getPropertyValue('background')+' '+style.getPropertyValue('background-image'))),
  mask:style&&/url\(|gradient\(/.test(style.getPropertyValue('mask')+' '+style.getPropertyValue('mask-image')+' '+style.getPropertyValue('-webkit-mask')+' '+style.getPropertyValue('-webkit-mask-image'))
 };
}
function semanticOf(r,g,b,context,role){
 const max=Math.max(r,g,b),min=Math.min(r,g,b);
 if(max-min<24)return '';
 if(r>g*1.28&&r>b*1.16&&max-min>42&&(context.semantic||g>=b*.65&&g<=b*1.8))return 'red';
 if(g>r*1.12&&g>b*1.10&&context.semantic)return 'green';
 if(r>=g&&g>b*1.35&&context.semantic)return 'amber';
 return '';
}
function paletteFor(c,role,context){
 const [r,g,b,a]=c, l=(Math.max(r,g,b)+Math.min(r,g,b))/510,spread=Math.max(r,g,b)-Math.min(r,g,b);
 if(role==='shadow')return ['shadow',Math.min(a*.22,.15)];
 if(role==='overlay')return ['overlay',Math.min(a,.68)];
 if(role==='noShadow')return ['none',1];
 let semantic=['green','red','amber'].includes(role)?role:semanticOf(r,g,b,context,role);
 if(semantic){const type=role==='surface'||['canvas','paper','raised'].includes(role)?'Bg':role==='border'||role==='focus'||role==='line'||role==='edge'?'Line':'';return [semantic+type,a];}
 if(role==='surface'){
  const dest=l<.085?'canvas':l<.18?'paper':l<.28?'raised':l<.50?'sand':l<.79?'selected':spread<20?'paper':'sand';
  return [dest,a];
 }
 if(role==='text')return [l>.85||l<.38||spread<24?'ink':l>.63?'muted':'accent',a];
 if(role==='border')return [l<.35?'line':'edge',a];
 if(role==='focus')return ['focus',a];
 if(role==='accent')return ['accent',a];
 return [COLORS[role]?role:'ink',a];
}
function variableFor(kind,role){
 if(!kind)return '';
 if(role==='surface'){if(['green','red','amber'].includes(kind))return kind+'Bg';if(['canvas','paper','raised'].includes(kind))return kind;if(kind==='shadow')return 'sand';return 'selected';}
 if(role==='text'){if(['green','red','amber','muted','accent'].includes(kind))return kind;return 'ink';}
 if(role==='border'){if(['green','red','amber'].includes(kind))return kind+'Line';return kind==='line'?'line':'edge';}
 if(role==='focus')return 'focus';
 if(role==='overlay')return 'overlay';
 if(role==='shadow')return 'shadow';
 return '';
}
function createMapper(){
 const definitions=new Map(),memo=new Map();
 function themed(original,palette,alpha=1){
  if(palette!=='none'&&!COLORS[palette])return original;if(alpha===0)return original;
  const pct=Math.round(alpha*1000),name='--sb-ivory-p-'+palette.toLowerCase()+'-'+pct;
  if(!definitions.has(name)){
   const rgb='var(--sb-theme-rgb-'+palette+')';definitions.set(name,palette==='none'?'none':pct===1000?'rgb('+rgb+')':'rgba('+rgb+','+(pct/1000)+')');
  }
  return 'var('+name+','+original+')';
 }
 function value(prop,raw,ctx={}){
  const role=propertyRole(prop,ctx);if(!role||!raw||raw.includes('--sb-ivory-p-'))return raw;
  if(role==='noShadow')return raw==='none'?raw:themed(raw,'none');
  const key=role+'|'+(ctx.semantic?'1':'0')+'|'+(prop.startsWith('--')?'v':'p')+'|'+raw;
  if(memo.has(key))return memo.get(key);
  // Replace only standalone color tokens, never strings, image URLs, gradient
  // geometry, selectors, layout values, or CSS custom-property identifiers.
  let out=raw.replace(tokenRe,(token,offset,str)=>{
   if(/^url\(|^["']/.test(token)||/^[\w-]/.test(str[offset-1]||'')||/^[\w-]/.test(str[offset+token.length]||''))return token;
   const c=parseColor(token);if(!c)return token;
   const [palette,a]=paletteFor(c,role,ctx);return themed(token,palette,a);
  });
  // Plain color-variable references may be used for different paint roles,
  // e.g. an accent as text or as a button background. Preserve that contrast.
  if(!prop.startsWith('--')&&['surface','text','border','focus','overlay','shadow'].includes(role)){
   out=out.replace(/var\((--[\w-]+)\)/g,(m,n)=>{
    if(n.startsWith('--sb-ivory-p-'))return m;const kind=variableKind(n),p=variableFor(kind,role);return p?themed(m,p,role==='shadow'?.10:role==='overlay'?.55:1):m;
   });
  }
  if(memo.size<12000)memo.set(key,out);return out;
 }
 return {value,definitions,css:()=> themeRoleCSS()+'\n'+LIGHT_SELECTOR+'{'+Array.from(definitions,([k,v])=>k+':'+v).join(';')+'}'};
}
const valid=v=>typeof v==='string'&&Object.prototype.hasOwnProperty.call(THEMES,v);
function read(storage){try{const v=storage.getItem(KEY);return valid(v)?v:DEFAULT;}catch{return DEFAULT;}}
if(typeof module!=='undefined'&&module.exports)module.exports={parseColor,propertyRole,contextFor,paletteFor,createMapper,variableKind,valid,read,KEY,PALETTES,THEMES,DEFAULT,roleColors};
if(!global.document)return;
const d=global.document,root=d.documentElement,mapper=createMapper(),processed=new WeakSet(),inlineDone=new WeakMap();let paletteNode,paletteSize=-1,prepared=false,observer;function storedTheme(){try{return read(global.localStorage);}catch{return DEFAULT;}}let theme=storedTheme();
function applyDeclaration(style,selector,inline=false){
 if(!style||(!inline&&processed.has(style)))return;if(!inline)processed.add(style);
 const ctx=contextFor(selector,style),props=Array.from(style);
 for(const prop of props){const raw=style.getPropertyValue(prop),mapped=mapper.value(prop,raw,ctx);if(mapped!==raw){try{style.setProperty(prop,mapped,style.getPropertyPriority(prop));}catch{}}}
}
function patchRules(rules,selector=''){
 for(const rule of Array.from(rules||[])){
  if(rule.style)applyDeclaration(rule.style,rule.selectorText||selector);
  if(rule.cssRules)patchRules(rule.cssRules,rule.selectorText||selector);
 }
}
function patchSheet(sheet){
 const owner=sheet.ownerNode;
 if(owner?.id==='sbIvoryPalette'||owner?.id==='sbThemeControls'||owner?.getAttribute?.('data-sb-no-recolor')!=null)return;
 try{if(sheet.href&&new URL(sheet.href,location.href).origin!==location.origin)return;patchRules(sheet.cssRules);}catch{}
}
function ensurePalette(){
 if(!paletteNode){paletteNode=d.createElement('style');paletteNode.id='sbIvoryPalette';paletteNode.setAttribute('data-sb-no-recolor','');d.head.append(paletteNode);}
 if(paletteSize===mapper.definitions.size)return;paletteSize=mapper.definitions.size;paletteNode.textContent=mapper.css();
}
function patchInline(node){
 if(!node||!node.style||!node.hasAttribute('style'))return;
 const before=node.style.cssText??node.getAttribute('style');
 if(inlineDone.get(node)===before)return;
 applyDeclaration(node.style,(node.id?'#'+node.id:'')+' '+(typeof node.className==='string'?node.className:''),true);
 inlineDone.set(node,node.style.cssText??node.getAttribute('style'));
}
function patchInlines(){
 d.querySelectorAll('[style]').forEach(patchInline);ensurePalette();
}
// Only explicitly marked first-party brand elements are recolored. Club and
// league emblems, avatars and third-party media are never inspected or changed.
const BRAND_NEW='/pwa/champagne-icon-192.png?v=sb4',BRAND_ORIGINAL='/pwa/icon-192.png?v=sb3';
function paintBrand(){
 for(const img of d.querySelectorAll('img[data-sb-brand-icon]')){
  const src=theme==='purple'?BRAND_ORIGINAL:BRAND_NEW;
  if(img.getAttribute('src')!==src)img.setAttribute('src',src);
 }
 for(const icon of d.querySelectorAll('link[data-sb-brand-original]')){
  const href=icon.getAttribute(theme==='purple'?'data-sb-brand-original':'data-sb-brand-champagne');
  if(href&&icon.getAttribute('href')!==href)icon.setAttribute('href',href);
 }
 const status=d.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
 if(status)status.content=theme==='purple'?'black':'default';
}
function observeDynamicPaint(){
 if(observer||!global.MutationObserver||!d.body)return;
 observer=new global.MutationObserver(records=>{
  if(theme==='purple')return;
  for(const record of records){
   if(record.type==='attributes'){patchInline(record.target);continue;}
   for(const node of record.addedNodes||[]){
    if(node.nodeType!==1)continue;
    patchInline(node);node.querySelectorAll?.('[style]').forEach(patchInline);
   }
  }
  ensurePalette();
 });
 observer.observe(d.body,{subtree:true,childList:true,attributes:true,attributeFilter:['style']});
}
function prepare(){
 if(prepared)return;prepared=true;
 for(const sheet of Array.from(d.styleSheets))patchSheet(sheet);
 if(d.body){patchInlines();observeDynamicPaint();}ensurePalette();
}
function paintControls(){
 for(const button of d.querySelectorAll('[data-sb-theme-choice]')){
  button.setAttribute('aria-pressed',String(button.dataset.sbThemeChoice===theme));
 }
}
function mount(host=d){
 for(const slot of host.querySelectorAll('[data-sb-theme-slot]')){
  if(slot.dataset.sbThemeMounted)continue;slot.dataset.sbThemeMounted='true';
  const heading=d.createElement('span');heading.className='sb-theme-label';heading.textContent='Aparência';
  const group=d.createElement('div');group.className='sb-theme-options';group.setAttribute('role','group');group.setAttribute('aria-label','Tema da SUPER BETS');
  for(const [name,option] of Object.entries(THEMES)){
   const b=d.createElement('button');b.type='button';b.dataset.sbThemeChoice=name;b.setAttribute('aria-pressed',String(theme===name));
   const dot=d.createElement('span');dot.className='sb-theme-swatch';dot.setAttribute('aria-hidden','true');
   dot.style.setProperty('--sb-swatch-base',option.swatches[0]);dot.style.setProperty('--sb-swatch-middle',option.swatches[1]);dot.style.setProperty('--sb-swatch-highlight',option.swatches[2]);dot.style.setProperty('--sb-swatch-darkest',option.swatches[3]);
   const text=d.createElement('span');text.className='sb-theme-option-name';text.textContent=option.label;
   const check=d.createElement('span');check.className='sb-theme-check';check.setAttribute('aria-hidden','true');check.textContent='✓';
   b.append(dot,text,check);b.onclick=()=>setTheme(name);group.append(b);
  }
  slot.append(heading,group);
 }
 paintControls();
}
function setTheme(next,persist=true){
 if(!valid(next))return;
 if(next!=='purple'){prepare();if(d.body){patchInlines();observeDynamicPaint();}}
 theme=next;root.dataset.sbTheme=next;
 if(next!=='purple')root.style.colorScheme='light';else root.style.removeProperty('color-scheme');
 const meta=d.querySelector('meta[name="theme-color"]');if(meta)meta.content=PALETTES[next];
 if(persist)try{global.localStorage.setItem(KEY,next);}catch{}
 paintControls();paintBrand();
}
global.SBTheme={set:setTheme,get:()=>theme,mount};
setTheme(theme,false);
function ready(){if(theme!=='purple'){patchInlines();observeDynamicPaint();}paintBrand();mount();}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
global.addEventListener('storage',e=>{if(e.key===KEY&&valid(e.newValue))setTheme(e.newValue,false);});
global.addEventListener('pageshow',()=>{const preferred=storedTheme();if(theme!==preferred)setTheme(preferred,false);});
})(typeof window==='undefined'?globalThis:window);
