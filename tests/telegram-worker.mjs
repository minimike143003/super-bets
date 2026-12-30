import fs from 'node:fs';import {createHmac,createHash,webcrypto} from 'node:crypto';import assert from 'node:assert/strict';
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/index.js','utf8')).toString('base64'));
let dbRedirect=false;
const token='123456789:THIS_IS_A_FAKE_TEST_TOKEN_123456789',admin='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',bearer='Bearer '+ 'a'.repeat(40),rows=new Map(),calls=[];let authorized=true,sendFails=false,ambiguous=false,readIssue='';
globalThis.crypto??=webcrypto;
const proof=createHmac('sha256',token).update('super-bets:scheduled-telegram:machine-v1').digest('hex'),proofHash=createHash('sha256').update(proof).digest('hex');
let machineRegistered=false;const jobs=new Map(),resultJobs=new Map();const resultProof='f'.repeat(64);let editFails='',resultFinishFails=false;let pinnedWelcome=null,pinFails=false,canChangeInfo=true;
const prediction={id:123,match:'A < B & C',league:'League',market:'Market',selection:'A & B',odds:1.75,status:'PENDING',created_at:'2026-12-29T01:00:00Z'};
const reply=(data,status=200)=>Response.json(data,{status});
globalThis.fetch=async (input,opts={})=>{
 const u=new URL(String(input)),method=opts.method||'GET',body=opts.body instanceof FormData?Object.fromEntries(opts.body):opts.body?JSON.parse(opts.body):Object.fromEntries(u.searchParams);
 if(u.host==='api.telegram.org'){
  assert(u.pathname.startsWith('/bot'+token+'/'));const endpoint=u.pathname.split('/').at(-1);calls.push({endpoint,body,method});
  if(endpoint==='getMe'&&readIssue==='get-network'&&method==='GET')throw Error('test network error containing '+token);
  if(endpoint==='getMe'&&readIssue==='deny')return reply({ok:false,description:'Forbidden'},403);
  if(endpoint==='getMe'&&readIssue==='format')return new Response('non-JSON '+token,{status:502});
  if(endpoint==='getMe')return reply({ok:true,result:{is_bot:true,username:'SuperBetsPT_bot',id:123456789}});
  if(endpoint==='getChatMember'){assert.equal(body.chat_id,'@SuperBetsPT');return reply({ok:true,result:{status:'administrator',can_post_messages:true,can_edit_messages:true,can_change_info:canChangeInfo}});}
  if(endpoint==='setChatPhoto'){assert.equal(body.chat_id,'@SuperBetsPT');assert.equal(body.photo.type,'image/png');return reply({ok:true,result:true});}
  if(endpoint==='editMessageMedia'){assert.equal(body.chat_id,'@SuperBetsPT');assert.equal(Number(body.message_id),pinnedWelcome.message_id);assert.equal(JSON.parse(body.media).media,'attach://photo');assert.deepEqual(JSON.parse(body.reply_markup),pinnedWelcome.reply_markup);assert.equal(body.photo.type,'image/jpeg');pinnedWelcome.caption=JSON.parse(body.media).caption;return reply({ok:true,result:{message_id:pinnedWelcome.message_id}});}
  if(endpoint==='getChat'){assert.equal(body.chat_id,'@SuperBetsPT');return reply({ok:true,result:{pinned_message:pinnedWelcome}});}
  if(endpoint==='pinChatMessage'){assert.equal(body.chat_id,'@SuperBetsPT');if(pinFails)return reply({ok:false,description:'Forbidden'},403);const last=calls.filter(x=>x.endpoint==='sendPhoto').at(-1);pinnedWelcome={message_id:body.message_id,caption:last.body.caption,photo:[{file_id:'photo'}],reply_markup:JSON.parse(last.body.reply_markup)};return reply({ok:true,result:true});}
  if(endpoint==='sendMessage'){if(ambiguous)throw Error('network dropped');if(sendFails)return reply({ok:false,description:'Bad Request'},400);return reply({ok:true,result:{message_id:77}});}
  if(endpoint==='editMessageText'||endpoint==='editMessageCaption'){if(editFails==='network')throw Error('network dropped');if(editFails==='denied')return reply({ok:false,description:'Forbidden'},403);if(editFails==='not-modified')return reply({ok:false,description:'Bad Request: message is not modified'},400);return reply({ok:true,result:{message_id:body.message_id}});}
  if(endpoint==='sendPhoto'){if(ambiguous)throw Error('network dropped');if(sendFails)return reply({ok:false,description:'Bad Request'},400);return reply({ok:true,result:{message_id:88}});}
 
  throw Error('unexpected Telegram method '+endpoint);
 }
 if(u.host==='img.thesports.com'){assert.match(u.pathname,/^\/football\/team\/[a-f0-9]{32}\.png$/);assert.equal(opts.redirect,'manual');return new Response(Uint8Array.from([137,80,78,71,13,10,26,10,...Array(20).fill(0)]),{headers:{'Content-Type':'image/png'}});}
 assert.equal(u.host,'zrjrkbpjmkqveeyosavn.supabase.co');assert.equal(opts.redirect,'manual','never forward database credentials across redirects');
 if(dbRedirect)return new Response(null,{status:302,headers:{Location:'https://untrusted.invalid/redirect'}});
 if(u.pathname==='/rest/v1/rpc/sb_admin_register_telegram_dispatch'){assert.equal(opts.headers.Authorization,bearer);assert.deepEqual(body,{p_hash:proofHash});machineRegistered=true;return reply(true);}
 if(u.pathname==='/rest/v1/rpc/sb_telegram_claim_scheduled'){assert.match(opts.headers.Authorization,/^Bearer eyJ/);assert.equal(body.p_proof,proof);const job=jobs.get(body.p_ticket);if(!machineRegistered||!job||job.claimed||rows.has(String(job.p.id)))return reply(null);job.claimed=true;rows.set(String(job.p.id),{prediction_id:job.p.id,state:'sending'});return reply(job.p);}
 if(u.pathname==='/rest/v1/rpc/sb_telegram_finish_scheduled'){assert.match(opts.headers.Authorization,/^Bearer eyJ/);assert.equal(body.p_proof,proof);const job=jobs.get(body.p_ticket);if(!job?.claimed||job.finished)return reply(false);job.finished=true;rows.set(String(job.p.id),{prediction_id:job.p.id,state:body.p_state,message_id:body.p_message_id,message_kind:body.p_kind,last_status:body.p_state==='posted'?job.p.status:null});return reply(true);}
 if(u.pathname==='/rest/v1/rpc/sb_telegram_claim_result'){assert.match(opts.headers.Authorization,/^Bearer eyJ/);const job=resultJobs.get(body.p_ticket);if(body.p_proof!==resultProof||!job||job.claimed||job.finished)return reply(null);const row=rows.get(String(job.p.id));if(!row||row.state!=='posted'||row.last_status===job.p.status)return reply(null);job.claimed=true;row.state='editing';return reply({...job.p,message_id:row.message_id,message_kind:row.message_kind});}
 if(u.pathname==='/rest/v1/rpc/sb_telegram_finish_result'){assert.match(opts.headers.Authorization,/^Bearer eyJ/);const job=resultJobs.get(body.p_ticket);if(body.p_proof!==resultProof||!job?.claimed||job.finished||resultFinishFails)return reply(false);job.finished=true;job.outcome=body.p_outcome;const row=rows.get(String(job.p.id));row.state='posted';if(body.p_outcome==='edited')row.last_status=job.p.status;else if(body.p_outcome==='unknown')row.last_status=null;return reply(true);}
 assert.equal(opts.headers.Authorization,bearer);
 if(u.pathname==='/auth/v1/user')return reply({id:admin});
 if(u.pathname==='/rest/v1/admin_users')return reply(authorized?[{user_id:admin}]:[]);
 if(u.pathname==='/rest/v1/predictions'){return reply([{...prediction,id:Number(u.searchParams.get('id').slice(3))}]);}
 if(u.pathname==='/rest/v1/sb_telegram_posts'){
  if(method==='POST'){let id=String(body.prediction_id);if(rows.has(id))return reply({},409);rows.set(id,{...body});return reply([rows.get(id)],201);}
  let id=u.searchParams.get('prediction_id').slice(3),row=rows.get(id);
  if(method==='GET')return reply(row?[row]:[]);
  if(method==='PATCH'){if(!row||row.state!==u.searchParams.get('state').slice(3))return reply([]);rows.set(id,{...row,...body});return reply([rows.get(id)]);}
 }
 throw Error('unexpected Supabase endpoint '+u.pathname);
};
const call=(path,body,options={})=>worker.fetch(new Request('https://test.invalid/api/telegram/'+path,{method:body?'POST':'GET',headers:{...(options.auth===false?{}:{Authorization:bearer}),...(body?{'Content-Type':'application/json'}:{}),...(options.origin?{Origin:options.origin}:{})},...(body?{body:JSON.stringify(body)}:{})}),options.env??{TELEGRAM_BOT_TOKEN:token},{});
let r=await call('status',null,{auth:false});assert.equal(r.status,401);assert.equal(calls.length,0);assert.match(r.headers.get('Cache-Control'),/no-store/);
authorized=false;r=await call('prediction',{id:123,action:'publish'});assert.equal(r.status,403);assert.equal(calls.length,0);authorized=true;
dbRedirect=true;r=await call('status');assert.equal(r.status,502);assert.equal(calls.length,0,'a redirect must stop before contacting Telegram');dbRedirect=false;
r=await call('status',null,{env:{}});assert.equal((await r.json()).connected,false);assert.equal(calls.length,0);
r=await call('status');assert.equal((await r.json()).connected,true);assert.equal(calls.length,2);assert.equal(calls[0].method,'GET');assert.equal(calls[1].method,'GET');
r=await call('prediction',{id:123,action:'publish'},{origin:'https://other.invalid'});assert.equal(r.status,403);assert.equal(calls.length,2);
r=await call('prediction',{id:123,action:'publish',chat_id:'@Wrong',text:'not trusted'});assert.equal(r.status,200);assert.equal((await r.json()).messageId,77);assert.equal(rows.get('123').state,'posted');const sent=calls.find(c=>c.endpoint==='sendMessage').body;assert.equal(sent.chat_id,'@SuperBetsPT');assert.match(sent.text,/A &lt; B &amp; C/);assert.match(sent.text,/1\.75/);assert(!sent.text.includes('not trusted'));assert(sent.reply_markup.inline_keyboard[0][0].url.endsWith('?prediction=123#predictions'));
r=await call('prediction',{id:123,action:'publish'});assert.equal((await r.json()).unchanged,true);assert.equal(calls.filter(c=>c.endpoint==='sendMessage').length,1);
prediction.status='LOST';r=await call('prediction',{id:123,action:'sync'});assert.equal(r.status,200);assert.equal(rows.get('123').last_status,'LOST');const edit=calls.find(c=>c.endpoint==='editMessageText').body;assert.equal(edit.message_id,77);assert.match(edit.text,/Perdida/);
r=await call('prediction',{id:124,action:'sync'});assert.equal((await r.json()).skipped,true);assert.equal(calls.filter(c=>c.endpoint==='sendMessage').length,1);
sendFails=true;r=await call('prediction',{id:125,action:'publish'});assert.equal(r.status,502);assert.equal(rows.get('125').state,'failed');sendFails=false;ambiguous=true;r=await call('prediction',{id:126,action:'publish'});assert.equal(r.status,502);assert.equal(rows.get('126').state,'uncertain');const sendCount=calls.filter(c=>c.endpoint==='sendMessage').length;r=await call('prediction',{id:126,action:'publish'});assert.equal(r.status,409);assert.equal(calls.filter(c=>c.endpoint==='sendMessage').length,sendCount);
assert(!JSON.stringify(await r.json()).includes(token));
readIssue='get-network';let offset=calls.length;r=await call('status');assert.equal((await r.json()).connected,true);assert.deepEqual(calls.slice(offset).map(c=>c.method),['GET','POST','GET']);
readIssue='deny';offset=calls.length;r=await call('status');let failed=await r.json();assert.equal(failed.reason,'rights');assert.equal(failed.stage,'bot');assert.equal(calls.length,offset+1);
readIssue='format';offset=calls.length;r=await call('status');failed=await r.json();assert.equal(failed.reason,'format');assert.equal(failed.httpStatus,502);assert(!JSON.stringify(failed).includes(token));assert.equal(calls.length,offset+1);readIssue='';
const cache=new Map();globalThis.caches={default:{async match(key){return cache.get(key.url)?.clone()},async put(key,val){cache.set(key.url,val.clone())}}};
const before=calls.length;r=await call('health',null,{auth:false});assert.deepEqual(await r.json(),{connected:true,transport:'ok'});assert.equal(calls.length,before+2);r=await call('health?bypass=1',null,{auth:false});assert.deepEqual(await r.json(),{connected:true,transport:'ok'});assert.equal(calls.length,before+2);
// Structural JPEG fixture: SOF dimensions are 1080 × 800.
const jpg=Buffer.from([255,216,255,192,0,17,8,3,32,4,56,3,1,17,0,2,17,0,3,17,0,255,218,0,8,1,1,0,0,63,0,0,255,217]);
const card='data:image/jpeg;base64,'+jpg.toString('base64');
ambiguous=false;prediction.status='PENDING';
const photoCount=()=>calls.filter(c=>c.endpoint==='sendPhoto').length;
r=await call('prediction',{id:127,action:'publish',card:'data:image/jpeg;base64,ZWZnaA=='});assert.equal(r.status,422);assert.equal(photoCount(),0);assert(!rows.has('127'));
r=await call('prediction',{id:127,action:'publish',card,chat_id:'@Wrong',caption:'not trusted'});assert.equal(r.status,200);assert.equal((await r.json()).kind,'photo');assert.equal(rows.get('127').message_kind,'photo');assert.equal(photoCount(),1);
const photo=calls.find(c=>c.endpoint==='sendPhoto').body;assert(photo.photo instanceof Blob);assert.equal(photo.photo.type,'image/jpeg');assert.deepEqual(Buffer.from(await photo.photo.arrayBuffer()),jpg);assert.equal(photo.chat_id,'@SuperBetsPT');assert.match(photo.caption,/A &lt; B &amp; C/);assert.match(photo.caption,/1\.75/);assert(!photo.caption.includes('not trusted'));assert(JSON.parse(photo.reply_markup).inline_keyboard[0][0].url.endsWith('?prediction=127#predictions'));
r=await call('prediction',{id:127,action:'publish',card});assert.equal((await r.json()).unchanged,true);assert.equal(photoCount(),1);
prediction.status='WON';r=await call('prediction',{id:127,action:'sync'});assert.equal(r.status,200);assert.equal(rows.get('127').last_status,'WON');const caption=calls.find(c=>c.endpoint==='editMessageCaption').body;assert.equal(caption.message_id,88);assert.match(caption.caption,/Ganha/);assert.equal(calls.filter(c=>c.endpoint==='editMessageText').length,1);
ambiguous=true;r=await call('prediction',{id:128,action:'publish',card});assert.equal(r.status,502);assert.equal(rows.get('128').state,'uncertain');r=await call('prediction',{id:128,action:'publish',card});assert.equal(r.status,409);assert.equal(photoCount(),2);
const crest='crest?path='+encodeURIComponent('football/team/'+'a'.repeat(32)+'.png');
r=await call(crest,null,{auth:false});assert.equal(r.status,401);
r=await call('crest?path=https://evil.invalid/anything');assert.equal(r.status,400);
r=await call(crest);assert.equal(r.status,200);assert.equal(r.headers.get('Content-Type'),'image/png');assert.equal((await r.arrayBuffer()).byteLength,28);
console.log('PASS Telegram: server-side administrator authorization, fixed public channel and database data, connection, escaped content, duplicate protection, same-message result, no automatic retry after uncertain send, JPEG upload, edit captions, restricted crest fetch.');

