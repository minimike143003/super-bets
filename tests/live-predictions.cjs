/* Public rendering uses the saved snapshot, never the current match score. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('pwa/home-runtime-v10.js','utf8'),html=fs.readFileSync('index.html','utf8');
const start=code.indexOf('function sbPredictionMode(p)'),end=code.indexOf('function renderVipPredictions(rows)',start);assert(start>=0&&end>start);
const context=vm.createContext({document:{createElement:()=>({dataset:{},textContent:'',className:''})}});vm.runInContext(code.slice(start,end),context);
const {sbPredictionMode,sbPredictionModeText,sbPredictionModeLine}=context;
assert.equal(sbPredictionMode({}),'PRE');assert.equal(sbPredictionModeText({}),'Pré-jogo');
const p={prediction_mode:'LIVE',live_moment:'90+3′',live_home_score:0,live_away_score:2,status:'WON'};
assert.equal(sbPredictionModeText(p),'● Ao vivo · 90+3′ · 0–2 na publicação');assert.equal(sbPredictionModeLine(p).dataset.mode,'LIVE');assert.equal(sbPredictionModeText({...p,status:'LOST'}),sbPredictionModeText(p));
assert.match(html,/id="predictionMode"/);assert.match(html,/id="sbPredictionDetailMode"/);assert.match(code,/selectedMode==='ALL'\|\|sbPredictionMode\(p\)===selectedMode/);assert.match(code,/b.mode==='ALL'\|\|sbPredictionMode\(p\)===b.mode/);assert.match(code,/card.append\(top,sbPredictionModeLine\(p\),league,match,pick\)/);assert.match(code,/card.append\(meta,sbPredictionModeLine\(p\),league,match,pick\)/);
console.log('PASS live predictions: public and VIP mode, zero score, immutable publication context after result changes, filters and detail wiring.');
