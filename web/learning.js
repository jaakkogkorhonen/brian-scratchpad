'use strict';
const workLearning = (() => {
  const eligible = item => ['task','mine','promise'].includes(item.kind);
  const normalize = value => String(value || '').trim().toLocaleLowerCase('fi');
  const valid = value => Number.isInteger(value) && value > 0 && value <= 1440;
  function median(values) {
    values.sort((a,b)=>a-b);
    const mid = Math.floor(values.length/2);
    return (values[mid]+values[values.length-1-mid])/2;
  }
  function stats(history,group) {
    const rows = history.flatMap(day=>Object.values(day)).filter(row=>
      normalize(group) && normalize(row?.group)===normalize(group) && valid(row?.actual));
    const errors = rows.filter(row=>valid(row.estimate)).map(row=>row.actual-row.estimate);
    return {count:rows.length, pairs:errors.length,
      typical:rows.length>=3 ? Math.round(median(rows.map(row=>row.actual))) : null,
      bias:errors.length ? median(errors) : null,
      deviation:errors.length ? median(errors.map(Math.abs)) : null};
  }
  function field(parent,label,value,type='text') {
    const wrap=document.createElement('label');
    const input=document.createElement('input');
    input.type=type;
    input.value=value??'';
    input.maxLength=80;
    wrap.className='learning-field';
    wrap.append(label+' ',input);
    parent.append(wrap);
    return input;
  }
  function suggest(parent,item,morning,history,minutes,dirty) {
    if(!eligible(item))return;
    const groups=morning.groups ||= {};
    const group=field(parent,'Työtyyppi',groups[item.id]);
    const info=document.createElement('p');
    info.className='work-result';
    info.setAttribute('aria-live','polite');
    parent.append(info);
    async function show(){
      const days=await history;
      info.replaceChildren();
      if(!normalize(group.value))return;
      if(!days){info.textContent='Havaintoja ei saatu ladattua.';return;}
      const s=stats(days,group.value);
      info.textContent='Havaintoja '+s.count+'. ';
      if(s.pairs)info.append('Arviopareja '+s.pairs+'. Toteuma − arvio (mediaani) '+s.bias+' min. Virheen itseisarvon mediaani '+s.deviation+' min. ');
      if(!s.typical){info.append('Ehdotus näkyy kolmesta havainnosta alkaen.');return;}
      info.append('Tyypillinen työjakso '+s.typical+' min. ');
      const use=document.createElement('button');
      use.type='button';
      use.className='text-button';
      use.textContent='Käytä mediaania';
      use.onclick=()=>{
        if(minutes.disabled){info.append('Valitse ensin työ päivän suunnitelmaan. ');return;}
        minutes.value=s.typical;
        minutes.dispatchEvent(new Event('input'));
      };
      info.append(use);
    }
    group.oninput=()=>{groups[item.id]=group.value;dirty();show();};
    show();
  }
  function reviewPanel(root,ctx,review,update) {
    const items=ctx.items.filter(eligible);
    if(!items.length)return;
    const panel=document.createElement('section');
    panel.className='panel evening-panel';
    const title=document.createElement('h2');
    title.textContent='Mihin työaika kului?';
    panel.append(title,'Halutessasi merkitse aktiiviset minuutit ilman taukoja ja odotusta. Työtyyppi yhdistää samanlaiset työjaksot. Tyhjennä minuutit poistaaksesi havainnon. Tallenna tarkistus säilyttää tiedot vain tällä laitteella.');
    const morning=ctx.data.morning||{};
    const rows=review.observations ||= {};
    for(const {id,title} of items){
      const row=document.createElement('div');
      row.className='evening-row';
      const name=document.createElement('strong');
      const estimate=Object.hasOwn(rows,id)?rows[id].estimate:
        (morning.selected?.includes(id)?morning.allocations?.[id]:null)??null;
      name.textContent=title+(valid(estimate)?' · arvio '+estimate+' min':' · ei arviota');
      row.append(name);
      const fields=document.createElement('div');
      const group=field(fields,'Työtyyppi',rows[id]?.group??morning.groups?.[id]);
      const actual=field(fields,'Aktiiviset minuutit',rows[id]?.actual,'number');
      actual.min=1;actual.max=1440;
      const validateGroup=()=>{
        group.required=actual.value!=='';
        group.setCustomValidity(group.required&&!normalize(group.value)?'Anna työtyyppi.':'');
      };
      validateGroup();
      group.oninput=actual.oninput=()=>{
        validateGroup();
        if(actual.value===''&&!actual.validity.badInput)delete rows[id];
        else rows[id]={group:group.value,actual:actual.valueAsNumber,estimate};
        ctx.stash();update();
      };
      row.append(fields);
      panel.append(row);
    }
    root.append(panel);
    return ()=>Array.from(panel.querySelectorAll('input')).every(input=>input.reportValidity());
  }
  return {stats,suggest,reviewPanel};
})();
if(typeof module!=='undefined')module.exports=workLearning;