// The automatic endpoint requires single-use tickets and a bot-derived proof.
const autoCall=(ticket,extra={})=>worker.fetch(new Request('https://test.invalid/api/telegram/scheduled-dispatch',{method:'POST',headers:{'x-sb-schedule-ticket':ticket,...extra},body:JSON.stringify({chat_id:'@Wrong',text:'not trusted'})}),{TELEGRAM_BOT_TOKEN:token},{});
const ticket1='1'.repeat(64),ticket2='2'.repeat(64),ticket3='3'.repeat(64),ticket4='4'.repeat(64),ticket5='5'.repeat(64);
r=await call('scheduled-setup',{}, {auth:false});assert.equal(r.status,401);assert.equal(machineRegistered,false);
authorized=false;r=await call('scheduled-setup',{});assert.equal(r.status,403);assert.equal(machineRegistered,false);authorized=true;
r=await call('scheduled-setup',{});assert.deepEqual(await r.json(),{ok:true});assert(machineRegistered);
jobs.set(ticket1,{p:{...prediction,id:201,status:'PENDING',card}});ambiguous=false;let messages=calls.length;
r=await autoCall('bad');assert.equal(r.status,401);assert.equal(calls.length,messages);
r=await autoCall(ticket1,{Origin:'https://test.invalid'});assert.equal(r.status,403);assert.equal(calls.length,messages);
r=await autoCall(ticket1);assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,state:'posted',kind:'photo'});assert.equal(rows.get('201').state,'posted');assert.equal(rows.get('201').message_id,88);assert.equal(calls.at(-1).body.chat_id,'@SuperBetsPT');assert(!calls.at(-1).body.caption.includes('not trusted'));messages=calls.length;
r=await autoCall(ticket1);assert.equal(r.status,401);assert.equal(calls.length,messages);
prediction.status='PENDING';r=await call('prediction',{id:201,action:'publish'});assert.equal((await r.json()).unchanged,true);assert.equal(calls.length,messages);
jobs.set(ticket2,{p:{...prediction,id:202,status:'PENDING',card:'broken'}});r=await autoCall(ticket2);assert.equal(r.status,200);assert.equal((await r.json()).kind,'text');assert.equal(rows.get('202').state,'posted');
jobs.set(ticket3,{p:{...prediction,id:203,status:'PENDING'}});ambiguous=true;r=await autoCall(ticket3);assert.equal(r.status,502);assert.equal(rows.get('203').state,'uncertain');messages=calls.length;r=await autoCall(ticket3);assert.equal(r.status,401);assert.equal(calls.length,messages);ambiguous=false;
jobs.set(ticket4,{p:{...prediction,id:204,status:'PENDING'}});readIssue='deny';r=await autoCall(ticket4);assert.equal(r.status,503);assert.equal(rows.get('204').state,'failed');readIssue='';
jobs.set(ticket5,{p:{...prediction,id:205,status:'PENDING'}});rows.set('205',{state:'posted',message_id:123,last_status:'PENDING'});messages=calls.length;r=await autoCall(ticket5);assert.equal(r.status,401);assert.equal(calls.length,messages);
console.log('PASS automatic Telegram: authenticated setup, machine proof, one-time ticket, fixed destination, scheduled JPEG + text fallback, manual/automatic registry dedup, uncertain send never retried, bot refusal reported.');

