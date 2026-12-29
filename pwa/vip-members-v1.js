/* Presentation only. The existing VIP gate owns access and private data. */
(()=>{
'use strict';
const byId=id=>document.getElementById(id);
const member=byId('vip-content'),predictions=byId('sbMbrPredictions'),performance=byId('sbMbrPerformance');
const tabs=Array.from(document.querySelectorAll('#vip-content [data-mbr-tab]'));
if(!member||!predictions||!performance||tabs.length!==2)return;
function select(view){
  predictions.hidden=view==='performance';
  performance.hidden=view!=='performance';
  member.dataset.memberView=view;
  tabs.forEach(tab=>{
    if(tab.dataset.mbrTab===view)tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
  });
}
function sync(){select(location.hash==='#vipPerformancePanel'?'performance':'predictions');}
tabs.forEach(tab=>tab.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  // Do not change the active view or the gate; update only the VIP subpage.
  event.preventDefault();
  const hash=tab.getAttribute('href');
  try{history.replaceState(history.state,'',hash);}catch{location.hash=hash;}
  select(tab.dataset.mbrTab);
}));
window.addEventListener('hashchange',sync);
window.addEventListener('pageshow',sync);
sync();
})();
