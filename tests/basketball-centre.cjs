const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('pwa/games-runtime-v14.js','utf8');
const read=(a,b)=>{const start=src.indexOf(a),end=src.indexOf(b,start);assert(start>=0&&end>start);return src.slice(start,end);};
const field=(o,ks,d='')=>ks.map(k=>o?.[k]).find(v=>v!==undefined&&v!==null&&v!=='')??d;
const names={'Field Goals':'Lançamentos de campo','3-Pointers':'Lançamentos de 3 pontos','Free Throws':'Lances livres',Points:'Pontos',Rebounds:'Ressaltos',Assists:'Assistências'};
const esc=v=>String(v??'').replace(/[<>&"']/g,'_');
const env={sport:'basketball',field,esc,matchKickoff:g=>g.time,kickoffLabel:()=>'20:00',mcStatsTeam:n=>esc(n),statusOf:g=>g.status,
 normKey:s=>String(s??'').toLowerCase().replace(/[\s_-]/g,''),statRecords:v=>(v||[]).map(r=>({name:names[r.label]||r.name||r.label,home:r.home,away:r.away})),mcComparisonRows:r=>r.map(x=>esc(x.name)).join('|'),
 hubStat:(r,k)=>String(field(r,k,'—')),mcRankedGroups:r=>[{group:'Eastern Conference',items:r.map((x,i)=>({...x,shownRank:i+1}))}],mcLeaderAvatar:()=>'',sbEntityTeamAttrs:()=>'',sbEntityPlayerAttrs:()=>' data-sb-player=""',normaliseLiveCompetition:v=>v.toLowerCase()};
vm.createContext(env);
vm.runInContext(read('function sbBasketballPeriods(','function mcHalftime(')+read('function sbBasketWinPct(','function mcTableHtml(')+'\nthis.h={sbBasketballPeriods,sbBasketballPeriodDetail,sbBasketballPlayers,sbBasketPlayerLeaders,sbBasketballOverview,sbBasketballStats,sbBasketRatio,sbBasketShots,sbBasketRate,sbBasketWinPct,sbBasketStandings,mcStatus};',env);
const h=env.h,ctx={home:'Home Team',away:'Away Team',competition:'NBA',slug:'national-basketball-association',sport:'basketball'};
const root={status:'live',status_text:'3rd quarter',home_score:75,away_score:70,periods:[{label:'Q1',home:26,away:25},{label:'Q2',home:29,away:25},{label:'Q3',home:20,away:20}],stats:[{label:'Points',home:'75',away:'70'},{label:'Field Goals',home:'20/40',away:'25/50'},{label:'3-Pointers',home:'5/10',away:'5/15'},{label:'Free Throws',home:'0/0',away:'15/20'}],box_score:{home:[{name:'Ada Player',number:'0',logo:'https://example.test/a.png',min:'12:20',pts:20,reb:5,fgm:7,fga:12,tpm:2,tpa:4,oreb:2,dreb:3},{name:'Bea Player',pts:20,reb:3},{name:'Unknown Player',pts:null}],away:[{name:'Cora Player',pts:19,reb:7}]}};
const p=h.sbBasketballPeriodDetail(root,ctx);assert(p.includes('Evolução do marcador')&&p.includes('75 : 70')&&p.includes('Em curso'));
assert(!h.sbBasketballPeriodDetail({...root,periods:[root.periods[0],root.periods[2]]},ctx).includes('Evolução do marcador'),'no misleading cumulative totals from missing quarters');
assert(!h.sbBasketballPeriodDetail({...root,home_score:100},ctx).includes('Evolução do marcador'),'score must reconcile');
assert.equal(h.mcStatus({...root,status_text:'End of 1st quarter'},'basketball'),'Fim do 1.º quarto');
assert.equal(h.sbBasketRatio('13/10'),null);assert.equal(h.sbBasketRate(h.sbBasketRatio('0/0')),null);assert.equal(h.sbBasketRate(h.sbBasketRatio('1/4')),25);
const shot=h.sbBasketShots(env.statRecords(root.stats));assert.equal(shot[1].values[0].made,15);assert.equal(shot[1].values[0].attempts,30);assert.equal(shot[2].values[1].attempts,15);
const stats=h.sbBasketballStats(root,ctx,root.stats);assert(stats.includes('Eficácia de lançamento')&&stats.includes('15/30')&&stats.includes('0/0')&&stats.includes('75%'));assert(!stats.includes('Golos'));
const overview=h.sbBasketballOverview(root,ctx,root.stats,{date:'31/12, 02:00',venue:'Arena'});assert(overview.includes('Pontos totais')&&overview.includes('145')&&overview.includes('Destaques individuais')&&overview.includes('com o mesmo valor')&&overview.includes('Arena'));
const table=h.sbBasketballPlayers(root,ctx,{basketPlayerTeam:'home',basketPlayerView:'shots',basketPlayerSort:'fgpct',basketPlayerDesc:true});
assert(table.includes('data-sb-number')&&table.includes('Ada Player')&&table.includes('#0')&&table.includes('https://example.test/a.png')&&table.includes('7/12')&&table.includes('58,3%')&&!table.includes('Cora Player'));
assert(table.indexOf('Ada Player')<table.indexOf('Unknown Player'));assert(table.includes('aria-sort="descending"'));
assert(h.sbBasketballPlayers(root,ctx,{basketPlayerView:'defense'}).includes('Ressaltos ofensivos'));
assert(!h.sbBasketballPlayers({box_score:{home:[],away:[]}},ctx).includes('<table'));assert.equal(h.sbBasketWinPct({win_pct:'.667'}),'66,7%');assert.equal(h.sbBasketWinPct({w:3,l:1,p:4}),'75%');assert.equal(h.sbBasketWinPct({w:'',l:null}),'—');
const ranking=h.sbBasketStandings(ctx,{}, {},[{team:{name:'Home Team'},row:{w:22,l:11,p:33,win_pct:'.667',games_back:'3'},played:'33',stat:'0'}]);assert(ranking.includes('Conferência Este')&&ranking.includes('66,7%')&&ranking.includes('GB')&&!ranking.includes('Empates')&&!ranking.includes('>Pts<'));
assert(src.includes('data-basket-team')&&src.includes('session.basketPlayerView')&&src.includes('sbBasketballOverview(root,ctx,statsData,overviewMeta)'));
console.log('PASS basketball match centre: period reconciliation, real shooting rates, leaders and ties, filtered/sorted box score, NBA standings.');
