const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('pwa/home-first-impression-v1.css','utf8');
const home=html.slice(html.indexOf('<section class="hero sb-home-live-hero sb-home-dashboard"'),html.indexOf('<section class="sb-tg-home"'));
assert.match(home,/<h1>O desporto, <span>num só lugar\.<\/span><\/h1>/);
for(const expected of ['/jogos?sport=football','/jogos?sport=basketball','#news','#my','#vip'])assert(home.includes('href="'+expected+'"'));
assert(home.indexOf('id="sbHomeMatchList"')<home.indexOf('id="sbAppInstall"'));
assert(home.indexOf('id="sbAppInstall"')<home.indexOf('id="sbHomeVipPromo"'));
for(const id of ['sbHomeMatchList','sbHomeMatchTabs','sbHomeAllMatches','sbAppInstall','sbAppInstallButton','sbAppInstallHelp','sbAppInstallSteps','sbHomeVipPromo'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id+' must stay unique');
assert.match(home,/<section id="sbAppInstall"[^>]+ hidden>/);
assert.match(css,/\[data-sb-theme\]:not\(\[data-sb-theme="purple"\]\)/);
assert.match(css,/@media\(max-width:720px\)[\s\S]+grid-template-areas:"heading" "description" "actions"/);
assert.match(css,/#sbAppInstall\[hidden\]\s*\{display:none!important;/);
assert(!css.includes('url('),'No additional offsite assets');
function setup({standalone=false,ua='iPhone',home=true,mobile=true,platform='',maxTouchPoints=0}={}){
 const windowEvents={},nodes={};
 function node(){return {hidden:true,attributes:{},children:[],setAttribute(k,v){this.attributes[k]=v},addEventListener(k,v){this[k]=v},replaceChildren(...e){this.children=e}}}
 if(home)for(const id of ['sbAppInstall','sbAppInstallButton','sbAppInstallHelp','sbAppInstallSteps'])nodes[id]=node();
 const navigator={userAgent:ua,standalone,platform,maxTouchPoints};
 const window={navigator,isSecureContext:false,matchMedia:query=>({matches:query.includes('display-mode')?standalone:mobile,addEventListener(){}}),addEventListener:(k,v)=>windowEvents[k]=v};
 const document={readyState:'complete',getElementById:id=>nodes[id],addEventListener(){},createElement:()=>node()};
 vm.runInNewContext(fs.readFileSync('pwa/install-v5.js','utf8'),{window,document,navigator,clearTimeout,setTimeout});
 const menu=()=>{const el=node(),button=node(),help=node(),steps=node();window.SBInstall.mount(el,button,help,steps);return {el,button,help,steps};};
 return {windowEvents,nodes,menu,install:nodes.sbAppInstall,button:nodes.sbAppInstallButton,help:nodes.sbAppInstallHelp,steps:nodes.sbAppInstallSteps};
}
(async()=>{
 let p=setup({standalone:true});assert(p.install.hidden,'Installed PWA must not ask to install again');
 p=setup();assert(!p.install.hidden);assert(p.help.hidden);await p.button.click();assert(!p.help.hidden);assert.match(p.steps.children[0].textContent,/Safari/);assert.match(p.steps.children[1].textContent,/Adicionar ao ecrã principal/);assert.equal(p.button.attributes['aria-expanded'],'true');await p.button.click();assert(p.help.hidden);
 p=setup({ua:'Android'});await p.button.click();assert.match(p.steps.children[0].textContent,/Chrome/);
 p=setup({ua:'Chrome'});let prompted=0,prevented=0;p.windowEvents.beforeinstallprompt({preventDefault(){prevented++},async prompt(){prompted++},userChoice:Promise.resolve({outcome:'accepted'})});assert.equal(prevented,1);assert.equal(prompted,0);await p.button.click();assert.equal(prompted,1);p.windowEvents.appinstalled();assert(p.install.hidden);
 // The same native prompt can be used on Jogos and Perfil, even before
 // the mobile menu is mounted. It must not be automatically invoked.
 p=setup({home:false,ua:'Android'});let calls=0,prevent=0,resolve;
 const choice=new Promise(r=>resolve=r);
 p.windowEvents.beforeinstallprompt({preventDefault(){prevent++},async prompt(){calls++},userChoice:choice});
 assert.equal(prevent,1);assert.equal(calls,0);
 let menu=p.menu();assert(!menu.el.hidden);assert(menu.help.hidden);
 const pending=menu.button.click();assert.equal(calls,1);assert(menu.button.disabled);
 await menu.button.click();assert.equal(calls,1);resolve({outcome:'dismissed'});await pending;
 assert(!menu.button.disabled);assert(!menu.help.hidden);assert.match(menu.steps.children[0].textContent,/Chrome/);
 await menu.button.click();assert(menu.help.hidden);
 p.windowEvents.appinstalled();assert(menu.el.hidden);assert(p.menu().el.hidden);
 // A native event captured on Home is shared with the mobile menu.
 p=setup({ua:'Android'});menu=p.menu();let sharedCalls=0;
 p.windowEvents.beforeinstallprompt({preventDefault(){},async prompt(){sharedCalls++},userChoice:Promise.resolve({outcome:'accepted'})});
 await menu.button.click();assert.equal(sharedCalls,1);await p.button.click();assert(!p.help.hidden);assert.equal(sharedCalls,1);
 p.windowEvents.appinstalled();assert(p.install.hidden&&menu.el.hidden&&p.help.hidden);
 // Do not suppress a browser's own install UX when there is no app button.
 p=setup({home:false,mobile:false});prevent=0;
 p.windowEvents.beforeinstallprompt({preventDefault(){prevent++}});assert.equal(prevent,0);
 p=setup({home:false,ua:'iPhone Instagram'});menu=p.menu();await menu.button.click();assert.match(menu.steps.children[0].textContent,/outra app/);assert.match(menu.steps.children[1].textContent,/Safari/);
 p=setup({home:false,ua:'Macintosh',platform:'MacIntel',maxTouchPoints:5});menu=p.menu();await menu.button.click();assert.match(menu.steps.children[0].textContent,/Safari/);
 p=setup({home:false,standalone:true});menu=p.menu();assert(menu.el.hidden);
 const app=fs.readFileSync('pwa/app-v7.js','utf8');assert.match(app,/window\.SBInstall\?\.mount\(el\("sbMenuInstall"\)/);
 assert.match(app,/id="sbMenuInstall"[^>]+ hidden>/);
 console.log('PASS first impression: real routes, sports-first order, theme/mobile CSS, install on request, and standalone visibility.');
})().catch(error=>{console.error(error);process.exitCode=1});
