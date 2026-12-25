'use strict';
// Each draft has an independent revision. Never overwrite another tab's changes.
window.localDrafts = function(api, signal) {
  const values = new Map(), versions = new Map(), writing = new Set(), failed = new Set();
  let ready = false;
  const get = key => structuredClone(values.get(key));
  function status() {
    signal(failed.size ? 'Luonnos tallentamatta. Kopioi muutokset talteen ennen uudelleenavausta.' :
      writing.size ? 'Tallennetaan luonnosta…' : 'Luonnos tallessa tällä laitteella');
  }
  async function send(key) {
    if (!ready){failed.add(key);status();return;}
    if (writing.has(key)) return;
    writing.add(key);
    status();
    try {
      let data;
      do {
        data = values.get(key);
        const result = await api('/api/drafts', {method:'POST',keepalive:JSON.stringify(data).length<12000,
          body:JSON.stringify({key,version:versions.get(key)||0,data})});
        versions.set(key,result.version);
        failed.delete(key);
      } while (data !== values.get(key));
    } catch { failed.add(key); }
    finally { writing.delete(key); status(); }
  }
  window.addEventListener('beforeunload',event=>{
    if(writing.size || failed.size){event.preventDefault();event.returnValue=true;}
  });
  return { get,
    async load() {
      if(ready)return;
      for(const row of await api('/api/drafts')){
        versions.set(row.key,row.version);
        if(!values.has(row.key))values.set(row.key,row.data);
        else if(row.data)failed.add(row.key);
      }
      ready=true;
      for(const key of values.keys())if(!versions.has(key))void send(key);
      if(failed.size)status();
    },
    put(key,data) {values.set(key,structuredClone(data));void send(key);},
    hours() {return [...values].filter(([key,v])=>key.startsWith('hours:')&&v).sort(([a],[b])=>a.localeCompare(b));}
  };
};
window.renderHours = function(root,drafts) {
  const rows=drafts.hours();
  root.replaceChildren();
  function add(parent,tag,text,cls=''){
    const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
  }
  add(root,'p','OMALLA LAITTEELLA','eyebrow');
  add(root,'h1','Tuntikirjaukset');
  add(root,'p','Suunniteltu aika on arvio. Tarkista työ, asiakas, projekti ja toteutunut kesto päivittäin ennen kirjausta. Luonnoksia ei lähetetä eteenpäin.','lede');
  const create=add(root,'div','','calendar-date-controls');
  const picker=add(create,'input','','line-input');picker.type='date';picker.setAttribute('aria-label','Työpäivä');
  picker.value=new Intl.DateTimeFormat('sv-SE').format(new Date());
  const open=add(create,'button','Avaa työpäivä','button secondary');
  open.onclick=()=>{
    if(!picker.value)return;
    const key='hours:'+picker.value;
    if(!drafts.get(key))drafts.put(key,{text:'Asiakas ja projekti\nTyön kuvaus\nToteutunut aika\n'});
    window.renderHours(root,drafts);
    const card=document.getElementById(key);card.open=true;card.scrollIntoView();
  };
  for(const [key,data] of rows){
    const card=add(root,'details','','panel');card.id=key;
    const day=new Date(key.slice(6)+'T12:00:00').toLocaleDateString('fi-FI',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    const summary=add(card,'summary',day+' · '+(data.title||'Oma luonnos'));

    const area=add(card,'textarea','','line-input');area.value=data.text;area.rows=16;
    area.setAttribute('aria-label','Tuntiluonnos '+day);

    area.oninput=()=>drafts.put(key,{...data,text:area.value});
  }
};