Object.assign(prediction,{prediction_mode:'LIVE',live_moment:'65′ <teste>',live_home_score:0,live_away_score:1,status:'PENDING'});
r=await call('prediction',{id:301,action:'publish'});assert.equal(r.status,200);assert.match(calls.at(-1).body.text,/Ao vivo · 65′ &lt;teste&gt; · 0–1 na publicação/);
r=await call('prediction',{id:302,action:'publish',card});assert.equal(r.status,200);assert.match(calls.at(-1).body.caption,/Ao vivo · 65′ &lt;teste&gt; · 0–1 na publicação/);
prediction.status='WON';r=await call('prediction',{id:302,action:'sync'});assert.equal(r.status,200);assert.match(calls.at(-1).body.caption,/Ao vivo.*0–1 na publicação/);assert.match(calls.at(-1).body.caption,/Ganha/);console.log('PASS live Telegram: text, photo and result sync preserve publication snapshot.');

// The pinned welcome post accepts no destination, caption, URL or media from the client.
const welcomeImage=fs.readFileSync('pwa/telegram-welcome-champagne-v1.jpg');const welcomeEnv={TELEGRAM_BOT_TOKEN:token,ASSETS:{fetch:async req=>{assert.equal(new URL(req.url).pathname,'/pwa/telegram-welcome-champagne-v1.jpg');return new Response(welcomeImage,{headers:{'Content-Type':'image/jpeg'}});}}};
const welcomeCall=(body,authenticated=true)=>worker.fetch(new Request('https://test.invalid/api/telegram/welcome',{method:'POST',headers:{'Content-Type':'application/json',...(authenticated?{Authorization:bearer}:{})},body:JSON.stringify(body)}),welcomeEnv,{});
let welcomeCount=calls.length;r=await welcomeCall({action:'publish_and_pin'},false);assert.equal(r.status,401);assert.equal(calls.length,welcomeCount);authorized=false;r=await welcomeCall({action:'publish_and_pin'});assert.equal(r.status,403);assert.equal(calls.length,welcomeCount);authorized=true;r=await welcomeCall({action:'send'});assert.equal(r.status,400);assert.equal(calls.length,welcomeCount);
r=await welcomeCall({action:'publish_and_pin',chat_id:'@Wrong',caption:'not trusted',url:'https://fake.invalid'});assert.equal(r.status,200);assert.equal((await r.json()).pinned,true);const welcomePost=calls.findLast(x=>x.endpoint==='sendPhoto');assert.equal(welcomePost.body.chat_id,'@SuperBetsPT');assert.match(welcomePost.body.caption,/SUPER BETS — Canal oficial/);assert(!welcomePost.body.caption.includes('not trusted'));assert.deepEqual(JSON.parse(welcomePost.body.reply_markup),{inline_keyboard:[[{text:'🚀 ABRIR SUPER BETS',url:'https://super-bets.minimike143003.workers.dev/#home'}]]});assert.equal(calls.at(-1).endpoint,'pinChatMessage');assert.equal(calls.at(-1).body.message_id,88);assert.equal(welcomePost.body.disable_notification,'true');
welcomeCount=calls.filter(x=>x.endpoint==='sendPhoto').length;r=await welcomeCall({action:'publish_and_pin'});assert.equal((await r.json()).unchanged,true);assert.equal(calls.filter(x=>x.endpoint==='sendPhoto').length,welcomeCount);
pinnedWelcome={...pinnedWelcome,caption:pinnedWelcome.caption.replace('🤍','💜')};r=await welcomeCall({action:'publish_and_pin'});assert.equal((await r.json()).unchanged,true);assert.equal(calls.filter(x=>x.endpoint==='sendPhoto').length,welcomeCount);
let mediaOffset=calls.length;r=await welcomeCall({action:'refresh_pinned'});assert.equal(r.status,200);assert.equal((await r.json()).messageId,88);assert.equal(calls.at(-1).endpoint,'editMessageMedia');assert(pinnedWelcome.caption.startsWith('🤍'));assert(!calls.slice(mediaOffset).some(x=>['sendPhoto','pinChatMessage'].includes(x.endpoint)));
pinnedWelcome={message_id:42,caption:'Outra mensagem'};mediaOffset=calls.length;r=await welcomeCall({action:'refresh_pinned'});assert.equal(r.status,409);assert(!calls.slice(mediaOffset).some(x=>['sendPhoto','pinChatMessage','editMessageMedia'].includes(x.endpoint)));
pinnedWelcome=null;pinFails=true;r=await welcomeCall({action:'publish_and_pin'});const partial=await r.json();assert.equal(partial.pinned,false);assert.equal(partial.messageId,88);assert.equal(partial.url,'https://t.me/SuperBetsPT/88');pinFails=false;ambiguous=true;const pinCount=calls.filter(x=>x.endpoint==='pinChatMessage').length;r=await welcomeCall({action:'publish_and_pin'});assert.equal(r.status,502);assert.equal((await r.json()).uncertain,true);assert.equal(calls.filter(x=>x.endpoint==='pinChatMessage').length,pinCount);ambiguous=false;
console.log('PASS pinned welcome: admin-only, immutable destination and button, original photo, pin, duplicate check, partial delivery and no retries.');

