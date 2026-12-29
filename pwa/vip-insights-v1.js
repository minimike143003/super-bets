/* Weekly report: derives aggregates exclusively from verified VIP rows; no network or persistence. */
(()=>{
'use strict';
const byId=id=>document.getElementById(id);
const report=byId('sbVipWeeklyReport');
if(!report)return;
const buttons=Array.from(report.querySelectorAll('[data-vip-report-period]'));
const fields=['Total','Won','Lost','Pending','Rate'];
const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'});
const label=new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Lisbon',day:'numeric',month:'short',year:'numeric'});
const shortDay=new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Lisbon',weekday:'short'});
const shift=(day,n)=>{const date=new Date(day+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+n);return date.toISOString().slice(0,10)};
function lisbonDay(value){
  if(!value)return '';
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return '';
  const p=Object.fromEntries(formatter.formatToParts(date).map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day;
}
function buildWeeks(rows,today){
  const weekday=(new Date(today+'T12:00:00Z').getUTCDay()+6)%7;
  const monday=shift(today,-weekday);
  const make=(from,to)=>({from,to,total:0,won:0,lost:0,pending:0,days:Array.from({length:7},(_,i)=>({date:shift(from,i),count:0}))});
  const current=make(monday,today),previous=make(shift(monday,-7),shift(monday,-1));
  for(const row of rows){
    const day=lisbonDay(row.created_at);
    const week=day&&day>=current.from&&day<=current.to?current:day&&day>=previous.from&&day<=previous.to?previous:null;
    if(!week)continue;
    week.total++;
    const status=String(row.status||'').toUpperCase();
    week[status==='WON'?'won':status==='LOST'?'lost':'pending']++;
    week.days.find(d=>d.date===day).count++;
  }
  return {current,previous};
}
let weeks=null,period='current';
function paint(){
  const data=weeks?.[period],days=byId('sbVipWeekDays'),range=byId('sbVipWeekRange');
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.vipReportPeriod===period)));
  const settled=data?data.won+data.lost:0;
  const values=data?[data.total,data.won,data.lost,data.pending,settled?Math.round(data.won/settled*100)+'%':'—']:fields.map(()=> '—');
  fields.forEach((f,i)=>{byId('sbVipWeek'+f).textContent=String(values[i]);});
  range.textContent=data?label.format(new Date(data.from+'T12:00:00Z'))+' – '+label.format(new Date(data.to+'T12:00:00Z')):'A calcular…';
  days.replaceChildren();
  if(!data)return;
  const max=Math.max(1,...data.days.map(d=>d.count));
  for(const d of data.days){
    const item=document.createElement('div');item.className='sb-mbr-week-day';item.setAttribute('role','listitem');
    const future=d.date>data.to,date=new Date(d.date+'T12:00:00Z');
    item.setAttribute('aria-label',label.format(date)+': '+(future?'Dia por decorrer':d.count+' publicações'));
    const number=document.createElement('b');number.textContent=future?'—':String(d.count);
    const track=document.createElement('span');track.className='sb-mbr-week-track';track.setAttribute('aria-hidden','true');
    const bar=document.createElement('span');bar.style.height=(d.count/max*100)+'%';track.append(bar);
    const name=document.createElement('small');name.textContent=shortDay.format(date);
    item.append(number,track,name);days.append(item);
  }
}
buttons.forEach(b=>b.addEventListener('click',()=>{period=b.dataset.vipReportPeriod;paint();}));
window.SBVipInsights={
  update(rows,today){if(!Array.isArray(rows)||!/^\d{4}-\d{2}-\d{2}$/.test(today))return;weeks=buildWeeks(rows,today);paint();},
  reset(){weeks=null;period='current';paint();}
};
const alerts=byId('sbVipAlertsLink');
alerts?.addEventListener('click',()=>{
  if(byId('sbVipGate')?.dataset.access!=='approved')return;
  if(window.SBNotifications?.openVip)window.SBNotifications.openVip(alerts);
  else window.SBNotifications?.open(alerts);
});
// If auth has already completed before this deferred script, reuse only its verified data.
if(typeof sbVipGateState!=='undefined'&&sbVipGateState==='approved'&&Array.isArray(sbVipDayData)&&sbVipDayDate)window.SBVipInsights.update(sbVipDayData,sbVipDayDate);
})();
