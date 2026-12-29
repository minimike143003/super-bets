/* Interest only. This module never takes payments or grants VIP access. */
(()=>{'use strict';
const byId=id=>document.getElementById(id);
const panel=byId('sbVipLaunch'),gate=byId('sbVipGate'),action=byId('sbVipLaunchAction'),priceText=byId('sbVipLaunchPrice'),status=byId('sbVipLaunchStatus');
if(!panel||!gate||!action||!priceText||!status||typeof vipDb==='undefined')return;
const euro=new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'});
const route=()=>document.documentElement.dataset.sbView==='vip';
const user=()=>typeof currentVipUser==='undefined'?null:currentVipUser;
const allowed=state=>['eligible','pending','rejected'].includes(state);
const excluded=state=>['approved','blocked'].includes(state);
let revision=0,key='',offer=null,record=null,mode='loading',busy=false;
function set(label,text='',disabled=false,next='loading'){action.textContent=label;action.disabled=disabled;status.textContent=text;mode=next;panel.dataset.mode=next;}
function checked(r){if(r.error)throw r.error;return r.data;}
async function sync(force=false,note=''){
  const state=gate.dataset.access,person=user(),id=person?.id||'',next=[route(),state,id].join('|');
  if(!force&&next===key)return;
  key=next;const seq=++revision;busy=false;offer=null;record=null;priceText.textContent='—';panel.dataset.existing='false';
  const valid=()=>seq===revision&&route()&&gate.dataset.access===state&&(user()?.id||'')===id;
  panel.hidden=!route()||excluded(state);
  if(!route())return;
  set('A verificar…','',true);
  if(['checking','sending','error'].includes(state))return;
  if(!id&&state!=='guest')return;
  try{
    const [plan,interest]=await Promise.all([
      vipDb.from('sb_vip_offer').select('price_cents,currency,billing_interval,phase').eq('id',1).maybeSingle(),
      id?vipDb.from('sb_vip_interest').select('user_id,price_cents,created_at').eq('user_id',id).maybeSingle():Promise.resolve({data:null,error:null})
    ]);
    if(!valid())return;
    offer=checked(plan);record=checked(interest);
    if(!offer||offer.phase!=='interest'||offer.currency!=='EUR'||offer.billing_interval!=='month'||!Number.isInteger(offer.price_cents)||offer.price_cents<100)throw Error('Plano indisponível');
    priceText.textContent=euro.format(offer.price_cents/100);
    const homePrice=byId('sbHomeVipPromoPrice');if(homePrice)homePrice.textContent=priceText.textContent;
    if(excluded(state)&&!record){panel.hidden=true;return;}
    panel.hidden=false;panel.dataset.existing=String(excluded(state));
    if(record){const added=record.price_cents===offer.price_cents?'O teu registo foi guardado. Nenhum pagamento efetuado.':'Interesse registado pelo preço anterior de '+euro.format(record.price_cents/100)+'/mês. Nenhum pagamento efetuado.';set('Retirar interesse',note||added,false,'withdraw');}
    else if(state==='guest')set('Entrar para registar interesse',note||'Entra com a tua conta para guardar o interesse.',false,'account');
    else if(allowed(state))set('Registar interesse',note||'',false,'register');
  }catch{if(valid()&&!excluded(state)){panel.hidden=false;set('Tentar novamente','Não foi possível consultar o plano. Não foi registada nenhuma compra.',false,'retry');}}
}
async function onAction(){
  if(!route()||busy||action.disabled)return;
  if(mode==='retry'){sync(true);return;}
  if(mode==='account'){if(typeof openUserMenu==='function'){openUserMenu();byId('vipEmail')?.focus({preventScroll:true});}return;}
  const state=gate.dataset.access,id=user()?.id,price=offer?.price_cents,kind=mode;
  if(!id||!price||!(kind==='withdraw'||kind==='register'&&allowed(state)))return;
  busy=true;const seq=++revision;
  set(kind==='withdraw'?'A retirar…':'A registar…','',true);
  const valid=()=>seq===revision&&route()&&user()?.id===id&&gate.dataset.access===state;
  try{
    const auth=await vipDb.auth.getUser();if(auth.error||auth.data?.user?.id!==id)throw Error('Sessão alterada');
    if(!valid())return;
    if(kind==='register'){
      const r=checked(await vipDb.from('sb_vip_interest').insert({user_id:id,price_cents:price}).select('user_id').single());
      if(r?.user_id!==id)throw Error('Registo não confirmado');
    }else{
      const r=checked(await vipDb.from('sb_vip_interest').delete().eq('user_id',id).select('user_id'));
      if(!Array.isArray(r)||r.length!==1||r[0].user_id!==id)throw Error('Remoção não confirmada');
    }
    if(valid())sync(true,kind==='register'?'O teu registo foi guardado. Nenhum pagamento efetuado.':'Interesse retirado. Não tens qualquer compromisso.');
  }catch{if(valid())sync(true,'Não foi possível confirmar a operação. Confirma o estado antes de repetir.');}
}
action.addEventListener('click',onAction);
new MutationObserver(()=>sync()).observe(gate,{attributes:true,attributeFilter:['data-access']});
window.addEventListener('hashchange',()=>sync());
window.addEventListener('pageshow',()=>sync(true));
sync();
})();
