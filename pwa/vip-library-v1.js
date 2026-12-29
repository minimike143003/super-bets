/* Personal bookmarks: store only prediction IDs, scoped to the verified account on this device. */
(()=>{
'use strict';
const prefix='sb:vip:saved:v1:';
const cleanId=value=>typeof value==='string'||typeof value==='number'?String(value):'';
const validId=value=>/^[-a-z0-9_]{1,160}$/i.test(value);
let owner='',saved=new Set(),allowed=new Set(),persistent=false;
const key=()=>prefix+encodeURIComponent(owner);
function reset(){owner='';saved=new Set();allowed=new Set();persistent=false;}
function activate(account,rows){
  const next=cleanId(account);
  if(!validId(next)||!Array.isArray(rows)){reset();return;}
  if(next!==owner){
    reset();owner=next;
    try{
      const data=JSON.parse(window.localStorage.getItem(key())||'[]');
      if(Array.isArray(data))saved=new Set(data.filter(v=>typeof v==='string'&&validId(v)));
      persistent=true;
    }catch{persistent=false;}
  }
  allowed=new Set(rows.map(row=>cleanId(row?.id)).filter(validId));
}
function has(id){id=cleanId(id);return !!owner&&allowed.has(id)&&saved.has(id);}
function toggle(account,id){
  id=cleanId(id);
  if(!owner||cleanId(account)!==owner||!allowed.has(id))return null;
  if(saved.has(id))saved.delete(id);else saved.add(id);
  if(persistent){
    try{window.localStorage.setItem(key(),JSON.stringify([...saved]));}
    catch{persistent=false;}
  }
  return saved.has(id);
}
window.SBVipLibrary={activate,reset,has,toggle,canSave:id=>!!owner&&allowed.has(cleanId(id)),list:rows=>Array.isArray(rows)?rows.filter(row=>has(row?.id)):[],persistent:()=>persistent};
})();
