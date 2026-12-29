import fs from 'node:fs';import assert from 'node:assert/strict';
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/index.js','utf8')).toString('base64'));
const token='123456789:THIS_IS_A_FAKE_TEST_TOKEN_123456789',admin='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',bearer='Bearer '+ 'a'.repeat(40),rows=new Map(),calls=[];let authorized=true,sendFails=false,ambiguous=false,readIssue='';
const prediction={id:123,match:'A < B & C',league:'League',market:'Market',selection:'A & B',odds:1.75,status:'PENDING',created_at:'2026-12-29T01:00:00Z'};
const reply=(data,status=200)=>Response.json(data,{status});
globalThis.fetch=async (input,opts={})=>{
 const u=new URL(String(input)),method=opts.method||'GET',body=opts.body?JSON.parse(opts.body):Object.fromEntries(u.searchParams);
 if(u.host==='api.telegram.org'){
  assert(u.pathname.startsWith('/bot'+token+'/'));const endpoint=u.pathname.split('/').at(-1);calls.push({endpoint,body,method});
  if(endpoint==='getMe'&&readIssue==='get-network'&&method==='GET')throw Error('test network error containing '+token);
  if(endpoint==='getMe'&&readIssue==='deny')return reply({ok:false,description:'Forbidden'},403);
  if(endpoint==='getMe'&&readIssue==='format')return new Response('non-JSON '+token,{status:502});
  if(endpoint==='getMe')return reply({ok:true,result:{is_bot:true,username:'SuperBetsPT_bot',id:123456789}});
  if(endpoint==='getChatMember'){assert.equal(body.chat_id,'@SuperBetsPT');return reply({ok:true,result:{status:'administrator',can_post_messages:true,can_edit_messages:true}});}
  if(endpoint==='sendMessage'){if(ambiguous)throw Error('network dropped');if(sendFails)return reply({ok:false,description:'Bad Request'},400);return reply({ok:true,result:{message_id:77}});}
  if(endpoint==='editMessageText')return reply({ok:true,result:{message_id:77}});
  throw Error('unexpected Telegram method '+endpoint);
 }
 assert.equal(u.host,'zrjrkbpjmkqveeyosavn.supabase.co');assert.equal(opts.headers.Authorization,bearer);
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
console.log('PASS Telegram: server-side administrator authorization, fixed public channel and database data, connection, escaped content, duplicate protection, same-message result, no automatic retry after uncertain send.');
