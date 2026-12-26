(() => {
  'use strict';
  const config=window.scratchpadWebConfig;
  const local=(path,options)=>window.scratchpadLocal.api(path,options);
  const read=key=>local('/local/cache/'+key);
  const put=(key,value)=>local('/local/cache/'+key,{method:'POST',body:JSON.stringify(value)});
  const google=window.createGoogleWeb({read,put,config:{clientId:config.google}});
  const odoo=window.createOdooWeb({read,put,config:{relay:true}});
  let archive=null;
  async function connectArchive(token){
    const repo=new URL(config.archive);
    const owner=repo.pathname.split('/')[1];
    const request=(url,options)=>{
      const target=new URL(url);
      if(target.origin!==repo.origin)throw Error('Arkiston osoite vaihtui.');
      if(config.relay){
        options.headers['X-Scratchpad-Archive']=config.archive;
        url='/relay/gitea'+target.pathname+target.search;
      }
      return fetch(url,{...options,redirect:'error',cache:'no-store',credentials:'omit'});
    };
    const candidate=window.createGiteaWeb({read:request,put:request,config:{baseUrl:repo.origin,owner,token},google});
    const connected=await candidate.connect();
    const binding=JSON.stringify([repo.href,connected.id]);
    const bound=await read('archive-web-repo');
    if(bound && bound!==binding)throw Error('Arkisto vaihtui. Avaa erillinen Chrome-profiili.');
    if(!bound)await put('archive-web-repo',binding);
    archive=candidate;
  }
  async function remote(url,options){
    switch(url.pathname){
      case '/api/calendar/refresh': return google.calendar(url.href,options);
      case '/api/drive': {
        const input=JSON.parse(options.body);
        if(input.action==='refresh' && !archive)return google.list(input);
        if(input.action==='open'){
          const existing=archive && await archive.drive(input);
          return existing || google.download(input);
        }
        if(!archive)throw Error('Avaa Yhteydet ja yhdistä yksityinen Gitea.');
        return archive.drive(input);
      }
      case '/api/chromeos/hours': {
        const month=url.searchParams.get('month');
        if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Valitse kuukausi.');
        const result=await odoo.catalog();
        const previous=await read('odoo-source-'+month);
        const rows=new Map((previous?.rows||[]).map(row=>[row.key,row]));
        for(const row of await local('/api/drafts'))if(row.key.startsWith('hours:'+month+'-'))rows.set(row.key,row);
        return {owner:result.owner,projects:result.projects,rows:[...rows.values()],calendar:previous?.calendar||[],catalogUpdated:new Date().toISOString()};
      }
      default: throw Error('Toiminto ei ole käytettävissä selainyhteydellä.');
    }
  }
  function setup(panel,add){
    const button=(name,action)=>{
      const b=add(panel,'button',name);
      b.onclick=async()=>{
        b.disabled=true;
        status.textContent='Yhdistetään…';
        try {status.textContent=await action()}
        catch(error){status.textContent=error.message==='Failed to fetch'?'Yhteys ei onnistunut. Tarkista verkko ja palvelun sallimat selainosoitteet.':error.message}
        finally{b.disabled=false}
      };
    };
    add(panel,'p','Työtila säilyy tällä laitteella tässä Chrome-profiilissa ja osoitteessa. Siirrä työ toiselle laitteelle valinnasta Varmistus ja palautus. Kirjautuminen on voimassa tässä ikkunassa. Tiedot päivitetään omasta pyynnöstäsi.');
    panel.classList.add('service-settings');
    const status=add(panel,'p','');
    status.setAttribute('role','status');
    if(config.google)button('Valitse Google-työtili',async()=>{await google.connect();return 'Google-tili vahvistettu. Voit päivittää kalenterin ja Driven.'});
    else add(panel,'p','Googlen selainkirjautumista ei ole määritetty tälle sivustolle.');
    button('Yhdistä Odoo-testiin',async()=>{await odoo.connect();return 'Odoo-tili vahvistettu. Päivitä projektit ja tehtävät tuntikirjauksissa.'});
    let key;
    if(config.archive){
      const label=add(panel,'label','Gitean käyttöavain · '+config.archive);
      key=add(label,'input','');key.type='password';key.autocomplete='off';
      button('Yhdistä yksityiseen Giteaan',async()=>{
        const token=key.value.trim();key.value='';
        await connectArchive(token);return 'Yksityinen Gitea-arkisto vahvistettu.';
      });
    }else add(panel,'p','Tälle sivustolle ei ole määritetty yksityistä Gitea-arkistoa.');
    button('Katkaise yhteydet',async()=>{
      if(key)key.value='';
      archive?.disconnect();archive=null;odoo.disconnect();await google.disconnect();
      return 'Yhteydet katkaistu. Paikallinen työtila säilyy.';
    });
    panel.addEventListener('close',()=>{if(key)key.value=''});
  }
  async function hourCommit(options){
    const key='odoo-receipts';
    if(options.method!=='POST')return await read(key)||[];
    return navigator.locks.request(key, async()=>{
      const {id,version,action}=JSON.parse(options.body);
      const receipts=await read(key)||[];
      const prior=receipts.find(r=>r.id===id);
      const verify=action==='verify';
      if(!['verify','preview','commit'].includes(action) || prior?.status==='confirmed' ||
          verify!==(prior?.status==='pending') || (verify && prior.version!==version) ||
          (action==='commit' && (prior?.version!==version || prior.status!=='ready')))
        throw Error('Avaa kirjaus uudelleen ja tarkista sen tila.');
      const rows=await local('/api/workspace');
      const row=rows.find(r=>r.kind==='hours' && r.id===id && r.version===version);
      let entry=prior?.entry, owner=prior?.owner;
      if(!verify){
        if(!row || row.excluded || rows.some(r=>r.kind==='hours' && r.sourceId===id) ||
           !row.body?.trim() || !Number.isInteger(row.minutes) || row.minutes<1 || !row.date)
          throw Error('Tarkista työpäivä, kuvaus ja toteutuneet minuutit.');
        const source=await read('odoo-source-'+row.date.slice(0,7));
        owner=source?.owner;
        if(!owner?.employeeId)throw Error('Päivitä kuukauden Odoo-luettelo.');
        const ref=kind=>{
          const refs=row.refs?.filter(r=>r.system==='odoo_test' && r.kind===kind)||[];
          if(!refs.length)return null;
          if(refs.length!==1 || !(Number(refs[0].id)>0))throw Error('Tarkista Odoo-kohdistus.');
          return Number(refs[0].id);
        };
        const project_id=ref('project'),task_id=ref('task');
        const project=source.projects.find(p=>p.id===project_id);
        if(!project || (task_id && !project.tasks.some(t=>t.id===task_id)))throw Error('Valitse oman luettelon projekti ja mahdollinen tehtävä.');
        entry={date:row.date,project_id,task_id,minutes:row.minutes,description:row.body.trim()};
        if(action==='commit' && JSON.stringify(entry)!==JSON.stringify(prior.entry))throw Error('Esikatsele uudelleen.');
      }
      const save=async result=>{
        const receipt={id,version,entry,owner,...result};
        await put(key,[receipt,...receipts.filter(r=>r.id!==id)]);
        return receipt;
      };
      let pending;
      try{
        const result=await odoo.publish({action,entry,owner,preview:prior?.message,odooId:prior?.odooId},async odooId=>{
          const latest=await local('/api/workspace');
          if(!odooId && (!latest.some(r=>r.id===id && r.version===version && !r.excluded) ||
              latest.some(r=>r.kind==='hours' && r.sourceId===id)))
            throw Error('Kirjaus muuttui. Esikatsele uudelleen.');
          pending=await save({status:'pending',odooId,message:'Tarkista kirjaus ennen jatkamista.'});
        });
        return await save(result);
      }catch(error){
        if(pending)return pending;
        throw error;
      }
    });
  }
  window.scratchpadWeb={setup,remote,hourCommit,holidays:date=>google.holidays(date,config.holidays)};
})();