// Result-only dispatch: edit the original private registry ID, never send a new
// message or use client content. The actual calls below are mocked.
const resultCall=(ticket,proof=resultProof,extra={})=>worker.fetch(new Request('https://test.invalid/api/telegram/result-dispatch',{method:'POST',headers:{'x-sb-result-ticket':ticket,'x-sb-result-proof':proof,...extra},body:JSON.stringify({chat_id:'@Wrong',message_id:9999,text:'not trusted',status:'WON'})}),{TELEGRAM_BOT_TOKEN:token},{});
const t=(n)=>n.toString(16).padStart(64,'0');
const resultP={...prediction,id:401,status:'WON',auto_result_at:'2026-12-30T00:00:00Z',auto_result_observation:{h:2,a:1,result:'WON'}};
rows.set('401',{prediction_id:401,state:'posted',message_id:801,message_kind:'photo',last_status:'PENDING'});
resultJobs.set(t(1),{p:resultP});let editCount=calls.length;
r=await resultCall('bad');assert.equal(r.status,401);r=await resultCall(t(1),'b'.repeat(64));assert.equal(r.status,401);r=await resultCall(t(1),resultProof,{Origin:'https://test.invalid'});assert.equal(r.status,403);assert.equal(calls.length,editCount);
r=await resultCall(t(1));assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,state:'edited',kind:'photo'});assert.equal(calls.length,editCount+1);let actual=calls.at(-1);assert.equal(actual.endpoint,'editMessageCaption');assert.equal(actual.body.chat_id,'@SuperBetsPT');assert.equal(actual.body.message_id,801);assert.match(actual.body.caption,/Ganha/);assert.match(actual.body.caption,/Resultado final .*2–1/);assert.match(actual.body.caption,/0–1 na publicação/);assert(!actual.body.caption.includes('not trusted'));assert.equal(rows.get('401').last_status,'WON');editCount=calls.length;
r=await resultCall(t(1));assert.equal(r.status,401);assert.equal(calls.length,editCount);
rows.set('402',{prediction_id:402,state:'posted',message_id:802,message_kind:'text',last_status:'PENDING'});resultJobs.set(t(2),{p:{...resultP,id:402,status:'LOST',auto_result_observation:null}});r=await resultCall(t(2));assert.equal(r.status,200);actual=calls.at(-1);assert.equal(actual.endpoint,'editMessageText');assert.equal(actual.body.message_id,802);assert.match(actual.body.text,/Perdida/);assert(!actual.body.text.includes('Resultado final (90 min):'));
resultJobs.set(t(3),{p:{...resultP,id:999}});editCount=calls.length;r=await resultCall(t(3));assert.equal(r.status,401);assert.equal(calls.length,editCount);
rows.set('403',{prediction_id:403,state:'posted',message_id:803,message_kind:'text',last_status:'PENDING'});resultJobs.set(t(4),{p:{...resultP,id:403}});editFails='network';r=await resultCall(t(4));assert.equal(r.status,502);assert.equal(resultJobs.get(t(4)).outcome,'unknown');assert.equal(rows.get('403').last_status,null);assert.equal(rows.get('403').state,'posted');assert(!JSON.stringify(await r.json()).includes(resultProof));
resultJobs.set(t(5),{p:{...resultP,id:403}});editFails='not-modified';r=await resultCall(t(5));assert.equal(r.status,200);assert.equal(calls.at(-1).body.message_id,803);assert.equal(rows.get('403').last_status,'WON');editFails='';
resultJobs.set(t(6),{p:{...resultP,id:403,status:'LOST'}});editFails='denied';r=await resultCall(t(6));assert.equal(r.status,502);assert.equal(resultJobs.get(t(6)).outcome,'failed');assert.equal(rows.get('403').last_status,'WON');editFails='';
assert(calls.slice(editCount).every(c=>['editMessageText','editMessageCaption'].includes(c.endpoint)));
console.log('PASS automatic result reconciliation: private proof, one-use ticket, exact existing text/photo message, confirmed final score, manual corrections, no post creation, uncertain edit retries are idempotent.');

