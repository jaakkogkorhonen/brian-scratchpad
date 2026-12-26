'use strict';
// Times are local to the same browser that renders the calendar.
function dayPlan(date, calendar, morning, items, now = Date.now()) {
  const clock = value => new Date(date+'T'+value+':00').getTime();
  const start = clock(morning.workStart ?? '09:00');
  const end = clock(morning.workEnd ?? '17:00');
  const valid = end > start;
  const from = Math.min(end, Math.max(start, Math.ceil(now / 60000) * 60000));
  const events = calendar?.events || [];
  const intervals = [];
  let incomplete = !calendar?.verifiedAt;
  for (const event of events) {
    if (event.allDay) continue;
    const a=Date.parse(event.start), b=Date.parse(event.end);
    if (!(a < b)) { incomplete=true; continue; }
    if (b>from && a<end) intervals.push([Math.max(from,a),Math.min(end,b)]);
  }
  intervals.sort((a,b)=>a[0]-b[0]);
  const gaps=[];
  let cursor=from;
  for (const [a,b] of intervals) {
    if (a>cursor) gaps.push([cursor,a]);
    cursor=Math.max(cursor,b);
  }
  if(cursor<end) gaps.push([cursor,end]);
  const minutes=([a,b])=>Math.floor((b-a)/60000);
  const free=valid&&!incomplete ? gaps.reduce((sum,g)=>sum+minutes(g),0) : null;
  const limit=morning.availableMinutes;
  const manual=limit!=null && limit!=='' && Number.isFinite(Number(limit)) ? Math.max(0,Number(limit)) : null;
  const capacity=!valid ? null : free===null ? manual : Math.min(free,manual??free);
  const selected=new Set(morning.selected||[]);
  const ready=[], risks=[], blocked=[];
  let allocated=0, unknown=0, urgent=0;
  const waits=new Map();
  for(const q of items.filter(i=>i.kind==='waiting'&&i.status==='open')){
    for(const id of q.depends||[]) waits.set(id,[...(waits.get(id)||[]),q]);
  }
  for(const item of items){
    if(item.status==='done')continue;
    const id=String(item.id), estimate= Math.max(0,Number(morning.allocations?.[id])||0);
    const due=!['meeting','theirs','topic'].includes(item.kind)&&item.due&&item.due<=date;
    const questions=waits.get(id)||[];
    if(questions.length)blocked.push({item,questions});
    else {
      if(selected.has(id)){
        allocated+=estimate;
        if(!estimate) unknown++;
        if(due) urgent+=estimate;
      }
      if(['task','promise','mine'].includes(item.kind))ready.push({item,estimate,selected:selected.has(id)});
    }
    if(due) {
      const reasons=[];
      if(item.due<date)reasons.push('Myöhässä');
      if(questions.length)reasons.push('Odottaa vastausta');
      else if(!selected.has(id))reasons.push('Ei suunnitelmassa');
      else if(!estimate)reasons.push('Kesto puuttuu');
      if(reasons.length)risks.push({item,reason:reasons.join(' · ')});
    }
  }
  ready.sort((a,b)=>(a.item.due||'9999').localeCompare(b.item.due||'9999')||Number(b.selected)-Number(a.selected));
  const first=free===null?null:gaps.find(g=>minutes(g)>0);
  return {valid,free,capacity,allocated,unknown,urgent,ready,risks,blocked,first,
    slot:first?Math.min(minutes(first),capacity):0,allDay:events.filter(e=>e.allDay).length};
}
if(typeof module!=='undefined')module.exports=dayPlan;
