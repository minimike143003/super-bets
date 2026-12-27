// @ts-nocheck
// SUPER BETS — authenticated web push, service-role-only storage and private cron.
// Deploy with verify_jwt=false: each action is explicitly authenticated below.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import webpush from "npm:web-push@3.6.7";
const SITE="https://super-bets.minimike143003.workers.dev";
const DB_URL=Deno.env.get("SUPABASE_URL")||"";
const SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const db=createClient(DB_URL,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});
const cors={"Access-Control-Allow-Origin":SITE,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json"}});
const text=(v,max=100)=>typeof v==="string"?v.slice(0,max):"";
const safeId=(v,max)=>typeof v==="string"&&v.length<=max&&/^[A-Za-z0-9_-]+$/.test(v)?v:"";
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
 const old=checked(await db.from("sb_push_subscriptions").select("user_id").eq("endpoint_hash",hash).maybeSingle());
 // A different account on the same handset must explicitly subscribe again; never transfer private endpoints.
 if(old&&old.user_id!==user.id)return json({error:"Volta a autorizar neste dispositivo"},409);
 const values={subscription,watch,...prefs,updated_at:new Date().toISOString()};
 if(old){checked(await db.from("sb_push_subscriptions").update(values).eq("endpoint_hash",hash).eq("user_id",user.id));}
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
async function vipAllowed(userId){
 try{
 const [membership,ban]=await Promise.all([db.from("vip_members").select("user_id").eq("user_id",userId).maybeSingle(),db.rpc("is_user_vip_banned",{p_user_id:userId})]);
 if(membership.error||ban.error)return null;
 return !!membership.data&&ban.data===false;
 }catch{return null;}
}
async function processDevice(row,config,games,latest,now,vipChecks){
 const scores={...row.scores},nextWatch=[],goals=[];
 for(const m of validateWatch(row.watch)){
  const key=matchKey(m),g=m.id?games.get(m.id):games.get(m.slug),current=g&&fixtureScore(g),previous=scores[key];
  if(current&&row.goals&&Array.isArray(previous)&&current[0]+current[1]>previous[0]+previous[1])goals.push({key,previous,current,m,g});
  if(current)scores[key]=current;
  if(!g||fixtureStatus(g)!=="finished")nextWatch.push(m);
 }
 if(goals.length){
  const first=goals[0],name=(v,f)=>typeof v==="string"?text(v):text(f);
  const home=name(field(first.g,["home","home_name","home_team"]),first.m.home),away=name(field(first.g,["away","away_name","away_team"]),first.m.away);
  const message=home+" "+first.current[0]+" – "+first.current[1]+" "+away+(goals.length>1?" · +"+(goals.length-1)+" jogos":"");
  let result="retry";try{result=await send(row,config,{title:"⚽ Atualização do marcador",body:message,url:"/jogos#favoritos",tag:"goal-"+first.key+"-"+first.current.join("-")});}catch{}
  if(result==="expired"){await db.from("sb_push_subscriptions").delete().eq("endpoint_hash",row.endpoint_hash);return;}
  if(result!=="sent"){for(const goal of goals){scores[goal.key]=goal.previous;if(!nextWatch.some(m=>matchKey(m)===goal.key))nextWatch.push(goal.m);}}
 }
 let seen=row.vip_seen_at;
 if(row.vip&&latest&&Date.parse(latest)>Date.parse(seen)){
  if(!vipChecks.has(row.user_id))vipChecks.set(row.user_id,vipAllowed(row.user_id));
  const allowed=await vipChecks.get(row.user_id);
  if(allowed===true){
   let result="retry";try{result=await send(row,config,{title:"SUPER BETS VIP",body:"Está disponível um novo prognóstico VIP.",url:"/#vip",tag:"vip-"+latest});}catch{}
   if(result==="expired"){await db.from("sb_push_subscriptions").delete().eq("endpoint_hash",row.endpoint_hash);return;}
   if(result==="sent")seen=latest;
  }else if(allowed===false)seen=latest;
 }else if(!row.vip&&latest)seen=latest;
 const allowedKeys=new Set(nextWatch.map(matchKey));for(const key of Object.keys(scores))if(!allowedKeys.has(key))delete scores[key];
 // Compare updated_at so an in-flight dispatch never overwrites a newer device preference change.
 checked(await db.from("sb_push_subscriptions").update({watch:nextWatch,scores,vip_seen_at:seen,last_checked_at:now}).eq("endpoint_hash",row.endpoint_hash).eq("updated_at",row.updated_at));
}
async function dispatch(config){
 const now=new Date().toISOString(),lease=new Date(Date.now()+95000).toISOString();
 const claimed=checked(await db.from("sb_push_settings").update({lease_until:lease,last_tick_at:now}).eq("id",1).lt("lease_until",now).or("last_tick_at.is.null,last_tick_at.lt."+new Date(Date.now()-60000).toISOString()).select("id"));
 if(!claimed?.length)return json({ok:true,skipped:true});
 try{
  config=await ensureKeys(config);
  const rows=checked(await db.from("sb_push_subscriptions").select("*").order("last_checked_at",{ascending:true,nullsFirst:true}).limit(25))||[];
  if(!rows.length)return json({ok:true,processed:0});
  const latestResult=await db.from("vip_predictions").select("created_at").lte("created_at",now).order("created_at",{ascending:false}).limit(1).maybeSingle();
  const latest=latestResult.error?null:latestResult.data?.created_at;
  const games=rows.some(r=>r.goals&&r.watch?.length)?await fixtures():new Map();
  const vipChecks=new Map();
  for(let i=0;i<rows.length;i+=5)await Promise.allSettled(rows.slice(i,i+5).map(row=>processDevice(row,config,games,latest,now,vipChecks)));
  return json({ok:true,processed:rows.length});
 }finally{await db.from("sb_push_settings").update({lease_until:new Date().toISOString()}).eq("id",1).eq("lease_until",lease);}
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return json({error:"Método inválido"},405);
 if(req.headers.get("origin")&&req.headers.get("origin")!==SITE)return json({error:"Origem inválida"},403);
 try{
  if(!SERVICE||!DB_URL)return json({error:"Serviço indisponível"},503);
  const raw=await req.text();if(raw.length>16000)return json({error:"Pedido demasiado grande"},413);
  let body;try{body=JSON.parse(raw);}catch{return json({error:"Pedido inválido"},400);}
  if(body.action==="dispatch"){
   const config=await settings();if(!await validCron(req,config))return json({error:"Não autorizado"},401);
   return config.enabled?await dispatch(config):json({ok:true,paused:true});
  }
  const user=await authenticated(req);if(!user)return json({error:"Inicia sessão"},401);
  if(body.action==="unsubscribe")return await removeDevice(user,body);
  const config=await settings();const ready=config.enabled&&!!config.last_tick_at&&Date.now()-Date.parse(config.last_tick_at)<6*60000&&!!config.public_key&&!!config.private_key;
  if(body.action==="config")return json({ready,publicKey:ready?config.public_key:null});
  if(body.action==="subscribe")return ready?await registerDevice(user,body):json({error:"Serviço em configuração"},503);
  return json({error:"Ação inválida"},400);
 }catch{ return json({error:"Serviço de notificações temporariamente indisponível"},503); }
});