// Rebranding uses only the official logo, keeps posts intact and checks the bot's actual permissions.
const logoImage=fs.readFileSync('pwa/champagne-icon-512.png');
const brandEnv={TELEGRAM_BOT_TOKEN:token,ASSETS:{fetch:async req=>{assert.equal(new URL(req.url).pathname,'/pwa/champagne-icon-512.png');return new Response(logoImage,{headers:{'Content-Type':'image/png'}});}}};
const brandCall=(body,options={})=>call('brand',body,{env:brandEnv,...options});
let brandOffset=calls.length;
r=await brandCall({action:'set_channel_photo'},{auth:false});assert.equal(r.status,401);assert.equal(calls.length,brandOffset);
authorized=false;r=await brandCall({action:'set_channel_photo'});assert.equal(r.status,403);assert.equal(calls.length,brandOffset);authorized=true;
r=await brandCall({action:'set_channel_photo'},{origin:'https://other.invalid'});assert.equal(r.status,403);assert.equal(calls.length,brandOffset);
r=await brandCall({action:'other'});assert.equal(r.status,400);assert.equal(calls.length,brandOffset);
canChangeInfo=false;r=await brandCall({action:'set_channel_photo'});assert.equal(r.status,403);assert.equal(calls.length,brandOffset+2);
canChangeInfo=true;brandOffset=calls.length;r=await brandCall({action:'set_channel_photo',chat_id:'@Wrong',photo:'https://fake.invalid'});assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,channel:'@SuperBetsPT'});assert.deepEqual(calls.slice(brandOffset).map(x=>x.endpoint),['getMe','getChatMember','setChatPhoto']);assert.deepEqual(Buffer.from(await calls.at(-1).body.photo.arrayBuffer()),logoImage);
console.log('PASS Telegram brand: fixed channel and PNG, admin authorization, cross-origin rejection, bot rights, no message changes.');

// Unusually long snapshot data cannot overflow a Telegram photo caption.
Object.assign(prediction,{prediction_mode:'LIVE',live_moment:'x'.repeat(350),live_home_score:1,live_away_score:2,match:'A'.repeat(350),league:'L'.repeat(350),market:'M'.repeat(350),selection:'S'.repeat(350),status:'PENDING'});ambiguous=false;
r=await call('prediction',{id:501,action:'publish',card});assert.equal(r.status,200);const longCaption=calls.at(-1).body.caption;assert(longCaption.replace(/<[^>]+>/g,'').length<=1024);assert.match(longCaption,/18\+/);assert.match(longCaption,/1–2 na publicação/);
console.log('PASS overlong Telegram snapshot stays inside photo caption limit; database requests reject redirects.');
