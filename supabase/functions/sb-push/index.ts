// @ts-nocheck
// SUPER BETS — authenticated web push, service-role-only storage and private cron.
// Deploy with verify_jwt=false: each action is explicitly authenticated below.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import webpush from "npm:web-push@3.6.7";
const SITE="https://super-bets.minimike143003.workers.dev";
const DB_URL=Deno.env.get("SUPABASE_URL")||"";
const SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const db=createClient(DB_URL,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});
const PUBLIC_ORIGINS=new Set([SITE,"https://super-bets.pt","https://www.super-bets.pt"]);
const cors={"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json"}});
const text=(v,max=100)=>typeof v==="string"?v.slice(0,max):"";
const safeId=(v,max)=>typeof v==="string"&&v.length<=max&&/^[A-Za-z0-9_-]+$/.test(v)&&!["__proto__","constructor","prototype"].includes(v)?v:"";
const matchKey=m=>m.id||m.slug;
const bytes=v=>Uint8Array.from(atob(v.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(v.length/4)*4,"=")),c=>c.charCodeAt(0));
function validateSubscription(s){
 if(!s||typeof s.endpoint!=="string"||s.endpoint.length>2048)return null;
 try{
  const u=new URL(s.endpoint);const host=u.hostname.toLowerCase();
  const allowed=host==="fcm.googleapis.com"||host==="android.googleapis.com"||host==="web.push.apple.com"||host.endsWith(".push.apple.com")||host==="updates.push.services.mozilla.com"||host.endsWith(".push.services.mozilla.com");
  if(u.protocol!=="https:"||u.port||u.username||u.password||u.hash||!allowed||u.pathname==="/")return null;
  const p=s.keys?.p256dh,a=s.keys?.auth;if(typeof p!=="string"||typeof a!=="string"||!/^[-_A-Za-z0-9]+$/.test(p)||!/^[-_A-Za-z0-9]+$/.test(a)||p.length>100||a.length>30)return null;
  const pk=bytes(p),ak=bytes(a);if(pk.length!==65||pk[0]!==4||ak.length!==16)return null;
  return {endpoint:u.href,keys:{p256dh:p,auth:a}};
 }catch{return null;}
}
function validateWatch(items){
 if(!Array.isArray(items))return [];
 const map=new Map();
 for(const x of items.slice(0,5)){const id=safeId(x?.id,100),slug=safeId(x?.slug,160);if(!id&&!slug)continue;const m={id,slug,home:text(x.home),away:text(x.away)};map.set(matchKey(m),m);}
 return [...map.values()];
}
async function endpointHash(endpoint){const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(endpoint));return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,"0")).join("");}
function equalSecret(x,y){if(typeof x!=="string"||typeof y!=="string"||x.length!==y.length||!x.length)return false;let mismatch=0;for(let i=0;i<x.length;i++)mismatch|=x.charCodeAt(i)^y.charCodeAt(i);return mismatch===0;}
async function validCron(req,config){
 const minute=req.headers.get("x-sb-cron-minute")||"",signature=req.headers.get("x-sb-cron-signature")||"";
 if(!/^\d{1,12}$/.test(minute)||!/^[0-9a-f]{64}$/.test(signature))return false;
 const bucket=Math.floor(Date.now()/60000);if(Math.abs(bucket-Number(minute))>1)return false;
 const encoder=new TextEncoder(),key=await crypto.subtle.importKey("raw",encoder.encode(config.cron_secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const mac=await crypto.subtle.sign("HMAC",key,encoder.encode("sb-push:"+minute));
 return equalSecret(signature,[...new Uint8Array(mac)].map(v=>v.toString(16).padStart(2,"0")).join(""));
}
async function settings(){const {data,error}=await db.from("sb_push_settings").select("*").eq("id",1).maybeSingle();if(error||!data)throw Error("Settings unavailable");return data;}
async function ensureKeys(row){
 if(row.public_key&&row.private_key)return row;
 const keys=webpush.generateVAPIDKeys();
 const {error}=await db.from("sb_push_settings").update({public_key:keys.publicKey,private_key:keys.privateKey}).eq("id",1).is("public_key",null);
 if(error)throw error;return settings();
}
async function authenticated(req){
 const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];if(!token)return null;
 const {data,error}=await db.auth.getUser(token);return error?null:data.user;
}
function checked(result){if(result.error)throw result.error;return result.data;}
async function registerDevice(user,payload){
 const subscription=validateSubscription(payload.subscription);if(!subscription)return json({error:"Subscrição inválida"},400);
 const hash=await endpointHash(subscription.endpoint);
 const watch=validateWatch(payload.watch);
 const prefs={goals:payload.prefs?.goals===true,vip:payload.prefs?.vip===true};
 const old=checked(await db.from("sb_push_subscriptions").select("user_id,watch,scores,goals,vip").eq("endpoint_hash",hash).maybeSingle());
 // A different account on the same handset must explicitly subscribe again; never transfer private endpoints.
 if(old&&old.user_id!==user.id)return json({error:"Volta a autorizar neste dispositivo"},409);
 const kept=new Set(validateWatch(old?.watch).map(matchKey));const preserved={};if(old?.goals&&prefs.goals)for(const m of watch){const k=matchKey(m);if(kept.has(k)&&Object.hasOwn(old.scores||{},k))preserved[k]=old.scores[k];}
 const values={subscription,watch,...prefs,scores:preserved,updated_at:new Date().toISOString()};
 if(old){if(old.vip!==prefs.vip)values.vip_seen_at=new Date().toISOString();checked(await db.from("sb_push_subscriptions").update(values).eq("endpoint_hash",hash).eq("user_id",user.id));}
 else{
  // Restrict registrations to a reasonable number of devices per account.
  const count=await db.from("sb_push_subscriptions").select("endpoint_hash",{count:"exact",head:true}).eq("user_id",user.id);
  if(count.error)throw count.error;if((count.count||0)>=10)return json({error:"Limite de dispositivos"},429);
  checked(await db.from("sb_push_subscriptions").insert({endpoint_hash:hash,user_id:user.id,...values}));
 }
 return json({ok:true});
}
async function removeDevice(user,payload){
 if(typeof payload.endpoint!=="string"||payload.endpoint.length>2048)return json({error:"Subscrição inválida"},400);
 const hash=await endpointHash(payload.endpoint);checked(await db.from("sb_push_subscriptions").delete().eq("endpoint_hash",hash).eq("user_id",user.id));return json({ok:true});
}
async function send(row,config,payload){
 const subscription=validateSubscription(row.subscription);if(!subscription)return "expired";
 const details=webpush.generateRequestDetails(subscription,JSON.stringify(payload),{TTL:300,urgency:"high",vapidDetails:{subject:SITE,publicKey:config.public_key,privateKey:config.private_key}});
 const headers=new Headers(details.headers);headers.delete("content-length");
 const res=await fetch(subscription.endpoint,{method:"POST",headers,body:details.body?new Uint8Array(details.body):undefined,redirect:"error",signal:AbortSignal.timeout(7000)});
 if(res.status===404||res.status===410)return "expired";
 return res.ok?"sent":"retry";
}
const field=(o,keys)=>{for(const k of keys)if(o?.[k]!==null&&o?.[k]!==undefined&&o[k]!=="")return o[k];return null;};
function fixtureScore(g){
 const h=field(g,["home_score","score_home","home_goals"]),a=field(g,["away_score","score_away","away_goals"]);
 if(h===null||a===null)return null;const x=Number(h),y=Number(a);return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<=99&&y<=99?[x,y]:null;
}
function fixtureKeys(g){const path=String(g?.url||g?.match_url||"").split("/").filter(Boolean);return [field(g,["id","match_id","fixture_id","event_id","matchId"]),field(g,["slug","match_slug","matchSlug"]),path.at(-1),path.at(-2)].map(v=>String(v||"")).filter(Boolean);}
function fixtureStatus(g){const raw=String(field(g,["status","status_type","state","fixture_status","status_text","status_label"])||"").toLowerCase().replace(/[ -]+/g,"_");return ["finished","ft","ended","complete","completed","after_extra_time","after_penalties","aet","full_time"].includes(raw)?"finished":["live","inplay","in_play","in_progress","1h","2h","ht","halftime","half_time","extra_time","penalties","live_now"].includes(raw)?"live":"";}
async function fixtures(){
 const today=new Date().toISOString().slice(0,10),yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10);
 const fetched=await Promise.allSettled(["live","finished"].map(async status=>{
  const q=new URLSearchParams({sport:"football",status,date_from:yesterday,date_to:today});
  const response=await fetch(SITE+"/api/live?"+q,{signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error("Fixtures unavailable");
  const data=await response.json();return Array.isArray(data.matches)?data.matches:[];
 }));
 const map=new Map();for(const result of fetched)if(result.status==="fulfilled")for(const g of result.value)if(fixtureStatus(g)&&fixtureScore(g))for(const k of fixtureKeys(g))map.set(k,g);
 return map;
}

const eventText=v=>typeof v==="string"?v.slice(0,120):typeof v==="number"?String(v):"";
const normalize=v=>eventText(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const eventValue=(e,keys)=>eventText(field(e,keys));
function matchIncident(e,m,g){
 const type=normalize(eventValue(e,["type","event_type","incident","name","label","title"]));
 const detail=normalize(eventValue(e,["description","detail","reason","outcome","comment","decision"]));
 const all=(type+" "+detail).trim();
 const isVar=/\bvar\b|\bvideo (assistant|review|referee)\b/.test(all);
 const cancelled=/\b(disallow(?:ed)?|cancel(?:led|ed)?|overturn(?:ed)?|annul(?:led)?|no goal|golo anulado|gol anulado|goal ruled out)\b/.test(all);
 const confirmed=!/\b(not confirmed|not allowed|nao confirmado|nao validado)\b/.test(all)&&/\b(confirm(?:ed)?|upheld|allowed|stands|validado|confirmado)\b/.test(all);
 const isGoal=/\b(goal|golo|gol)\b/.test(all)||e.is_goal===true;
 const isRed=Number(e.type_id)===4||/\b(red card|second yellow|yellow red|yellow card red|cartao vermelho|segundo amarelo|expulsion|dismissal)\b/.test(type);
 let kind=null,title="";
 if(isVar){kind=cancelled&&isGoal?"var-cancelled":confirmed&&isGoal?"var-confirmed":"var";title=kind==="var-cancelled"?"📺 VAR · Golo anulado":kind==="var-confirmed"?"📺 VAR · Golo confirmado":isGoal?"📺 VAR · Golo em revisão":"📺 Revisão VAR";}
 else if(cancelled&&isGoal){kind="cancelled";title="⚠️ Golo anulado";}
 else if(isRed){kind="red";title="🟥 Cartão vermelho";}
 else if(isGoal&&!/\b(missed|saved|failed|attempt|disallow|cancel|check|review)\b/.test(type)){kind="goal";title="⚽ GOLO!";}
 if(!kind)return null;
 const minute=eventValue(e,["time","minute","elapsed","clock"]),extra=eventValue(e,["added_time","injury_time","extra_time","stoppage_time"]);
 const side=normalize(eventValue(e,["side","team_side","team","team_name"]));
 const home=eventText(g?.home)||m.home,away=eventText(g?.away)||m.away;
 const team=/^(home|local|1)$/.test(side)?home:/^(away|visitor|2)$/.test(side)?away:eventValue(e,["team_name","team"]);
 const player=eventValue(e,["player","player_name","athlete","person"]);
 const identifier=eventValue(e,["id","incident_id","event_id"]);
 const key=JSON.stringify([kind,identifier||minute,identifier?"":extra,identifier?"":side,identifier?"":normalize(player),kind==="goal"?fixtureScore(e):null]);
 return {key,kind,title,minute:minute?minute+(extra&&!minute.includes("+")?"+"+extra:"")+"'":"",team,player,score:fixtureScore(e)};
}
function matchEvents(g,m){
 const raw=Array.isArray(g?.incidents)?g.incidents:Array.isArray(g?.events)?g.events:Array.isArray(g?.timeline)?g.timeline:null;
 if(!raw)return null;const map=new Map();
 for(const x of raw.slice(0,250)){if(!x||typeof x!=="object")continue;const item=matchIncident(x,m,g);if(item)map.set(item.key,item);}
 return [...map.values()];
}
function scheduled(g){return /^(upcoming|scheduled|not_started|not started|ns)$/.test(eventText(field(g,["status","status_type","state"])).toLowerCase());}
async function matchDetails(rows){
 const all=new Map();for(const row of rows)if(row.goals)for(const m of validateWatch(row.watch))all.set(matchKey(m),m);
 const matches=[...all.values()];
 // Bound fan-out and rotate the starting point so a larger watch list gets a turn.
 const offset=matches.length>15?(Math.floor(Date.now()/20000)*15)%matches.length:0;
 const selected=matches.slice(offset).concat(matches.slice(0,offset)).slice(0,15);
 const map=new Map();
 for(let i=0;i<selected.length;i+=5)await Promise.allSettled(selected.slice(i,i+5).map(async m=>{
  const q=new URLSearchParams({sport:"football"});if(m.id)q.set("id",m.id);if(m.slug)q.set("slug",m.slug);
  const r=await fetch(SITE+"/api/live-detail?"+q,{signal:AbortSignal.timeout(6000)});if(!r.ok)return;
  const data=await r.json(),g=data.match||data.fixture||data.data?.match||data.data||data;
  if(!g||typeof g!=="object")return;
  const keys=fixtureKeys(g);
  if(m.id?!keys.includes(m.id):!keys.includes(m.slug)||normalize(g.home)!==normalize(m.home)||normalize(g.away)!==normalize(m.away))return;
  map.set(matchKey(m),g);
 }));
 return map;
}
function planMatch(m,previous,g,detail){
 const old=Array.isArray(previous)?{score:previous,events:null}:previous&&typeof previous==="object"?previous:{score:null,events:null};
 const status=fixtureStatus(g),isScheduled=scheduled(g),current=fixtureScore(g)||(isScheduled?[0,0]:null);
 const incidents=detail?matchEvents(detail,m):null;
 const seen=Array.isArray(old.events)?new Set(old.events):null,newEvents=incidents&&seen?incidents.filter(x=>!seen.has(x.key)):[];
 const latest=incidents?(seen?[...new Set([...seen,...incidents.map(x=>x.key)])]:incidents.map(x=>x.key)):isScheduled?[]:old.events;
 const next={score:current||old.score||null,events:Array.isArray(latest)?latest.slice(-300):null};
 const alerts=[];
 const matchStatus=status==="live"||status==="finished";
 if(matchStatus&&current&&Array.isArray(old.score)){
  const delta=current[0]+current[1]-old.score[0]-old.score[1];
  if(delta>0){
   const scorer=(newEvents||[]).filter(x=>x.kind==="goal"&&x.score&&x.score[0]===current[0]&&x.score[1]===current[1]).at(-1);
   alerts.push({title:"⚽ GOLO!",kind:"goal",minute:scorer?.minute||"",player:scorer?.player||"",team:scorer?.team||"",key:"score-"+current.join("-"),extra:delta>1?delta+" golos desde a última atualização":""});
  }
 }
 if(matchStatus)for(const x of newEvents||[])if(x.kind!=="goal")alerts.push(x);
 // Only a provider-confirmed VAR event gets a VAR label. Score corrections are not automatically attributed to VAR.
 if(matchStatus&&current&&Array.isArray(old.score)&&current[0]+current[1]<old.score[0]+old.score[1]&&!alerts.some(x=>x.kind==="cancelled"||x.kind==="var-cancelled"))alerts.push({title:"⚠️ Marcador corrigido",kind:"correction",key:"correction-"+current.join("-")});
 const home=eventText(g?.home)||m.home,away=eventText(g?.away)||m.away;
 const scoreline=current?home+" "+current[0]+" – "+current[1]+" "+away:home+" – "+away;
 const describe=x=>[x.title,x.minute,x.player||x.team,x.extra].filter(Boolean).join(" · ");
 const first=alerts[0],payload=first?{title:alerts.length===1?first.title:"🔔 "+alerts.length+" ocorrências no jogo",body:scoreline+"\n"+alerts.map(x=>alerts.length===1?[x.minute,x.player||x.team,x.extra].filter(Boolean).join(" · "):describe(x)).filter(Boolean).join("\n").slice(0,420),url:"/jogos#favoritos",tag:"match-"+matchKey(m)+"-"+(first.kind==="goal"||first.kind==="correction"?first.key:encodeURIComponent(first.key).slice(0,160))}:null;
 return {next,payload,finished:status==="finished"&&!!detail};
}
async function vipAllowed(userId){
 try{
 const [membership,ban]=await Promise.all([db.from("vip_members").select("user_id").eq("user_id",userId).maybeSingle(),db.rpc("is_user_vip_banned",{p_user_id:userId})]);
 if(membership.error||ban.error)return null;
 return !!membership.data&&ban.data===false;
 }catch{return null;}
}
async function processDevice(row,config,games,details,now){
 const scores={...row.scores},nextWatch=[],matches=validateWatch(row.watch);
 const results=await Promise.all(matches.map(async m=>{
  const key=matchKey(m),detail=details.get(key),fallback=m.id?games.get(m.id):games.get(m.slug),g=detail&&(fixtureScore(detail)||scheduled(detail))?detail:fallback||detail;
  if(!g||!row.goals)return {m,key,keep:true};
  const plan=planMatch(m,scores[key],g,detail);
  if(plan.payload){let result="retry";try{result=await send(row,config,plan.payload);}catch{}
   if(result==="expired")return {expired:true};
   if(result!=="sent")return {m,key,keep:true};
  }
  return {m,key,next:plan.next,keep:!plan.finished};
 }));
 if(results.some(x=>x.expired)){await db.from("sb_push_subscriptions").delete().eq("endpoint_hash",row.endpoint_hash);return;}
 for(const r of results){if(r.next)scores[r.key]=r.next;if(r.keep)nextWatch.push(r.m);}
 const allowedKeys=new Set(nextWatch.map(matchKey));for(const key of Object.keys(scores))if(!allowedKeys.has(key))delete scores[key];
 // Compare updated_at so an in-flight dispatch never overwrites a newer device preference change.
 checked(await db.from("sb_push_subscriptions").update({watch:nextWatch,scores,last_checked_at:now}).eq("endpoint_hash",row.endpoint_hash).eq("updated_at",row.updated_at));
}
// VIP delivery uses an independent lease: a slow fixture request cannot delay a new prediction.
async function dispatchVip(config){
 const now=new Date().toISOString(),lease=new Date(Date.now()+95000).toISOString();
 const claimed=checked(await db.from("sb_push_settings").update({vip_lease_until:lease}).eq("id",1).lt("vip_lease_until",now).select("id"));
 if(!claimed?.length)return {skipped:true};
 try{
  const latest=checked(await db.from("vip_predictions").select("created_at").lte("created_at",now).order("created_at",{ascending:false}).limit(1).maybeSingle())?.created_at;
  if(!latest)return {processed:0};
  const rows=checked(await db.from("sb_push_subscriptions").select("endpoint_hash,user_id,subscription,vip_seen_at").eq("vip",true).lt("vip_seen_at",latest).order("vip_seen_at",{ascending:true}).limit(25))||[];
  if(!rows.length)return {processed:0};
  const vipChecks=new Map();
  for(let i=0;i<rows.length;i+=5)await Promise.allSettled(rows.slice(i,i+5).map(async row=>{
   if(!vipChecks.has(row.user_id))vipChecks.set(row.user_id,vipAllowed(row.user_id));
   const allowed=await vipChecks.get(row.user_id);
   if(allowed===null)return;
   if(allowed){
    let result="retry";try{result=await send(row,config,{title:"SUPER BETS VIP",body:"Está disponível um novo prognóstico VIP.",url:"/#vip",tag:"vip-"+latest});}catch{}
    if(result==="expired"){await db.from("sb_push_subscriptions").delete().eq("endpoint_hash",row.endpoint_hash).eq("user_id",row.user_id);return;}
    if(result!=="sent")return;
   }
   // Only update the VIP cursor; game tracking and device preferences are independent.
   checked(await db.from("sb_push_subscriptions").update({vip_seen_at:latest}).eq("endpoint_hash",row.endpoint_hash).eq("user_id",row.user_id).eq("vip_seen_at",row.vip_seen_at));
  }));
  return {processed:rows.length};
 }finally{await db.from("sb_push_settings").update({vip_lease_until:new Date().toISOString()}).eq("id",1).eq("vip_lease_until",lease);}
}
async function dispatchGames(config){
 const now=new Date().toISOString(),lease=new Date(Date.now()+95000).toISOString();
 const claimed=checked(await db.from("sb_push_settings").update({lease_until:lease,last_tick_at:now}).eq("id",1).lt("lease_until",now).or("last_tick_at.is.null,last_tick_at.lt."+new Date(Date.now()-12000).toISOString()).select("id"));
 if(!claimed?.length)return {skipped:true};
 try{
  const rows=checked(await db.from("sb_push_subscriptions").select("*").eq("goals",true).neq("watch","[]").order("last_checked_at",{ascending:true,nullsFirst:true}).limit(25))||[];
  if(!rows.length)return {processed:0};
  const details=await matchDetails(rows);
  // Only use broad fixture lookups when a watched match has no usable detail.
  const missing=rows.some(row=>validateWatch(row.watch).some(m=>{const g=details.get(matchKey(m));return !g||(!fixtureScore(g)&&!scheduled(g));}));
  const games=missing?await fixtures():new Map();
  for(let i=0;i<rows.length;i+=5)await Promise.allSettled(rows.slice(i,i+5).map(row=>processDevice(row,config,games,details,now)));
  return {processed:rows.length};
 }finally{await db.from("sb_push_settings").update({lease_until:new Date().toISOString()}).eq("id",1).eq("lease_until",lease);}
}
async function dispatch(config,vipOnly){
 config=await ensureKeys(config);
 if(vipOnly)return json({ok:true,vip:await dispatchVip(config)});
 const [vip,games]=await Promise.allSettled([dispatchVip(config),dispatchGames(config)]);
 if(vip.status==="rejected"||games.status==="rejected")return json({error:"Uma parte do envio está temporariamente indisponível"},503);
 return json({ok:true,vip:vip.value,games:games.value});
}
async function handleRequest(req){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return json({error:"Método inválido"},405);
 try{
  if(!SERVICE||!DB_URL)return json({error:"Serviço indisponível"},503);
  const raw=await req.text();if(raw.length>16000)return json({error:"Pedido demasiado grande"},413);
  let body;try{body=JSON.parse(raw);}catch{return json({error:"Pedido inválido"},400);}
  if(body.action==="dispatch"){
   const config=await settings();if(!await validCron(req,config))return json({error:"Não autorizado"},401);
   return config.enabled?await dispatch(config,body.reason==="vip"):json({ok:true,paused:true});
  }
  const user=await authenticated(req);if(!user)return json({error:"Inicia sessão"},401);
  if(body.action==="unsubscribe")return await removeDevice(user,body);
  const config=await settings();const ready=config.enabled&&!!config.last_tick_at&&Date.now()-Date.parse(config.last_tick_at)<6*60000&&!!config.public_key&&!!config.private_key;
  if(body.action==="config")return json({ready,publicKey:ready?config.public_key:null});
  if(body.action==="subscribe")return ready?await registerDevice(user,body):json({error:"Serviço em configuração"},503);
  return json({error:"Ação inválida"},400);
 }catch{ return json({error:"Serviço de notificações temporariamente indisponível"},503); }
}
// Add the matching allowed origin only to this request's response.
// The Workers URL remains valid for existing installations and internal dispatch.
Deno.serve(async req=>{
 const origin=req.headers.get("origin");
 if(origin!==null&&!PUBLIC_ORIGINS.has(origin))return json({error:"Origem inválida"},403);
 const response=await handleRequest(req);
 if(origin!==null)response.headers.set("Access-Control-Allow-Origin",origin);
 return response;
});
