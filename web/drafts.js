'use strict';
// Each draft has an independent revision. Never overwrite another tab's changes.
window.localDrafts = function(api, signal) {
  const values = new Map(), versions = new Map(), writing = new Set(), failed = new Set(), paused = new Set(), deferred = new Set();
  let ready = false;
  const get = key => structuredClone(values.get(key));
  function status() {
    signal(failed.size ? 'Luonnos tallentamatta. Kopioi muutokset talteen ennen uudelleenavausta.' :
      writing.size || deferred.size ? 'Tallennetaan luonnosta…' : 'Luonnos tallessa tällä laitteella');
  }
  async function send(key) {
    if(paused.has(key)){deferred.add(key);status();return;}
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
    if(writing.size || failed.size || deferred.size){event.preventDefault();event.returnValue=true;}
  });
  return { get,
    async settle(keys) {
      while(keys.some(key=>writing.has(key))) await new Promise(resolve=>setTimeout(resolve,10));
      if(keys.some(key=>failed.has(key)))throw new Error('Tuntiluonnoksen tallennus epäonnistui. Yritä uudelleen ennen täsmäytystä.');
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
window.renderHours = function(root,drafts,api) {
  const rows=drafts.hours();
  root.replaceChildren();
  function add(parent,tag,text,cls=''){
    const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
  }
  add(root,'p','OMALLA LAITTEELLA','eyebrow');
  add(root,'h1','Tuntikirjaukset');
  add(root,'p','Suunniteltu aika on arvio. Tarkista työ, asiakas, projekti ja toteutunut kesto päivittäin ennen kirjausta. Luonnoksia ei lähetetä eteenpäin.','lede');
  const work=add(root,'div','','workspace-hours-actions');
  const start=add(work,'button','Uusi tuntiluonnos','button secondary');
  start.type='button'; start.onclick=()=>window.openWorkspace(null,'hours');
  const linked=add(root,'section','','panel workspace-recent');
  linked.hidden=true; window.workspaceHours?.(linked);
  const create=add(root,'div','','calendar-date-controls');
  const picker=add(create,'input','','line-input');picker.type='date';picker.setAttribute('aria-label','Työpäivä');
  picker.value=new Intl.DateTimeFormat('sv-SE').format(new Date());
  if(rows.length&&!rows.some(([key])=>key.slice(6,13)===picker.value.slice(0,7)))picker.value=rows[0][0].slice(6);
  const open=add(create,'button','Avaa työpäivä','button secondary');
  open.onclick=()=>{
    if(!picker.value)return;
    const key='hours:'+picker.value;
    if(!drafts.get(key))drafts.put(key,{text:'Asiakas ja projekti\nTyön kuvaus\nToteutunut aika\n'});
    window.renderHours(root,drafts,api);
    const card=document.getElementById(key);card.open=true;card.scrollIntoView();
  };
  const check=add(create,'button','Näytä Odoon testiin kirjatut tunnit','button secondary');
  const dayResult=add(root,'p','','hours-match-status');
  dayResult.style.whiteSpace='pre-line';
  dayResult.setAttribute('aria-live','polite');
  check.onclick=async()=>{
    const date=picker.value;
    if(!date)return;
    check.disabled=true;dayResult.textContent='Haetaan päivän kirjauksia…';
    try {
      const result=await api('/api/odoo/day?date='+encodeURIComponent(date));
      dayResult.textContent='Odoo · testi · '+date+'\n'+result.message;
    } catch {dayResult.textContent='Tietoja ei saatu Odoon testiympäristöstä.';}
    finally {check.disabled=false;}
  };
  const match=add(root,'button','Täsmäytä Odoon testitietoihin','button secondary');match.type='button';
  add(root,'p','Valitun kuukauden ehdotukset perustuvat Odoon testiprojekteihin ja tehtäviin. Tunnit jäävät luonnoksiksi tälle laitteelle.','hours-match-origin');
  const offline=add(root,'button','Täsmäytä paikallisesti','button secondary');
  offline.type='button';
  add(root,'p','Paikallinen täsmäytys käyttää aiemmin haettuja projektien ja tehtävien tietoja ilman verkkoyhteyttä.','hours-match-origin');
  const matchStatus=add(root,'p','','hours-match-status hours-match-result');matchStatus.setAttribute('aria-live','polite');
  match.onclick=()=>runMatch(false);
  offline.onclick=()=>runMatch(true);
  async function runMatch(local){
    if(!picker.value){matchStatus.textContent='Valitse ensin työpäivä.';return;}
    const month=picker.value.slice(0,7), keys=drafts.hours().map(([key])=>key).filter(key=>key.slice(6,13)===month);
    if(!keys.length){matchStatus.textContent='Valitulle kuukaudelle ei ole luonnoksia.';return;}
    offline.disabled=match.disabled=true;matchStatus.textContent='Tallennetaan paikallisia tuntimuistiinpanoja…';
    let resume;
    try{
      await drafts.settle(keys);const snapshot=new Map(keys.map(key=>[key,JSON.stringify(drafts.get(key))]));
      const versions=drafts.versionSnapshot(keys);resume=drafts.pause(keys);
      matchStatus.textContent='Täsmäytetään kuukauden tuntirivejä…';
      const result=await api('/api/odoo/match',{method:'POST',body:JSON.stringify({month,versions,offline:local})});
      drafts.applyMatched(result.rows,snapshot);
      window.renderHours(root,drafts,api);
      const status=root.querySelector('.hours-match-result');
      status.textContent=`${month} · ${local?'Paikallinen SQLite':'Odoon testiympäristö → SQLite'} · ${Number(result.matched)||0} projekti- ja tehtäväehdotusta, ${Number(result.unresolved)||0} avointa riviä. Tunnit jäivät luonnoksiksi.`;
    }catch(error){matchStatus.textContent=`Täsmäytys ei onnistunut: ${error.message}`;}
    finally{if(resume)resume();offline.disabled=match.disabled=false;}
  };
  for(const [key,data] of rows){
    const card=add(root,'details','','panel');card.id=key;
    const day=new Date(key.slice(6)+'T12:00:00').toLocaleDateString('fi-FI',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    const summary=add(card,'summary',day+' · '+(data.title||'Oma luonnos'));

    const area=add(card,'textarea','','line-input');area.value=data.text;area.rows=16;
    area.setAttribute('aria-label','Tuntiluonnos '+day);

    const sourceList=add(card,'div','','workspace-hours-actions');
    const renderRows=()=>{
      sourceList.replaceChildren();
      const lines=workspaceSource.hours(key,drafts.get(key),drafts.versionSnapshot([key])[key]);
      for(const [index,line] of lines.entries()){
        if(line.match==='suggested' && line.refs.some(r=>r.system==='odoo_test'&&r.kind==='task')){
          add(sourceList,'p',line.title+' · Ehdotus testitiedoista · '+line.project+' → '+line.task,'hours-match-origin');
        }
        const link=add(sourceList,'button','Avaa työnäkymässä · '+line.title,'text-button');
        link.type='button';
        link.onclick=async()=>{
          try {
            await drafts.settle([key]);
            const source=workspaceSource.hours(key,drafts.get(key),drafts.versionSnapshot([key])[key])[index];
            if(source)window.openWorkspace(source);
          } catch(error){matchStatus.textContent=error.message;}
        };
      }
    };
    card.ontoggle=()=>{if(card.open)renderRows();};
    area.oninput=()=>{drafts.put(key,{...data,text:area.value});};
    area.addEventListener('blur',()=>{if(!sourceList.matches(':hover'))renderRows();});

  }
};
