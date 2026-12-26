'use strict';
// Each draft has an independent revision. Never overwrite another tab's changes.
window.localDrafts = function(api, signal) {
  const values = new Map(), versions = new Map(), writing = new Set(), failed = new Set(), paused = new Set(), deferred = new Set();
  let ready = false;
  const get = key => structuredClone(values.get(key));
  const state = key => failed.has(key) ? 'error' :
    writing.has(key) || deferred.has(key) ? 'pending' : values.get(key) != null ? 'saved' : 'idle';
  function status(key) {
    signal(failed.size ? 'Luonnos tallentamatta. Kopioi muutokset talteen ennen uudelleenavausta.' :
      writing.size || deferred.size ? 'Tallennetaan luonnosta…' : 'Luonnos tallessa tällä laitteella', {key,state:state(key),failed:failed.size,pending:writing.size+deferred.size});
  }
  async function send(key) {
    if(paused.has(key)){deferred.add(key);status(key);return;}
    if (!ready){failed.add(key);status(key);return;}
    if (writing.has(key)) return;
    writing.add(key);
    status(key);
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
    finally { writing.delete(key); status(key); }
  }
  window.addEventListener('beforeunload',event=>{
    if(writing.size || failed.size || deferred.size){event.preventDefault();event.returnValue=true;}
  });
  return { get,state,
    hasContentExcept(exceptKey) { return [...values].some(([key,value]) => key !== exceptKey && value && (typeof value !== 'object' || Object.values(value).some(v => String(v || '').trim()))); },
    async flushAll() {
      if (!ready || paused.size || deferred.size)
        throw new Error('Odota, että työtila on valmis.');
      while (writing.size) await new Promise(resolve => setTimeout(resolve, 10));
      if (failed.size) throw new Error('Tallenna keskeneräiset muutokset ennen siirtoa.');
    },
    async settle(keys) {
      while(keys.some(key=>writing.has(key))) await new Promise(resolve=>setTimeout(resolve,10));
      if(keys.some(key=>failed.has(key)))throw new Error('Luonnoksen tallennus epäonnistui. Kopioi muutokset talteen ja yritä uudelleen.');
    },
    versionSnapshot(keys) {return Object.fromEntries(keys.map(key=>[key,versions.get(key)||0]));},
    pause(keys) {keys.forEach(key=>paused.add(key));return ()=>{keys.forEach(key=>paused.delete(key));const changed=[...deferred].filter(key=>keys.includes(key));changed.forEach(key=>deferred.delete(key));changed.forEach(key=>void send(key));status();};},
    applyMatched(rows,snapshot) {
      for(const row of rows||[]) {
        if(!row.key.startsWith('hours:'))continue;
        const key=row.key, unchanged=JSON.stringify(values.get(key))===snapshot.get(key);
        versions.set(key,row.version);
        if(unchanged)values.set(key,structuredClone(row.data));
        else void send(key);
      }
    },
    async refreshEditors(activeKey) {
      if (!ready) return;
      for (const {key,version,data} of await api('/api/drafts')) {
        // Never rebase an open form or a pending local edit onto a peer's revision.
        if (!(key.startsWith('editor:') || key.startsWith('workspace:form:')) || key === activeKey() ||
            writing.has(key) || paused.has(key) || deferred.has(key) || failed.has(key) ||
            version <= (versions.get(key) || 0)) continue;
        versions.set(key,version);
        values.set(key,data);
      }
    },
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
    forms() {return [...values].filter(([key,v])=>key.startsWith('workspace:form:')&&v).map(([key,v])=>[key,structuredClone(v)]);},
    hours() {return [...values].filter(([key,v])=>key.startsWith('hours:')&&v).sort(([a],[b])=>a.localeCompare(b));}
  };
};
window.renderHours = async function(root,api) {
  root.replaceChildren();
  const add=(parent,tag,text,cls='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;};
  add(root,'p','OMALLA LAITTEELLA','eyebrow'); add(root,'h1','Tuntikirjaukset');
  add(root,'p','Tarkista työ ja toteutunut kesto. Odoo-tietojen lukeminen ei kirjaa tai muuta tunteja.','lede');
  const records=await api('/api/workspace');
  const hours=records.filter(r=>r.kind==='hours').sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const legacy=await api('/api/drafts');
  const work=add(root,'div','','workspace-hours-actions');
  const start=add(work,'button','Uusi tuntiluonnos','button secondary');start.type='button';start.onclick=()=>window.openWorkspace({kind:'hours',date:picker.value||today});
  const controls=add(root,'div','','calendar-date-controls');
  const picker=add(controls,'input','','line-input');picker.type='date';picker.setAttribute('aria-label','Työpäivä');
  const today=new Intl.DateTimeFormat('sv-SE').format(new Date());
  picker.value=hours.some(r=>(r.date||'').slice(0,7)===today.slice(0,7))||!hours.length?today:hours[0].date;
  const open=add(controls,'button','Avaa tai luo työpäivä','button secondary');open.onclick=()=>{
    if(!picker.value)return;
    const row=hours.find(r=>r.date===picker.value);
    window.openWorkspace(row||{kind:'hours',date:picker.value});
  };
  const check=add(controls,'button','Näytä Odoon testiin kirjatut tunnit','button secondary');
  const dayResult=add(root,'p','','hours-match-status');dayResult.style.whiteSpace='pre-line';dayResult.setAttribute('aria-live','polite');
  check.onclick=async()=>{if(!picker.value)return;check.disabled=true;dayResult.textContent='Haetaan päivän kirjauksia…';try{const result=await api('/api/odoo/day?date='+encodeURIComponent(picker.value));dayResult.textContent='Odoo · testi · '+picker.value+'\n'+result.message;}catch{dayResult.textContent='Tietoja ei saatu Odoon testiympäristöstä.';}finally{check.disabled=false;}};
  const localMatch=add(root,'section','','local-match-panel panel');window.localMatchPanel(localMatch,picker,api);
  for(const row of hours.filter(r=>!r.date)){
    const card=add(root,'section','','panel');add(card,'h2',row.title||'Päiväämätön tuntiluonnos');
    const edit=add(card,'button','Avaa muokattavaksi','button secondary');edit.onclick=()=>window.openWorkspace(row,'edit');
  }
  for(const row of legacy.filter(r=>r.key.startsWith('hours:')&&r.data?.text)){
    const card=add(root,'details','','panel');
    add(card,'summary',new Date(row.key.slice(6)+'T12:00:00').toLocaleDateString('fi-FI',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · alkuperäinen päiväkirjaus');
    add(card,'pre',row.data.text);
  }
};
