/* SUPER BETS — private administration. No public-shell changes.
   All mutations use existing Supabase RLS and authenticated Telegram routes. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const say=(id,value)=>{$(id).textContent=value??''};
const node=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
const status=p=>String(p?.status||'').toUpperCase();
const labels={PENDING:'Pendente',WON:'Ganha',LOST:'Perdida'};
const views={overview:'Visão geral',publish:'Publicar',results:'Resultados',telegram:'Telegram',system:'Sistema'};
const channel='https://t.me/SuperBetsPT',PAGE=20;
const number=new Intl.NumberFormat('pt-PT'),percentage=new Intl.NumberFormat('pt-PT',{maximumFractionDigits:1}),euro=new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'});
const fmtDate=v=>{const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit',year:'numeric'}):'—'};
const clock=()=>new Date().toLocaleTimeString('pt-PT',{timeZone:'Europe/Lisbon',hour:'2-digit',minute:'2-digit'});
const normalize=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const includesQuery=(p,q)=>normalize([p.match,p.league,p.selection,p.market].join(' ')).includes(normalize(q));
function classify(p,row){if(!row)return 'missing';if(row.state==='posted')return row.last_status===status(p)?'posted':'sync';if(row.state==='failed')return 'failed';return 'attention';}
function metrics(predictions,registry){
 const s={total:predictions.length,pending:0,won:0,lost:0,unknown:0,posted:0,sync:0,missing:0,attention:0};
 for(const p of predictions){const st=status(p);if(st==='WON')s.won++;else if(st==='LOST')s.lost++;else if(st==='PENDING')s.pending++;else s.unknown++;
  if(registry){const c=classify(p,registry.get(String(p.id)));if(c==='posted'||c==='sync')s.posted++;if(c==='sync')s.sync++;if(c==='missing')s.missing++;if(c==='failed'||c==='attention')s.attention++;}
 }s.settled=s.won+s.lost;s.accuracy=s.settled?s.won/s.settled*100:null;return s;
}
function matchesTg(p,row,filter){const c=classify(p,row);return filter==='all'||filter==='posted'&&(c==='posted'||c==='sync')||filter==='sync'&&c==='sync'||filter==='missing'&&c==='missing'||filter==='attention'&&(c==='failed'||c==='attention');}
const identity=()=>({predictions:[],registry:null,loaded:false,problem:'',registryProblem:'',page:{results:1,telegram:1},view:'overview'});
let state=identity(),db=null,epoch=0,active=false,loading=null,busy=false,checkJob=null,systemBusy=false,previewTimer=null,previewVersion=0;
const drafts=new Map();
function feedback(msg){say('globalMessage',msg);$('globalMessage').hidden=!msg}
function service(name,tone,value,detail){$('system'+name+'Dot').className='service-dot'+(tone?' '+tone:'');say('system'+name+'State',value);say('system'+name+'Detail',detail);}
function setConnection(tone,heading,detail){for(const id of ['overviewTelegramDot','telegramDot'])$(id).className='service-dot'+(tone?' '+tone:'');say('overviewTelegramStatus',heading);say('overviewTelegramDetail',detail);say('telegramConnection',detail);service('Tg',tone,tone==='ok'?'Ligado':tone==='warn'?'A verificar':tone==='error'?'Indisponível':'—',detail);}
function resetPrivate(){state=identity();drafts.clear();feedback('');clearTimeout(previewTimer);previewVersion++;for(const id of ['team','league','market','selection','odds','resultSearch','telegramSearch'])$(id).value='';$('telegramOptIn').checked=false;$('telegramFormat').value='photo';$('telegramHistoryFormat').value='photo';$('resultFilter').value='all';$('telegramFilter').value='all';$('telegramPreviewDetails').open=false;say('message','');say('lastUpdated','Dados por carregar');setConnection('','Por verificar','Estado do bot por verificar');for(const n of ['Db','Live','News'])service(n,'','—','Por verificar');say('systemCheckedAt','Por verificar');$('systemCheck').disabled=false;$('telegramCheck').disabled=false;render();}
function switchView(name,filter){if(!Object.hasOwn(views,name))return;state.view=name;if(filter){$('resultFilter').value=filter;state.page.results=1;}
 for(const n of Object.keys(views))$('view-'+n).hidden=n!==name;
 for(const b of document.querySelectorAll('#adminNav button')){const on=b.dataset.view===name;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 say('breadcrumb',views[name]);render();if(name==='publish')preview();window.scrollTo({top:0,behavior:'instant'});
}
async function verifyAdmin(){const {data:{user}={},error}=await db.auth.getUser();if(error||!user)throw Error('Sessão expirada. Entra novamente.');const check=await db.from('admin_users').select('user_id').eq('user_id',user.id).maybeSingle();if(check.error||!check.data)throw Error('Esta conta não tem permissões de administrador.');return user;}
function showAdmin(){epoch++;active=true;resetPrivate();$('loginCard').hidden=true;$('adminPanel').hidden=false;switchView('overview');loadData();checkTelegram();}
function showLogin(){epoch++;active=false;loading=null;checkJob=null;systemBusy=false;busy=false;$('adminPanel').hidden=true;$('loginCard').hidden=false;$('password').value='';resetPrivate();setBusy(false);}
function setBusy(on){busy=on;for(const id of ['refreshButton','logoutButton','mobileLogout','publishButton'])$(id).disabled=on;render();}
async function allRows(table,fields,order,ascending){let output=[];const size=500;for(let i=0;i<20;i++){const res=await db.from(table).select(fields).order(order,{ascending}).range(i*size,(i+1)*size-1);if(res.error)throw res.error;if(!Array.isArray(res.data))throw Error('Resposta da base de dados inválida.');output.push(...res.data);if(res.data.length<size)return output;}throw Error('Histórico demasiado extenso para carregar nesta versão.');}
async function loadData({duringMutation=false}={}){
 if(!active||busy&&!duringMutation)return;if(loading)return loading;
 const ticket=epoch;$('refreshButton').disabled=true;$('publishButton').disabled=true;const job=(async()=>{
  try{await verifyAdmin();const [pred,tg]=await Promise.allSettled([allRows('predictions','id,match,league,market,selection,odds,stake_eur,status,created_at,event_date','id',false),allRows('sb_telegram_posts','prediction_id,state,message_id,last_status,message_kind,updated_at','prediction_id',true)]);if(ticket!==epoch||!active)return;
   if(pred.status==='rejected')throw pred.reason;state.predictions=pred.value.slice().sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0)||Number(b.id)-Number(a.id));state.loaded=true;state.problem='';
   state.registry=tg.status==='fulfilled'?new Map(tg.value.map(r=>[String(r.prediction_id),r])):null;state.registryProblem=state.registry?'':'Registo do Telegram indisponível. Os envios ficam bloqueados até conseguires atualizar.';
   for(const [id,value] of drafts){const p=state.predictions.find(x=>String(x.id)===id);if(!p||status(p)===value)drafts.delete(id);}
   say('lastUpdated','Dados atualizados às '+clock());service('Db','ok','Ligada','Prognósticos consultados com sucesso.');
  }catch(error){if(ticket!==epoch||!active)return;state.loaded=false;state.problem='Não foi possível carregar os dados. '+(error?.message||'Tenta atualizar.');state.registry=null;service('Db','error','Indisponível','Não foi possível confirmar os prognósticos.');say('lastUpdated','Atualização não confirmada');}
  finally{if(ticket===epoch&&active){render();$('refreshButton').disabled=busy;$('publishButton').disabled=busy;}}
 })();loading=job;try{await job;}finally{if(loading===job)loading=null;}
}
function pill(p){const s=status(p);return node('span','state-pill '+(['WON','LOST','PENDING'].includes(s)?s.toLowerCase():''),labels[s]||'Desconhecido');}
function empty(target,text){target.replaceChildren(node('p','empty',text));}
function statusBlock(p,{telegramOnly=false}={}){
 const area=node('div','tg-row-status'),row=state.registry?.get(String(p.id));
 if(!state.registry){area.append(node('span','','Registo Telegram indisponível'));return area;}
 const c=classify(p,row);const title={posted:row?.message_kind==='photo'?'✓ Cartão publicado':'✓ Texto publicado',sync:'Resultado por sincronizar',missing:'Por publicar',failed:'Envio falhou',attention:'Envio por confirmar'}[c];
 area.append(node('span','',title));
 if(row?.state==='posted'&&Number.isSafeInteger(Number(row.message_id))&&Number(row.message_id)>0){const link=node('a','','Ver mensagem ↗');link.href=channel+'/'+Number(row.message_id);link.target='_blank';link.rel='noopener noreferrer';area.append(link);}
 if(telegramOnly&&(c==='sync'||c==='missing'||c==='failed')){
  const button=node('button','secondary',c==='sync'?'Sincronizar':c==='failed'?'Tentar novamente':'Publicar no Telegram');button.type='button';button.disabled=busy||!state.loaded;button.onclick=()=>telegramAction(p,c);area.append(button);
 }
 if(c==='attention'&&telegramOnly)area.append(node('span','','Confirma o canal antes de qualquer novo envio.'));
 return area;
}
function record(p,mode){const card=node('article','record'),head=node('div','record-head'),title=node('div');title.append(node('h3','',p.match||'Jogo'),node('small','',[p.league,fmtDate(p.created_at)].filter(Boolean).join(' · ')));head.append(title,pill(p));card.append(head);const info=node('div','record-data');
 for(const [label,value] of [['Seleção',p.selection||'—'],['Mercado',p.market||'—'],['Odd',p.odds!=null?Number(p.odds).toFixed(2):'—'],['Valor',p.stake_eur==null?'—':euro.format(Number(p.stake_eur))]]){const box=node('div');box.append(node('small','',label),node('b','',value));info.append(box);}card.append(info);
 const actions=node('div','record-actions');if(mode==='results'){const edit=node('div','result-edit'),select=node('select'),save=node('button','secondary','Guardar resultado');save.type='button';select.setAttribute('aria-label','Estado de '+(p.match||'prognóstico'));for(const [v,label] of Object.entries(labels)){const opt=node('option','',label);opt.value=v;select.append(opt);}if(!labels[status(p)]){const opt=node('option','','Desconhecido');opt.value='';opt.disabled=true;select.append(opt);}const id=String(p.id);select.value=drafts.get(id)||(labels[status(p)]?status(p):'');select.disabled=busy;save.disabled=busy||!select.value||select.value===status(p);select.onchange=()=>{drafts.set(id,select.value);save.disabled=busy||!select.value||select.value===status(p)};save.onclick=()=>updateStatus(p,select.value);edit.append(select,save);actions.append(edit);}actions.append(statusBlock(p,{telegramOnly:mode==='telegram'}));card.append(actions);return card;}
function renderList(mode){
 const isTg=mode==='telegram',list=$(isTg?'telegramList':'resultsList'),count=$(isTg?'telegramCount':'resultCount'),pagination=$(isTg?'telegramPagination':'resultsPagination');pagination.replaceChildren();
 if(!state.loaded||isTg&&!state.registry){count.textContent='';empty(list,state.problem||state.registryProblem||'A carregar dados…');return;}
 const q=$(isTg?'telegramSearch':'resultSearch').value,filter=$(isTg?'telegramFilter':'resultFilter').value;
 const found=state.predictions.filter(p=>includesQuery(p,q)&&(isTg?matchesTg(p,state.registry.get(String(p.id)),filter):filter==='all'||status(p)===filter));
 const pages=Math.max(1,Math.ceil(found.length/PAGE)),page=state.page[mode]=Math.min(state.page[mode],pages);count.textContent=number.format(found.length)+' de '+number.format(state.predictions.length)+' prognósticos';
 if(!found.length)empty(list,'Nenhum prognóstico corresponde aos filtros.');else list.replaceChildren(...found.slice((page-1)*PAGE,page*PAGE).map(p=>record(p,mode)));
 if(pages>1){const prev=node('button','secondary','← Anterior'),next=node('button','secondary','Seguinte →');prev.type=next.type='button';prev.disabled=page===1;next.disabled=page===pages;prev.onclick=()=>{state.page[mode]--;renderList(mode);};next.onclick=()=>{state.page[mode]++;renderList(mode);};pagination.append(prev,node('span','',page+' / '+pages),next);}
}
function render(){
 const m=state.loaded?metrics(state.predictions,state.registry):null,show=(id,value)=>say(id,value==null?'—':number.format(value));
 show('metricTotal',m?.total);show('metricPending',m?.pending);say('metricAccuracy',m?.accuracy==null?'—':percentage.format(m.accuracy)+'%');
 say('metricSettled',m?number.format(m.won)+' ganhos · '+number.format(m.lost)+' perdidos'+(m.unknown?' · '+m.unknown+' outros':''):'Apenas resultados resolvidos');
 const hasTg=!!(m&&state.registry);for(const [id,key] of [['metricTelegram','posted'],['overviewSync','sync'],['overviewUncertain','attention'],['tgPosted','posted'],['tgSync','sync'],['tgMissing','missing'],['tgAttention','attention']])show(id,hasTg?m[key]:null);
 say('metricTelegramNote',state.loaded&&!state.registry?'Registo indisponível':'Registos confirmados');
 const recent=$('recentPredictions');if(!m||!m.total)empty(recent,state.problem||(!m?'A carregar…':'Ainda não existem prognósticos.'));else recent.replaceChildren(...state.predictions.slice(0,5).map(p=>{const row=node('div','recent-row'),info=node('div');info.append(node('strong','',p.match||'Jogo'),node('small','',[p.selection,p.league].filter(Boolean).join(' · ')));row.append(info,pill(p));return row;}));
 if(state.view==='results')renderList('results');if(state.view==='telegram')renderList('telegram');
}
async function tgRequest(path,body){const {data:{session}}=await db.auth.getSession();if(!session?.access_token)throw Error('Sessão expirada. Entra novamente.');const response=await fetch('/api/telegram/'+path,{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+session.access_token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(55000)});const result=await response.json();if(!response.ok)throw Error(result.error||'Telegram indisponível.');return result;}
async function checkTelegram(){if(!active)return;if(checkJob)return checkJob;const ticket=epoch;$('telegramCheck').disabled=true;setConnection('warn','A verificar','A verificar o bot e as permissões no canal…');const job=(async()=>{try{const r=await tgRequest('status');if(ticket!==epoch||!active)return;setConnection(r.connected?'ok':'warn',r.connected?'Ligado':'A verificar',r.connected?'O bot pode publicar e editar mensagens.':(r.error||'Não foi possível confirmar a ligação.'));}catch(e){if(ticket===epoch&&active)setConnection('error','Indisponível',e.message||'Não foi possível verificar.');}finally{if(ticket===epoch&&active)$('telegramCheck').disabled=false;}})();checkJob=job;try{await job;}finally{if(checkJob===job)checkJob=null;}}
const formRecord=()=>({match:$('team').value.trim(),league:$('league').value.trim(),market:$('market').value.trim(),selection:$('selection').value.trim(),odds:$('odds').value.trim().replace(',','.'),stake_eur:Number($('stake').value),status:'PENDING',created_at:new Date().toISOString()});
function preview(){const p=formRecord(),odd=Number(p.odds),details=$('telegramPreviewDetails'),photo=$('telegramFormat').value==='photo';say('telegramPreview',['💜 SUPER BETS · Prognóstico público','',p.match||'Jogo',p.league||'Competição','Mercado: '+(p.market||'—'),'Seleção: '+(p.selection||'—'),'Odd publicada: '+(Number.isFinite(odd)&&odd>1?odd.toFixed(2):'—'),'','🟣 Pendente','','18+ | Sem garantia de ganhos. Joga com responsabilidade.'].join('\n'));$('telegramGraphicPreview').hidden=!photo;clearTimeout(previewTimer);const revision=++previewVersion;if(!active||state.view!=='publish'||!details.open||!photo||!window.SBTelegramCard)return;
 const canvas=$('telegramCardCanvas');try{window.SBTelegramCard.draw(canvas,p,{});}catch{return;}say('telegramCardHint','A preparar o cartão…');previewTimer=setTimeout(async()=>{try{const {data:{session}}=await db.auth.getSession();const temp=document.createElement('canvas'),assets=await window.SBTelegramCard.render(temp,p,session?.access_token,{lookup:!!window.SBTelegramCard.teams(p.match)});if(revision!==previewVersion||!details.open||!active||state.view!=='publish')return;canvas.width=temp.width;canvas.height=temp.height;canvas.getContext('2d').drawImage(temp,0,0);say('telegramCardHint',assets.matched?'✓ Emblemas verificados no calendário de jogos.':'Os emblemas indisponíveis são substituídos pelas iniciais dos clubes.');}catch{if(revision===previewVersion)say('telegramCardHint','A pré-visualização está simplificada.');}},350);
}
async function sendRecord(p,format){const input={id:p.id,action:'publish'};let fallback=false;if(format==='photo'){try{if(!window.SBTelegramCard)throw Error('Motor gráfico indisponível.');const {data:{session}}=await db.auth.getSession();input.card=await window.SBTelegramCard.encode(p,session?.access_token);}catch{fallback=true;}}const result=await tgRequest('prediction',input);return {...result,fallback};}
function sentText(s){return s.unchanged?'Já estava publicado no Telegram.':s.kind==='photo'?'✓ Cartão publicado no Telegram.':s.fallback?'✓ Mensagem de texto publicada (imagem indisponível).':'✓ Publicação sincronizada com o Telegram.';}
async function mutate(fn){if(!active||busy||loading)return;setBusy(true);try{await verifyAdmin();await fn();}catch(e){feedback(e?.message||'Não foi possível concluir a operação.');}finally{setBusy(false);}}
async function publish(e){e.preventDefault();if(busy||loading)return;const p=formRecord(),send=$('telegramOptIn').checked,format=$('telegramFormat').value;if(!p.match||!p.market||!p.selection||!Number.isFinite(Number(p.odds))||Number(p.odds)<=1){say('message','Preenche os dados e introduz uma odd válida superior a 1.00.');return;}if(send&&!state.registry){say('message','Não foi possível confirmar o registo do Telegram. Atualiza os dados ou desmarca o envio.');return;}if(!confirm(send?'Publicar este prognóstico no site e no canal público do Telegram?':'Publicar este prognóstico no site público?'))return;
 await mutate(async()=>{say('message','A publicar…');feedback('');const {created_at,...values}=p;const {data:published,error}=await db.from('predictions').insert({...values,odds:Number(values.odds)}).select('id,match,league,market,selection,odds,status,created_at,event_date').single();if(error||!published)throw error||Error('Publicação não confirmada. Atualiza os dados antes de repetir.');let msg='✓ Prognóstico publicado no site.';
 if(send){say('message',msg+' A publicar no Telegram…');try{msg+=' '+sentText(await sendRecord(published,format));}catch(e){msg+=' Telegram: '+e.message+' O prognóstico permanece no site.';}}
 for(const id of ['team','league','market','selection','odds'])$(id).value='';$('telegramOptIn').checked=false;preview();await loadData({duringMutation:true});say('message',msg);feedback(msg);});
}
async function updateStatus(p,value){if(!labels[value]||status(p)===value||!state.loaded||busy||loading)return;if(!confirm('Guardar o resultado '+labels[value].toLowerCase()+' de '+p.match+'?'))return;await mutate(async()=>{feedback('A guardar resultado…');const {data,error}=await db.from('predictions').update({status:value}).eq('id',p.id).select('id').single();if(error||!data)throw error||Error('Resultado não confirmado.');drafts.delete(String(p.id));let msg='✓ Resultado atualizado para '+labels[value]+'.';if(state.registry?.get(String(p.id))?.state==='posted'){try{const s=await tgRequest('prediction',{id:p.id,action:'sync'});if(!s.skipped)msg+=' ✓ Telegram atualizado.';}catch(e){msg+=' Telegram: '+e.message;}}else if(!state.registry){msg+=' Verifica depois a sincronização no Telegram.';}await loadData({duringMutation:true});feedback(msg);});}
async function telegramAction(p,c){if(!state.loaded||!state.registry||busy||loading)return;if(!['sync','missing','failed'].includes(c)||classify(p,state.registry.get(String(p.id)))!==c)return;
 if(!confirm(c==='sync'?'Sincronizar o resultado na publicação existente?':'Publicar este prognóstico público no canal SUPER BETS | Oficial?'))return;const format=$('telegramHistoryFormat').value;await mutate(async()=>{feedback('A comunicar com o Telegram…');try{const r=c==='sync'?await tgRequest('prediction',{id:p.id,action:'sync'}):await sendRecord(p,format);feedback(sentText(r));}catch(e){feedback('Telegram: '+e.message);}await loadData({duringMutation:true});});}
async function checkJson(path){const r=await fetch(path,{headers:{Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('Resposta HTTP '+r.status);return {data:await r.json(),headers:r.headers};}
async function checkSystem(){if(systemBusy||!active)return;const ticket=epoch;systemBusy=true;$('systemCheck').disabled=true;say('systemCheckedAt','A verificar…');for(const n of ['Live','News'])service(n,'warn','A verificar','A consultar o serviço…');const valid=()=>ticket===epoch&&active;
 try{await Promise.allSettled([
  (async()=>{try{await verifyAdmin();const r=await db.from('predictions').select('id').limit(1);if(r.error)throw r.error;if(valid())service('Db','ok','Ligada','Consulta de prognósticos confirmada.');}catch{if(valid())service('Db','error','Indisponível','Não foi possível consultar os prognósticos.');}})(),
  checkTelegram(),
  (async()=>{try{const {data}=await checkJson('/api/live?sport=football&status=live');if(!Array.isArray(data.matches))throw Error('Resposta inválida');if(valid())service('Live',data.partial?'warn':'ok',data.partial?'Parcial':'A responder',data.partial?'A fonte devolveu cobertura parcial.':number.format(data.matches.length)+' jogos em direto devolvidos pela fonte.');}catch(e){if(valid())service('Live','error','Indisponível',e.message);}})(),
  (async()=>{try{const {data,headers}=await checkJson('/api/news?category=all');if(!Array.isArray(data.items))throw Error('Resposta inválida');const stale=headers.get('X-News-Cache')==='STALE';if(valid())service('News',stale?'warn':'ok',stale?'A atualizar':'A responder',number.format(data.items.length)+' notícias devolvidas'+(stale?' · edição em cache.':'.'));}catch(e){if(valid())service('News','error','Indisponível',e.message);}})()
 ]);}finally{if(valid()){systemBusy=false;$('systemCheck').disabled=false;say('systemCheckedAt','Verificado às '+clock());}}
}
async function login(e){e.preventDefault();if(!db)return;const button=$('loginButton');button.disabled=true;say('loginMessage','A verificar acesso…');try{const r=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(r.error)throw r.error;await verifyAdmin();$('password').value='';say('loginMessage','');showAdmin();}catch(e){await db.auth.signOut();say('loginMessage',e.message||'Não foi possível iniciar sessão.');}finally{button.disabled=false;}}
async function logout(){if(busy)return;try{await db.auth.signOut();}finally{showLogin();say('loginMessage','Sessão terminada.');}}
$('loginForm').addEventListener('submit',login);$('publishForm').addEventListener('submit',publish);$('logoutButton').onclick=$('mobileLogout').onclick=logout;$('refreshButton').onclick=async()=>{if(busy)return;feedback('');await loadData();if(active)feedback(state.problem||state.registryProblem||'✓ Dados atualizados.');};$('telegramCheck').onclick=checkTelegram;$('systemCheck').onclick=checkSystem;
for(const b of document.querySelectorAll('#adminNav button'))b.onclick=()=>switchView(b.dataset.view);for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>switchView(b.dataset.go,b.dataset.resultFilter);
for(const b of document.querySelectorAll('[data-tg-filter]'))b.onclick=()=>{$('telegramFilter').value=b.dataset.tgFilter;state.page.telegram=1;renderList('telegram');};
for(const [mode,ids] of [['results',['resultSearch','resultFilter']],['telegram',['telegramSearch','telegramFilter']]])for(const id of ids)$(id).addEventListener('input',()=>{state.page[mode]=1;renderList(mode);});
for(const id of ['team','league','market','selection','odds','telegramFormat'])$(id).addEventListener('input',preview);$('telegramPreviewDetails').addEventListener('toggle',preview);
say('currentDate',new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Lisbon',weekday:'long',day:'numeric',month:'long'}).format(new Date()));
(async()=>{try{if(!window.supabase)throw Error('Não foi possível carregar o serviço de autenticação. Atualiza a página.');db=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);const {data:{session}}=await db.auth.getSession();if(session){await verifyAdmin();showAdmin();}}catch(e){if(db)try{await db.auth.signOut()}catch{}showLogin();say('loginMessage',e.message||'Não foi possível verificar a sessão.');}})();
})();
