'use strict';
// A day's review never closes a task or publishes a message.
function obligations(ctx) {
  const rows = [];
  for (const i of ctx.items) {
    if (['day','topic','theirs'].includes(i.kind) || i.status === 'done') continue;
    const due = i.kind !== 'meeting' && i.due && i.due <= ctx.date;
    rows.push({key:'local:'+i.id+':'+i.version, title:i.title, detail:[i.next!==i.title && i.next,i.question].filter(Boolean).join(" · "),item:i, due:!!due,
      label:due ? (i.due < ctx.date ? 'Myöhässä' : 'Erääntyy tänään') :
      (i.kind==='meeting' ? 'Tapaamisen jatkotoimi' : i.due ? 'Myöhemmin' : 'Ei määräpäivää')});
  }
  for(const t of ctx.tasks) rows.push({key:'git:'+t.id+':'+t.title,title:t.title,label:'Gitean paikallinen kopio'});
  const morning = ctx.data.morning || {};
  for(const [field,label] of [['promises','Lupaus'],['blockers','Este']]){
    const text=Array.isArray(morning[field])?morning[field].join('\n'):morning[field];
    if(typeof text !== 'string')continue;
    for(const line of new Set(text.split('\n').map(s=>s.trim()).filter(Boolean))){
      rows.push({key:field+':'+line,title:line,label});
    }
  }
  return rows.sort((a,b)=>Number(!!b.due)-Number(!!a.due));
}
function eveningResult(rows, decisions, checks) {
  const pending = rows.filter(r=>!['handled','delegated','agreed',...(r.due?[]:['later'])].includes(decisions[r.key]));
  const urgent = pending.filter(r=>r.due || decisions[r.key]==='today');
  return {pending:pending.length,urgent:urgent.length,ready:pending.length===0 &&
    ['answers','delivery','blocked'].every(k=>checks[k]===true)};
}
if (typeof module!=='undefined') module.exports={obligations,eveningResult};
else window.renderEvening = function(root,ctx) {
  function el(tag,text,cls) {
    const n=document.createElement(tag); n.textContent=text; if(cls)n.className=cls; return n;
  }
  const rows=obligations(ctx);
  const review=ctx.data.evening ||= {decisions:{},checks:{}};
  const fingerprint=JSON.stringify(rows.map(r=>r.key).sort());
  if(review.scope!==fingerprint) review.checks={};
  review.scope=fingerprint;
  const {decisions,checks}=review;
  root.replaceChildren(el('p','PÄIVÄN PÄÄTTÄMINEN','eyebrow'),el('h1','Voinko lopettaa työt?'));
  const box=el('div','','evening-status');
  box.setAttribute('role','status');
  root.append(box,el('p','Tarkista tämän päivän velvoitteet. Muu työ voi jäädä kesken. Valinnat koskevat tätä päivää eivätkä muuta tehtävien tilaa.','lede'));
  const message=el('span','','work-result');
  function update(){
    const result=eveningResult(rows,decisions,checks);
    box.classList.toggle('clear',result.ready);
    box.textContent=result.ready?'Tarkistuksesi perusteella voit lopettaa työpäivän.':
      result.urgent ? 'Vielä tänään hoidettavia asioita: '+result.urgent :
      result.pending ? 'Arvioi vielä '+result.pending+' avointa asiaa.':'Tarkista vielä vastaukset, toimitukset ja muiden työn esteet.';
    message.textContent='Valintoja ei ole tallennettu.';
  }
  const panel=el('section','','panel evening-panel');
  panel.append(el('h2','Täytyykö tämä hoitaa tänään?'));
  if(!rows.length) panel.append(el('p','Tässä näkymässä ei ole avoimia kirjauksia. Tarkista myös muut kanavat.'));
  for(const r of rows){
    const row=el('div','','evening-row');
    const text=el('span','');
    text.append(el('small',r.label),el('strong',r.title||'Nimetön työ'));
    if(r.detail)text.append(el('span',r.detail));
    if(r.item?.record || r.item?.kind==='waiting'){
      const open=el('button',r.item.kind==='waiting'?'Kirjaa vastaus':'Avaa työ','button secondary');
      open.type='button';
      open.onclick=()=>ctx.open(r.item);
      text.append(open);
    }
    const select=el('select','');
    select.setAttribute('aria-label','Arvioi kiireellisyys · '+r.title);
    const options=[['','Arvioi kiireellisyys'],['today','Hoidettava tänään'],['handled','Hoidettu'],['delegated','Vastuu siirretty ja vahvistettu'],['agreed','Uusi aika sovittu']];
    if(!r.due)options.push(['later','Voi odottaa']);
    for(const [v,t] of options)select.add(new Option(t,v));
    select.value=decisions[r.key]||'';
    select.onchange=()=>{decisions[r.key]=select.value;ctx.stash();update();};
    row.append(text,select);panel.append(row);
  }
  const defer=el('button','Muut arvioimattomat työt voivat odottaa','button secondary');
  defer.onclick=()=>{
    for(const r of rows) if(!r.due && !decisions[r.key])decisions[r.key]='later';
    ctx.stash();panel.querySelectorAll('select').forEach((select,index)=>{select.value=decisions[rows[index].key]||'';});
    update();
  };
  if(rows.some(r=>!r.due))panel.append(defer);
  root.append(panel);
  const validateTimes=workLearning.reviewPanel(root,ctx,review,update);
  const verify=el('section','','panel evening-panel');
  verify.append(el('h2','Tarkista myös muut kanavat'),el('p','Muistilehtiö ei lue sähköpostia, kalenteria tai asiakasjärjestelmiä.','work-result'));
  for(const [key,text] of [['answers','Kukaan ei odota minulta vastausta enää tänään.'],['delivery','Tänään luvatut toimitukset on hoidettu tai uusi aika on sovittu.'],['blocked','Muiden huomisen työtä estävät asiat on hoidettu tai vastuu on siirretty.']]){
    const label=el('label','','evening-check'),input=document.createElement('input');
    input.type='checkbox';input.checked=checks[key]===true;
    input.onchange=()=>{checks[key]=input.checked;ctx.stash();update();};
    label.append(input,el('span',text));verify.append(label);
  }
  const save=el('button','Tallenna tarkistus','button primary');
  save.onclick=async()=>{
    if(validateTimes && !validateTimes())return;
    save.disabled=true;
    const old=JSON.stringify([decisions,checks,review.observations]);
    const ok=await ctx.save();
    save.disabled=false;
    if(old===JSON.stringify([decisions,checks,review.observations]))message.textContent=ok?'Tarkistus tallennettu tälle laitteelle.':'Tarkistusta ei tallennettu. Tarkista päivän tiedot uudelleen.';
  };
  root.append(verify,save,message);update();
  message.textContent=review.savedAt?'Viimeksi tallennettu '+new Date(review.savedAt).toLocaleTimeString('fi-FI'):'';
};
