'use strict';
window.setupRecovery = (drafts, token) => {
  const get=id=>document.getElementById(id);
  const make=get('make-backup'), download=get('download-backup'), file=get('restore-file');
  const restore=get('restore-backup'), name=get('restore-name'), result=get('recovery-result');
  let source, url;
  function select(blob,label){
    source=blob;
    get('backup-info').textContent=label;
    result.textContent='';
    restore.disabled=!source;
  }
  file.onchange=()=>{
    const chosen=file.files[0];
    select(chosen,chosen?'Palautettava tiedosto · '+chosen.name:'');
  };
  async function run(path,body,done){
    for(const field of [make,restore,file,name])field.disabled=true;
    result.textContent=body?'Tarkistetaan ja palautetaan…':'Varmistetaan…';
    try{
      await drafts.flushAll();
      if(window.driveChangesPending(get('view-drive')))
        throw new Error('Tarkista Oma Drive -luonnoksen tallennus ennen varmistusta.');
      const response=await fetch('/api/recovery/'+path,{method:'POST',headers:{'X-Scratchpad':token()},body});
      if(!response.ok)throw new Error((await response.json()).error||'Tarkista työtilan istunto.');
      await done(response);
    }catch(error){result.textContent='Toiminto epäonnistui. '+error.message;}
    finally{
      for(const field of [make,file,name])field.disabled=false;
      restore.disabled=!source;
    }
  }
  make.onclick=()=>run('export',undefined,async response=>{
    const blob=await response.blob();
    if(blob.size<100||blob.size!==Number(response.headers.get('Content-Length')))
      throw new Error('Varmistus jäi kesken.');
    if(url)URL.revokeObjectURL(url);
    url=URL.createObjectURL(blob);
    download.href=url;
    download.download='scratchpad-'+new Date().toISOString().replaceAll(':','-')+'.db';
    download.hidden=false;
    file.value='';
    select(blob,'Valittu palautukseen · '+download.download);
    result.textContent='Varmistus tarkistettu. Lataa tiedosto talteen ennen välilehden sulkemista.';
  });
  restore.onclick=()=>{
    const profile=name.value.trim();
    if(!profile){result.textContent='Anna uudelle työtilalle nimi.';return;}
    run('restore?profile='+encodeURIComponent(profile),source,async response=>{
      const data=await response.json();
      result.textContent='Palautettu työtilaan '+data.profile+'. Sulje Scratchpad ja avaa käynnistimestä tämä työtila. Nykyinen työtila säilyi ennallaan.';
    });
  };
};
