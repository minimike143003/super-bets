// SUPER BETS — automatic historical result validation. No predictions or odds
// are generated. Only an explicitly linked, supported result can be settled.
const RULES = Object.freeze({HOME:['Resultado final (90 min)','V1'],DRAW:['Resultado final (90 min)','X'],AWAY:['Resultado final (90 min)','V2'],OVER_15:['Golos (90 min)','+1.5 golos'],UNDER_15:['Golos (90 min)','-1.5 golos'],OVER_25:['Golos (90 min)','+2.5 golos'],UNDER_25:['Golos (90 min)','-2.5 golos'],OVER_35:['Golos (90 min)','+3.5 golos'],UNDER_35:['Golos (90 min)','-3.5 golos'],BTTS_YES:['Ambas marcam (90 min)','Sim'],BTTS_NO:['Ambas marcam (90 min)','Não']});
const normalize=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
const field=(o,keys)=>{for(const k of keys)if(o?.[k]!=null&&o[k]!=='')return o[k];return null;};
const name=v=>String(v&&typeof v==='object'?field(v,['name','title','label'])??'':v??'').trim();
const phase=v=>normalize(v).replace(/[ _-]+/g,'_');
const int=v=>(typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v.trim()))&&Number.isSafeInteger(Number(v))&&Number(v)>=0&&Number(v)<=99?Number(v):null;
const fixtureId=g=>String(field(g,['id','match_id','fixture_id'])??'');
const validDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function usable(p){const c=p.auto_result_config,rule=c&&Object.hasOwn(RULES,c.rule)?RULES[c.rule]:null;return p.status==='PENDING'&&rule&&p.market===rule[0]&&p.selection===rule[1]&&c.sport==='football'&&typeof c.fixture_id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(c.fixture_id)&&validDay(c.day)&&typeof c.home==='string'&&!!c.home.trim()&&typeof c.away==='string'&&!!c.away.trim()&&typeof c.league==='string'&&!!c.league.trim()&&p.match===c.home+' vs '+c.away&&p.league===c.league;}
function evaluate(rule,h,a){if(!Object.hasOwn(RULES,rule)||int(h)===null||int(a)===null)return null;h=Number(h);a=Number(a);let won;if(rule==='HOME')won=h>a;else if(rule==='DRAW')won=h===a;else if(rule==='AWAY')won=h<a;else if(rule==='BTTS_YES')won=h>0&&a>0;else if(rule==='BTTS_NO')won=h===0||a===0;else {const m=rule.match(/^(OVER|UNDER)_([123])5$/);if(!m)return null;const limit=Number(m[2])+.5;won=m[1]==='OVER'?h+a>limit:h+a<limit;}return won?'WON':'LOST';}
function observation(p,g,now){
 if(!usable(p)||!g||fixtureId(g)!==p.auto_result_config.fixture_id)return null;const c=p.auto_result_config;
 const hname=name(field(g,['home','home_name','home_team','team_home'])),aname=name(field(g,['away','away_name','away_team','team_away'])),league=name(field(g,['competition_name','competition','league_name','league']));
 if(normalize(hname)!==normalize(c.home)||normalize(aname)!==normalize(c.away)||normalize(league)!==normalize(c.league))return null;
 const states=['status','status_type','state','fixture_status','status_text','status_label'].map(k=>phase(g[k])).filter(Boolean);
 // No cancellation, suspension, extra time, shootout, or ambiguous generic ending.
 if(states.some(s=>/cancel|postpon|suspend|abandon|extra_time|penalt|shootout|after_extra|aet|award|walkover/.test(s)))return null;
 if(states.some(s=>['live','inplay','in_play','in_progress','upcoming','scheduled','ht','halftime','half_time','1h','2h'].includes(s)))return null;
 const terminal=states.some(s=>['ft','full_time','finished','ended','complete','completed'].includes(s));if(!terminal)return null;
 const explicit90=states.some(s=>['ft','full_time','fulltime','90_minutes','tempo_regulamentar'].includes(s));
 const fullH=int(field(g,['home_ft_score','home_full_time_score','home_regular_time_score','score_home_ft'])),fullA=int(field(g,['away_ft_score','away_full_time_score','away_regular_time_score','score_away_ft']));
 // A generic "finished" alone does not distinguish regular time from extra time.
 if(!explicit90&&(fullH===null||fullA===null))return null;
 const h=fullH!==null&&fullA!==null?fullH:int(field(g,['home_score','score_home','home_goals'])),a=fullH!==null&&fullA!==null?fullA:int(field(g,['away_score','score_away','away_goals']));
 const scoreH=int(field(g,['home_score','score_home','home_goals'])),scoreA=int(field(g,['away_score','score_away','away_goals']));
 if(h===null||a===null||(scoreH!==null&&scoreH!==h)||(scoreA!==null&&scoreA!==a))return null;
 const observed=Number(g._sbObservedAt),created=Date.parse(p.created_at||'');if(!Number.isFinite(created)||!Number.isFinite(observed)||observed<=created||observed>now+5000||now-observed>600000)return null;
 // A live publication cannot be settled against a smaller final score, since
 // that could indicate a mistaken fixture or an invalid publication snapshot.
 if(p.prediction_mode==='LIVE'&&(int(p.live_home_score)===null||int(p.live_away_score)===null||h<Number(p.live_home_score)||a<Number(p.live_away_score)))return null;
 const result=evaluate(c.rule,h,a);return result?{fixture_id:c.fixture_id,rule:c.rule,h,a,result,observed_at:observed}:null;
}
function nextStep(p,obs){if(!obs)return null;const prev=p.auto_result_observation;if(prev&&Number.isFinite(prev.observed_at)&&obs.observed_at<=prev.observed_at)return null;const same=prev&&prev.fixture_id===obs.fixture_id&&prev.rule===obs.rule&&prev.h===obs.h&&prev.a===obs.a&&prev.result===obs.result;if(same&&obs.observed_at-prev.observed_at<60000)return null;return {settle:!!same,observation:obs};}
const SITE='https://super-bets.minimike143003.workers.dev';
const TABLES=['predictions','vip_predictions'];
const columns='id,status,created_at,match,league,market,selection,prediction_mode,live_home_score,live_away_score,auto_result_config,auto_result_observation';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const fixedEqual=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
async function handler(req){
 if(req.method!=='POST')return json({error:'Método não permitido'},405);const key=req.headers.get('x-sb-result-key')||'';if(!/^[a-f0-9]{64}$/.test(key))return json({error:'Não autorizado'},401);
 const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!base||!service)return json({error:'Serviço indisponível'},503);
 const db=async(table,params,method='GET',body)=>{const u=new URL('/rest/v1/'+table,base);u.search=new URLSearchParams(params).toString();const r=await fetch(u,{method,headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000),redirect:'error'});if(!r.ok)throw Error('Database');return await r.json();};
 try{
  const controls=await db('sb_auto_result_control',{id:'eq.1',select:'enabled,secret_hash'});const control=controls[0];if(!control||!fixedEqual(await hash(key),control.secret_hash))return json({error:'Não autorizado'},401);if(!control.enabled)return json({ok:true,paused:true});
  const now=Date.now(),since=new Date(now-7*86400000).toISOString();const rows=[];
  for(const table of TABLES){const data=await db(table,{select:columns,status:'eq.PENDING',auto_result_config:'not.is.null',created_at:'gte.'+since,order:'created_at.desc',limit:'25'});for(const p of data)if(usable(p))rows.push({table,p});}
  const days=[...new Set(rows.map(({p})=>p.auto_result_config.day))].filter(day=>validDay(day)).slice(0,7);const fixtures=new Map();
  // Reuse the public, fixed-source calendar. No private information is sent.
  await Promise.all(days.map(async day=>{try{const u=new URL('/api/live',SITE);u.search=new URLSearchParams({sport:'football',status:'finished',date:day});const r=await fetch(u,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok)return;const data=await r.json();if(!Array.isArray(data.matches))return;fixtures.set(day,data.matches);}catch{}}));
  let checked=0,settled=0;
  for(const {table,p} of rows){const matches=fixtures.get(p.auto_result_config.day);if(!matches)continue;const exact=matches.filter(g=>fixtureId(g)===p.auto_result_config.fixture_id);if(exact.length!==1)continue;const obs=observation(p,exact[0],Date.now()),step=nextStep(p,obs);if(!step)continue;checked++;
   // Compare-and-swap: never overwrite a manual decision or changed rule/draft.
   const expected={match:p.match,league:p.league,market:p.market,selection:p.selection,config:p.auto_result_config,observation:p.auto_result_observation,mode:p.prediction_mode,home:p.live_home_score,away:p.live_away_score};
   try{const applied=await db('rpc/sb_auto_result_apply',{},'POST',{p_table:table,p_id:String(p.id),p_expected:expected,p_new:step.observation,p_settle:step.settle});if(step.settle&&applied===true)settled++;}catch{/* conflicts or unavailable data remain pending */}
  }
  await db('sb_auto_result_control',{id:'eq.1'},'PATCH',{last_run_at:new Date().toISOString(),last_checked:checked,last_settled:settled});return json({ok:true,checked,settled});
 }catch{return json({error:'Verificação indisponível'},503);}
}
Deno.serve(handler);
