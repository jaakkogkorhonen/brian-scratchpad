(() => {
  "use strict";
  const local = (path,options) => window.scratchpadLocal.api(path,options);
  const put = (key,value) => local("/local/cache/"+key,{method:"POST",body:JSON.stringify(value)});
  const hours = window.scratchpadHours?.wrap?.(local);
  const web = window.scratchpadWebConfig?.bridge ? null : window.scratchpadWeb;
  let google, session, connecting;
  const fail = (status,message,data) => Object.assign(new Error(message), {status,data});
  async function getSession(){
    const response = await fetch('/api/chromeos/session',{cache:'no-store',redirect:'error'});
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json"))
      throw fail(response.status,"Avaa Yhteydet ja yhdistä työtilan palvelut.");
    const next = await response.json();
    if (!next.token || !next.identity) throw fail(403,"Yhteyttä ei voitu varmistaa.");
    const bound=await local('/local/cache/bridge-profile');
    if(bound && bound!==next.identity) throw fail(409,"Palvelun käyttäjäprofiili vaihtui. Avaa erillinen Chrome-profiili.");
    if (!bound) await put("bridge-profile",next.identity);
    return next;
  }
  async function connect(){
    if(!connecting) connecting=getSession().then(result=>session=result).finally(()=>connecting=null);
    return connecting;
  }
  async function remote(path,options={}){
    const url=new URL(path,location.href);
    if(url.origin!==location.origin || !['/api/connections/odoo','/api/calendar','/api/calendar/refresh','/api/chromeos/hours','/api/chromeos/nonworking','/api/drive','/api/local-catalog'].includes(url.pathname))
      throw fail(403,"Yhteys ei tue tätä toimintoa.");
    if(web)return web.remote(url,options);
    const {token,webGoogle}=session || await connect();
    const headers={'X-Scratchpad':token,'Content-Type':'application/json'};
    if(webGoogle && (url.pathname==='/api/calendar/refresh' || (url.pathname==='/api/drive' && ['refresh','fetch','publish'].includes(JSON.parse(options.body).action)))){
      if(!google || Date.now()>=google.until) throw fail(401,"Kirjaudu työtilin Google-yhteyteen uudelleen.");
      headers.Authorization='Bearer '+google.access;
    }
    const response=await fetch(url,{method:options.method || 'GET',body:options.body,headers,cache:'no-store',redirect:'error'});
    const data=response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
    if(!response.ok){
      if(response.status===401) session=null;
      throw fail(response.status,data?.message || data?.error || 'Yhteys epäonnistui. Tarkista Yhteydet.',data);
    }
    if(!data)throw fail(502,'Palvelu ei palauttanut odotettua vastausta.');
    return data;
  }
  async function api(path,options={}){
    if(web && path==='/api/hour-commit') return web.hourCommit(options);
    if(path==='/api/drive') return window.scratchpadDocuments.api(path,options);
    if(/^\/api\/local-(catalog|decision|match|import)(\?|$)/.test(path))
      return (hours || window.scratchpadHours.api)(path,options);
    if(path.startsWith('/api/calendar/refresh?') && options.method==='POST'){
      const date=new URL(path,location.href).searchParams.get('date');
      const key='calendar:'+date;
      let result;
      try {result=await remote(path,options);}
      catch(error){
        if(error.status===403 && error.data?.date===date){
          await put(key,null);
          error.data={date,events:[],verifiedAt:''};
        }else if(error.data?.date===date && error.data?.verifiedAt){
          const cached=await local('/local/cache/'+key);
          if(!cached || cached.verifiedAt<error.data.verifiedAt) await put(key,error.data);
          else error.data=cached;
        }
        throw error;
      }
      if(result.date!==date || !result.verifiedAt || !Array.isArray(result.events))
        throw fail(502,'Päivän tietoja ei voitu vahvistaa.');
      await put(key,result);
      const days=web ? {...await local('/local/cache/nonworking'),[date]:false,...result.nonworking} : await remote('/api/chromeos/nonworking');
      await put("nonworking",days);
      if(web && !options.followUp){
        try {
          const holidays=await web.holidays(date);
          await local('/local/holidays',{method:'POST',body:JSON.stringify(holidays)});
          await put('holiday-warning',null);
        } catch(error) {
          // A separate calendar may be unavailable even if the primary calendar worked.
          await put('holiday-warning','Pyhäpäivien päivitys ei onnistunut. '+error.message);
        }
      }
      return local('/api/calendar?date='+date);
    }
    return local(path,options);
  }
  function setup(container){
    const add=(parent,tag,text)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el};
    const panel=add(document.body,'dialog','');
    panel.className='local-backup';
    panel.setAttribute('aria-label','Yhteydet');
    const close=add(panel,'button','Sulje');
    close.onclick=()=>panel.close();
    add(panel,'h2','Yhteydet');
    if(web){
      web.setup(panel,add);
      add(container,'button','Yhteydet').onclick=()=>panel.showModal();
      return;
    }
    add(panel,'p','Yhdistä tähän profiiliin kalenteri, Oma Drive, yksityinen Gitea ja Odoon testiluettelo. Tiedot haetaan vasta omasta pyynnöstäsi.');
    const form=add(panel,'form','');
    const label=add(form,'label','Käynnistimen kertakoodi ');
    const code=add(label,'input','');
    code.name='code';code.type='password';code.autocomplete='one-time-code';code.maxLength=16;
    code.required=true;
    add(form,'button','Yhdistä');
    const status=add(panel,'p','');
    status.setAttribute('role','status');
    const login=add(panel,'button','Valitse Google-työtili');
    login.hidden=true;
    const odoo=add(panel,'button','Kirjaudu Odoo-testiin');
    odoo.hidden=true;
    odoo.onclick=async()=>{
      odoo.disabled=true;
      status.textContent='Avataan Odoo-testin kirjautuminen…';
      try {
        const {authorize}=await remote('/api/connections/odoo',{method:'POST'});
        const url=new URL(authorize);
        if(url.origin!=='https://gateway.test.gcp.gapps.fi'||url.pathname!=='/authorize')
          throw Error('Kirjautumisosoitetta ei voitu varmistaa.');
        if(panel.open && session){
          status.textContent='';
          const link=add(status,'a','Jatka työtilillä. Palaa sitten Tuntikirjauksiin ja päivitä projektit ja tehtävät.');
          link.href=url.href;
          link.target='_blank';
          link.rel='noopener noreferrer';
        }
      }catch(error){status.textContent=error.message;}
      finally{odoo.disabled=false;}
    };
    const disconnect=add(panel,'button','Katkaise yhteys');
    disconnect.hidden=true;
    disconnect.onclick=async()=>{
      await fetch('/api/chromeos/logout',{method:'POST',headers:{'X-Scratchpad':session.token}});
      google=session=null;
      login.hidden=odoo.hidden=disconnect.hidden=true;
      form.hidden=false;
      status.textContent='Yhteys katkaistu. Paikallinen työtila säilyy.';
    };
    login.onclick=()=>{
      window.google.accounts.oauth2.initTokenClient({
        client_id:session.webGoogle,
        scope:'https://www.googleapis.com/auth/calendar.events.readonly https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/documents',
        callback:async response=>{
          google=null;
          if(!response.access_token){status.textContent='Google-yhteyttä ei avattu.';return;}
          try {
            const auth=await fetch('/api/chromeos/google',{method:'POST',cache:'no-store',redirect:'error',headers:{'X-Scratchpad':session.token,Authorization:'Bearer '+response.access_token}});
            if(!auth.ok)throw Error();
            google={access:response.access_token,until:Date.now()+1000*(Number(response.expires_in)-60)};
            status.textContent='Google-työtili vahvistettu.';
          } catch {status.textContent='Tiliä ei voitu vahvistaa tähän profiiliin.';}
        }
      }).requestAccessToken({prompt:'select_account'});
    };
    async function check(){
      const result=await connect();
      form.hidden=true;disconnect.hidden=false;
      odoo.hidden=!['localhost','127.0.0.1'].includes(location.hostname);
      status.textContent='Yhteys sovittimeen avattu. Valitse palvelusta päivitettävä tieto.';
      if(result.webGoogle){
        if(!window.google?.accounts?.oauth2){
          const script=document.createElement('script');
          script.src='https://accounts.google.com/gsi/client';
          await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script)});
        }
        login.hidden=false;
      }
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      const body=new URLSearchParams({code:code.value});code.value='';
      try{
        const res=await fetch('/unlock',{method:'POST',body,redirect:'manual'});
        if(res.type!=='opaqueredirect' && res.status!==303)throw Error();
        await check();
      }catch(err){status.textContent=err.message || 'Yhteys ei auennut. Tarkista sovitin ja kertakoodi.';}
    };
    add(container,'button','Yhteydet').onclick=async()=>{
      panel.showModal();
      try{await check()}catch(err){status.textContent=err.status===401?'Kirjoita sovittimen kertakoodi.':err.message;}
    };
  }
  window.scratchpadConnections={api,remote,setup};
})();
