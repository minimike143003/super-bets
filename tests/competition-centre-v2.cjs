const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const source=fs.readFileSync("pwa/games-runtime-v14.js","utf8"),html=fs.readFileSync("jogos.html","utf8"),css=fs.readFileSync("pwa/competition-centre-v2.css","utf8"),shell=fs.readFileSync("sb-sw.js","utf8");
const env={Date,window:{},leagueTableView:"compact",fixtureDayName:day=>day,field:(o,keys,d="")=>keys.map(k=>o?.[k]).find(v=>v!==undefined&&v!==null&&v!=="")??d,esc:v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),statusOf:g=>g.status,matchKickoff:g=>g.time,fixtureDay:g=>g.time?.slice(0,10)||"",fixtureIdentity:g=>g.id,kickoffLabel:g=>g.time?.slice(11,16)||"Hora por confirmar",normaliseLiveCompetition:v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim(),mergeFixtures:games=>[...new Map(games.map(g=>[g.id,g])).values()],sbEntityTeamAttrs:(name,slug)=>slug?' data-sb-team="'+slug+'"':"",sbTeamBadgeHtml:name=>'<i>'+String(name).slice(0,1)+'</i>',leagueHubPending:new Set(),leagueHubErrors:new Map(),leagueCalendarCache:new Map(),leagueDataKey:(c,t)=>c.slug+"|"+t,calendarKey:c=>c.slug,hubSearchToolbar:()=>"",sbEntityPlayerAttrs:()=>""};
vm.createContext(env);
vm.runInContext(source.slice(source.indexOf("function hubRead("),source.indexOf("async function requestLeagueData("))+"\nthis.test={lhInt,lhFinishedGames,lhFormRows,lhOverview,lhFixtureScore,lhRankPreview,lhForm,hubTable,hubLeaders,lhGameSignature,lhClub,lhBasketPercentage,lhCalendarNavigation,lhCalendarControls};",env);
const h=env.test,game=(id,status,day,home,away,hs,as,more={})=>({id,status,time:day+"T15:00:00Z",home,away,home_score:hs,away_score:as,...more});
const confirmed=[
 game("1","finished","2026-12-29","Benfica","Porto",2,1,{home_slug:"benfica",away_slug:"porto"}),
 game("2","finished","2026-12-28","Porto","Benfica","0","0"),
 game("3","finished","2026-12-27","Sporting","Benfica",3,1),
 game("4","finished","2026-12-26","Benfica","Braga",1,0),
 game("5","finished","2026-12-25","Benfica","Porto",1,2),
 game("6","finished","2026-12-24","Benfica","Sporting",9,0)
];
const others=[game("7","live","2026-12-29","Benfica","Braga",7,0),game("8","upcoming","2026-12-30","Benfica","Braga",0,0),game("9","finished","2026-12-29","Benfica","Braga",null,0),game("10","finished","2026-12-29","Benfica","Braga","",0),game("11","finished","2027-01-03","Benfica","Braga",2,0),game("12","finished","2026-12-29","Benfica","Braga",false,0)];
const now=Date.parse("2026-12-30T12:00:00Z");
for(const v of [null,undefined,""," ",false,"—",-1,Infinity,"1.5"])assert.equal(h.lhInt(v),null);
assert.equal(h.lhInt("0"),0);assert.equal(h.lhInt(0),0);
assert.deepEqual(Array.from(h.lhFinishedGames([...confirmed,...others,confirmed[0]],now),g=>g.id),["1","2","3","4","5","6"]);
const form=h.lhFormRows([...confirmed,...others],now),b=form.find(r=>r.name==="Benfica");assert.equal(b.slug,"benfica");assert.equal(b.matches.length,5);assert.deepEqual(Array.from(b.matches,m=>m.outcome),["V","E","D","V","D"]);assert.equal(b.for,5);assert.equal(b.against,6);
assert.equal(form.filter(t=>t.name==="Benfica").length,1,"merge same uniquely-identified club across missing slugs");
const ctx={sport:"football",name:"Liga Portugal",slug:"liga",games:confirmed};
const standings={data:{season:"2026/27",groups:[{group_name:"A",rows:[{team:{name:"Benfica",slug:"benfica"},position:1,played:18,points:40},{team:{name:"Porto",slug:"porto"},position:2,played:18,points:37}]},{group_name:"B",rows:[{team:{name:"Sporting"},position:1,played:18,points:42}]}]}};
const overview=h.lhOverview(ctx,standings);for(const str of ["lh-overview-counts","Calendário","Últimos resultados","Classificação","Tabela completa","Forma recente","Marcadores","Assistências","não o total da época","data-sb-team=\"benfica\""])assert(overview.includes(str),str);
const rank=h.lhRankPreview(standings,ctx);assert(rank.includes("<h4>A</h4>")&&rank.includes("<h4>B</h4>"),"do not collapse groups");
const table=h.hubTable(standings,ctx);assert(table.includes('data-sb-team="benfica"'));assert(table.includes("Classificação"));
const basketball=h.hubTable(standings,{...ctx,sport:"basketball"});assert(basketball.includes("Pontos marcados")&&!basketball.includes("Empates"));
const leaders={data:{players:[{player:{name:"João Teste",slug:"joao"},team:{name:"Benfica",slug:"benfica"},rank:1,goals:9,assists:4}]}};
assert(h.hubLeaders(leaders,"goals").includes('lh-points">9'));assert(h.hubLeaders(leaders,"assists").includes('lh-points">4'));
assert(h.lhForm(ctx).includes("lh-form-chip")&&h.lhForm(ctx).includes("Mais recente à esquerda"));
assert(h.lhGameSignature(ctx)!==h.lhGameSignature({...ctx,games:[{...confirmed[0],home_score:8}]}));
assert(source.includes('leagueHubTab=datePinned?"fixtures":"overview"'));assert(source.includes('data-league-back'));assert(source.includes('leagueRemoteTabs.includes(leagueHubTab)'));assert(source.includes('games:availableLeagueGames'));assert(html.includes('data-sb-no-recolor href="/pwa/competition-centre-v2.css'));assert(shell.includes('/pwa/competition-centre-v2.css'));assert(css.includes('@media(max-width:700px)')&&css.includes('--sb-theme-rgb-paper')&&css.includes('grid-template-columns:repeat(3,minmax(0,1fr))'));
assert(table.includes('data-lh-view="compact"')&&table.includes('data-lh-table-view="full"')&&table.includes('lh-detail-col'));
assert(table.includes('lh-league-leader')&&table.includes('lh-key-col'));
env.leagueTableView="full";assert(h.hubTable(standings,ctx).includes('data-lh-view="full"'));env.leagueTableView="compact";
assert.equal(h.lhBasketPercentage({wins:3,losses:1,played:4}),"75%");
assert.equal(h.lhBasketPercentage({wins:0,losses:0,played:0}),"—");
assert.equal(h.lhBasketPercentage({win_percentage:"0.625"}),"62,5%");
const dates=[{day:"2027-01-01",all:2,finished:2},{day:"2027-01-03",all:4,finished:0},{day:"2027-01-06",all:1,finished:0}];
const page=h.lhCalendarNavigation(dates,"2027-01-03","2027-01-02");assert.equal(page.previous,"2027-01-01");assert.equal(page.next,"2027-01-06");assert.equal(page.today,"");
const initial=h.lhCalendarNavigation(dates,"","2027-01-02");assert.equal(initial.previous,"2027-01-01");assert.equal(initial.next,"2027-01-03");
assert(h.lhCalendarControls(dates,"2027-01-03","2027-01-02",false).includes("7 jogos · 3 datas disponíveis"));
assert(h.lhCalendarControls(dates,"2027-01-06","2027-01-02",false).includes('aria-label="Próxima data com jogos" disabled'));
const update=fs.readFileSync("pwa/competition-tables-champagne-v1.css","utf8");
assert(update.includes('[data-lh-view=compact] .lh-detail-col{display:none!important}'));
assert(html.includes("competition-tables-champagne-v1.css")&&shell.includes("competition-tables-champagne-v1.css"));
console.log("PASS competition centre: verified scores and form, grouped standings, scorers/assists, basketball, league links, responsive theme/cache");
