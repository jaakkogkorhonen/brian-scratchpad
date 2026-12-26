'use strict';
const catchupLabels = {waiting:'Odotan vastausta', topic:'Ota puheeksi', mine:'Minä lupasin', theirs:'Kollega lupasi'};
function catchupKey(text) {
  return text.normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('fi');
}
function catchupRows(items,person) {
  return items.filter(i=>Object.hasOwn(catchupLabels,i.kind) && catchupKey(i.target)===catchupKey(person))
    .sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999') || b.updated.localeCompare(a.updated));
}
if(typeof module!=='undefined') module.exports={catchupRows,catchupKey};
else window.setupCatchup = function({drafts,items,create,save,show,works}) {
  const root=document.querySelector('#view-catchup');
  const get=id=>root.querySelector('#cu-'+id);
  const form=get('form'), person=get('person'), groups=get('groups');
  let selected='', editing=null;
  function make(tag,text,cls) {
    const n=document.createElement(tag); n.textContent=text; if(cls)n.className=cls; return n;
  }
  let chosenWorks=new Set();
  const links=()=>[...chosenWorks];
  function options(chosen=[]) {
    chosenWorks=new Set(chosen);
    const host=get('links');
    host.replaceChildren();
    for(const work of works()){
      if(!['task','mine','promise'].includes(work.kind)||work.status==='done'&&!chosen.includes(work.id))continue;
      const label=make('label','');
      const box=make('input','');
      box.type='checkbox';box.value=work.id;box.checked=chosen.includes(work.id);
      box.addEventListener('input',()=>box.checked?chosenWorks.add(work.id):chosenWorks.delete(work.id));
      label.append(box,document.createTextNode(' '+work.title));
      host.append(label,make('br',''));
    }
    if(!host.children.length)host.append(make('p','Voit kirjata kysymyksen myös ilman tehtävää.'));
  }
  function waitUI(){
    get('wait').hidden=get('kind').value!=='waiting';
    if(!get('wait').hidden)get('save').textContent=get('answer').value.trim()?'Kirjaa vastaus':'Tallenna kysymys';
    else get('save').textContent=editing?'Tallenna muutos':'Lisää asia';
  }
  function edit(item) {
    editing=item;
    person.value=item?.target || selected;
    get('kind').value=item?.kind || 'topic';
    get('kind').disabled=item?.kind==='waiting';
    get('body').value=item?.body || '';
    get('due').value=item?.due || '';
    get('save').textContent=item?'Tallenna muutos':'Lisää asia';
    get('cancel').hidden=!item;
    get('answer').value=item?.answer||'';
    options(item?.depends);waitUI();
  }
  function render() {
    options(links());
    const people=new Map();
    for(const i of items())if(Object.hasOwn(catchupLabels,i.kind))people.set(catchupKey(i.target),i.target);
    const list=get('people');
    list.replaceChildren(new Option('Valitse kollega',''));
    for(const name of [...people.values()].sort((a,b)=>a.localeCompare(b,'fi')))list.add(new Option(name,name));
    list.value=people.get(catchupKey(selected))||'';
    groups.replaceChildren();
    if(!selected){
      groups.append(make('p','Valitse aiempi keskustelukumppani tai lisää ensimmäinen asia kollegan nimellä.','lede'));
      return;
    }
    const rows=catchupRows(items(),selected);
    groups.append(make('h2',selected));
    for(const [kind,title] of [...Object.entries(catchupLabels),['closed','Käsitellyt asiat']]) {
      const section=make('section','','panel evening-panel');
      const group=rows.filter(i=>kind==='closed'?i.status==='done':i.kind===kind && i.status!=='done');
      section.append(make('h3',title+' · '+group.length));
      if(!group.length)section.append(make('p','Ei kirjauksia.','work-result'));
      for(const row of group) {
        const line=make('div','','plan-row');
        const text=make('div','');
        text.append(make('strong',row.body));
        if(row.kind==='waiting'){
          if(row.answer) text.append(make('p','Vastaus · '+row.answer));
          if(row.asked) text.append(make('small','Kirjattu '+new Date(row.asked).toLocaleDateString('fi-FI')));
          for(const work of works().filter(w=>row.depends?.includes(w.id)))text.append(make('p',work.title,'work-result'));
        }
        const subtitle=[kind==='closed'?catchupLabels[row.kind]:'', row.due?'Sovittu päivä '+new Date(row.due+'T12:00:00').toLocaleDateString('fi-FI'):''].filter(Boolean).join(' · ');
        if(subtitle)text.append(make('p',subtitle,'work-result'));
        const actions=make('div','','cu-actions');
        const change=make('button','Muokkaa','text-button');
        change.onclick=()=>{edit(row);get('body').focus();};
        const toggle=make('button',kind==='closed'?'Avaa uudelleen':kind==='topic'?'Käsitelty':'Hoidettu','button secondary small');
        toggle.onclick=async()=>{
          toggle.disabled=true;
          const result=await save({...row,status:kind==='closed'?'open':'done'});
          if(result){if(editing?.id===row.id)edit(null);render();}
          toggle.disabled=false;
        };
        if (row.record) {
          change.textContent = 'Avaa kirjaus';
          change.onclick = () => window.openWorkspace(row.record);
          actions.append(change);
        } else if(row.kind==='waiting'){
          change.textContent=row.answer?'Muokkaa vastausta':'Kirjaa vastaus';
          change.onclick=()=>{edit(row);get('answer').focus();};
          actions.append(change);
        } else actions.append(change,toggle);
        line.append(text,actions);section.append(line);
      }
      groups.append(section);
    }
  }
  form.oninput=()=>{waitUI();drafts.put('catchup',{editing,depends:links(),answer:get('answer').value,target:person.value,kind:get('kind').value,body:get('body').value,due:get('due').value});};
  function restore(){
    const d=drafts.get('catchup'); if(!d)return;
    selected=d.target;edit(d.editing);person.value=d.target;get('body').value=d.body;get('due').value=d.due;get('kind').value=d.kind;options(d.depends);get('answer').value=d.answer||'';waitUI();render();
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    const target=person.value.trim(),body=get('body').value.trim(),kind=get('kind').value;
    if(!body||!target)return;
    const button=get('save');button.disabled=true;
    const result=await save({...editing||create(),target,body,kind,due:get('due').value,
      ...(kind==='waiting'?{depends:links(),answer:get('answer').value,status:get('answer').value.trim()?'done':'open'}:{}),
      title:target+' · '+catchupLabels[kind],next:body,source:'catchup'});
    button.disabled=false;
    if(result){drafts.put('catchup',null);selected=target;edit(null);render();}
  };
  get('cancel').onclick=()=>{drafts.put('catchup',null);edit(null);};
  listChange();
  function listChange(){get('people').onchange=e=>{selected=e.target.value;edit(null);render();};}
  return {restore,render,person(email){selected=email;show('catchup');edit(null);render();},open(item){selected=item.target;show('catchup');edit(item);render();}};
};
