'use strict';

(() => {
  const normalize = (s) => String(s || '').toLocaleLowerCase('fi-FI').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const calendarID = (url) => {
    try {
      const encoded = new URL(url).searchParams.get('eid');
      if (!encoded) return '';
      const raw = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
      return raw.split(' ')[0] || '';
    } catch { return ''; }
  };
  const generic = new Set(['tiimi','team','sisainen','internal','yleinen','yleistyo','oma tyo','henkilokohtainen']);
  const classify = (title) => {
    const s = String(title || '').trim().toLocaleLowerCase('fi-FI').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const has = (...words) => words.some((word) => s.includes(word));
    if (has('koulutus','training','osaamisen kehitt','osaamisen','learning and development','skill development','devops-kaytanto','appops-kaytanto','toteutusvaihtoehto','uhkien mallintamisen','projektikaytantojen sparraus')) return ['learning','INT - Gapps Internal hours','Learning & development work'];
    if (has('esimyynti','pre-sales','presales','cep- ja secops','pienkehitysehdot','tyopajan agendan')) return ['presales','INT - Pre-sales',''];
    if (has('webinaari','webinar','kumppanitiimille varattu esitys','kumppanitiimin esitys','partner presentation')) return ['marketing','Growth Internal Work (5719)',''];
    if (has('palvelun yllapito','paivitysten hallin','kustannusoptimoin','tietoturvaraport','managed service','service maintenance','cloud cost optimization')) return ['managed','INT - Managed services',''];
    if (has('tiimin paivitt','daily team','tiimin yhteensovitus','tiimin koordinointi','resursointi','cloud and security team','pilvi- ja tietoturvatiimin','tiimin ratkaisujen','tiimin tyoskentelyn','tyojon','julkaisun katselmointi')) return ['internal','Delivery Internal Work (5720)',''];
    return ['unknown','',''];
  };
  function recoverMatchingText(text) {
    const lines = String(text || '').split('\n');
    const blankFields = 'Odoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____';
    const isFields = (line) => /^Odoo-projekti\s+.*?\s+Tehtävä\s+.*?\s+Toteutuneet minuutit\s+.*$/i.test(line);
    const result = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('alustava odoo_test: projekti ')) continue;
      const previousField = isFields(lines[i - 1] || '') ? lines[i - 1] : isFields(lines[i - 2] || '') && lines[i - 1]?.startsWith('alustava odoo_test: projekti ') ? lines[i - 2] : '';
      if (line.startsWith('Kohdistusehdotus (alustava odoo_test) · ') && result.length && isFields(result.at(-1)) && previousField && previousField !== blankFields) continue;
      const generatedEvidenceFollows = lines[i + 1]?.startsWith('Kohdistusehdotus (alustava odoo_test) · ') || (lines[i + 1]?.startsWith('alustava odoo_test: projekti ') && lines[i + 2]?.startsWith('Kohdistusehdotus (alustava odoo_test) · '));
      if (isFields(line) && line !== blankFields && line.includes('Toteutuneet minuutit ____') && generatedEvidenceFollows) {
        result.push(blankFields);
        continue;
      }
      result.push(line);
    }
    return result.join('\n');
  }
  function matchText(text, projects, calendar = [], allCalendar = calendar) {
    const lines = String(text || '').split('\n'), output = [], rows = [];
    let matched = 0, unresolved = 0, index = 0;
    const isFields = (line) => /^\s*Odoo-projekti\s+.*?\s+Tehtävä\s+.*?\s+Toteutuneet minuutit\s+.*$/i.test(line);
    const generated = (line) => /^\s*(?:alustava odoo_test: projekti |Kohdistusehdotus \(alustava odoo_test\))/i.test(line);
    for (let i = 0; i < lines.length;) {
      if (i > 0 && isFields(lines[i - 1]) && /^alustava odoo_test: projekti /i.test(lines[i])) { i++; continue; }
      if (i + 1 >= lines.length || !isFields(lines[i + 1])) { output.push(lines[i++]); continue; }
      const title = lines[i], fields = lines[i + 1], evidence = lines[i + 2] || '', hasEvidence = /^Kohdistusehdotus \(alustava odoo_test\)/i.test(evidence) || /^Kohdistusehdotus \(alustava odoo_test\)/i.test(lines[i + 3] || '');
      const event = calendar[index] || {};
      let ruleTitle = title;
      const domains = String(event.domains || '');
      const goNoGo = String(event.title || '').toLowerCase().startsWith('go/no go') && (domains.match(/,/g) || []).length >= 2;
      const eventDay = Date.parse(`${event.day || '2000-01-01'}T00:00:00Z`);
      const salesRelated = goNoGo && allCalendar.filter((candidate) => {
        const candidateDay = Date.parse(`${candidate.day || '2000-01-01'}T00:00:00Z`);
        const dayNumber = String(candidate.day || '').slice(8, 10);
        return candidate.salesTrack && candidate.domains === domains && candidateDay > eventDay && candidateDay <= eventDay + 31 * 86400000 && dayNumber && String(event.title).includes(dayNumber);
      }).length === 1;
      if (event.salesTrack || salesRelated) ruleTitle = `pre-sales ${ruleTitle}`;
      if (String(event.title || '').toLowerCase().includes('presenting to') && domains.includes(',')) ruleTitle = `partner presentation ${ruleTitle}`;
      let project = null, task = null, reason = '';
      const [client = '', description = ''] = title.trim().split(' · ').map((s) => s.trim());
      const [purpose, ruleProject, ruleTask] = classify(ruleTitle);
      const evidenceMatch = hasEvidence && matchEvidence(title, evidence, projects);
      const manual = /^Odoo-projekti\s+(.+?)\s+Tehtävä\s+(.+?)\s+Toteutuneet minuutit\s+(.+?)\s*$/i.exec(fields);
      const manualProjectName = manual?.[1]?.trim();
      const manualTaskName = manual?.[2]?.trim();
      const manualProject = manualProjectName && !/^_+$/.test(manualProjectName) ? projects.find((p) => normalize(p.name) === normalize(manualProjectName)) : null;
      const manualTask = manualProject && manualTaskName && !/^_+$/.test(manualTaskName) ? manualProject.tasks?.find((t) => normalize(t.name) === normalize(manualTaskName)) : null;
      if (manualProjectName && !/^_+$/.test(manualProjectName) && manualProject) {
        project = manualProject;
        task = manualTask || null;
        reason = 'Luonnoksessa nimetty Odoo-kohde.';
      }
      else if (evidenceMatch) {
        project = evidenceMatch.project;
        task = evidenceMatch.task;
        reason = 'Yksiselitteinen tilausviite ja tehtävä täsmäävät.';
      }
      else if (ruleProject) {
        const found = projects.filter((p) => normalize(p.name) === normalize(ruleProject));
        if (found.length === 1) {
          project = found[0];
          const candidates = (project.tasks || []).filter((t) => normalize(t.name) === normalize(ruleTask));
          if (candidates.length === 1) task = candidates[0];
          reason = task ? 'Otsikon sääntö ja tehtävä täsmäävät.' : 'Otsikon sääntö tunnisti projektin.';
        } else reason = 'Säännön projekti ei ole yksiselitteisesti välimuistissa.';
      }
      else if (hasEvidence || title.toLowerCase().includes('kohdistusehdotus (alustava odoo_test)')) reason = 'Aiempi ehdotus vaatii tarkistuksen.';
      else if (!description || !client || generic.has(normalize(client))) reason = 'Asiakasviite puuttuu tai on yleinen.';
      else {
        const found = projects.filter((p) => normalize(p.customer) === normalize(client));
        if (found.length === 1) {
          project = found[0];
          const candidates = (project.tasks || []).filter((t) => {
            const name = normalize(t.name), query = normalize(description);
            return name && (name === query || (` ${query} `).includes(` ${name} `));
          });
          if (candidates.length === 1) task = candidates[0];
          reason = task ? 'Asiakas ja avoin tehtävä täsmäävät.' : 'Yksi asiakkaan projekti. Tehtävä tarkistettava tarvittaessa.';
        } else reason = found.length ? 'Asiakkaalla on useita projekteja.' : 'Asiakkaan projekti ei ole välimuistissa.';
      }
      if (project && task) {
        output.push(title, fields, `alustava odoo_test: projekti ${project.name} [${project.id}], tehtävä ${task.name} [${task.id}]`);
        matched++;
      } else {
        output.push(title, fields);
        unresolved++;
      }
      const minutes = Number(/Toteutuneet minuutit\s+(\d+)/i.exec(fields)?.[1] || 0);
      rows.push({ index: index++, title, project: project?.name || '', task: task?.name || '', projectId: project?.id || 0, taskId: task?.id || 0, reason, purpose, minutes });
      i += 2;
    }
    return { text: output.join('\n'), rows, matched, unresolved };
  }
  function matchEvidence(title, evidence, projects) {
    const prefix = 'Kohdistusehdotus (alustava odoo_test) · ';
    if (!evidence.startsWith(prefix)) return null;
    const note = evidence.slice(prefix.length).split('http')[0];
    const links = [...note.matchAll(/→\s*(S\d{4,10})\s*\(projekti\s*(\d+)\),\s*[^()\n]+\((\d+)\)\./g)];
    if (links.length !== 1 || (note.match(/→/g) || []).length !== 1 || note.includes('?') || /\b(jos|vaihtoehto|tai|mikäli|ehdollinen)\b/i.test(note)) return null;
    const project = projects.find((p) => Number(p.id) === Number(links[0][2]));
    const customer = normalize(project?.customer).replace(/ oy$/, '');
    const order = normalize(links[0][1]);
    const titleBits = title.split(' · ');
    if (!project || !normalize(project.name).split(' ').includes(order) || !normalize(note).startsWith(`${customer} `)) return null;
    const client = normalize(titleBits[0]).replace(/ oy$/, '');
    let position = -1;
    const same = client === customer || (client.length >= 3 && client.length <= 6 && [...client].every((ch) => (position = customer.indexOf(ch, position + 1)) >= 0));
    const work = normalize(titleBits.slice(1).join(' '));
    const noteWork = normalize(note.split('→')[0]);
    if (!same || !work.split(' ').some((word) => word.length >= 6 && (` ${noteWork} `).includes(` ${word} `))) return null;
    const task = project.tasks?.find((t) => Number(t.id) === Number(links[0][3]));
    return task ? { project, task } : null;
  }
  function monthRows(source, projects) {
    const rows = [];
    for (const draft of source.rows || []) {
      const text = recoverMatchingText(draft.data?.text || '');
      const urls = text.split('\n').filter((line) => line.startsWith('https://www.google.com/calendar/event?'));
      const calendar = urls.map((url) => source.calendar?.find((item) => item.id === calendarID(url)) || {});
      const result = matchText(text, projects, calendar, source.calendar || []);
      rows.push(...result.rows.map((row) => ({ ...row, key: draft.key, version: draft.version, recordId: '', minutes: row.minutes, purpose: row.purpose, billing: 'unknown', excluded: false, overlap: false, series: '', event: '', scope: 'once' })));
    }
    return rows;
  }
  const remote = (path, options) => {
    const connector = window.scratchpadConnections?.remote;
    if (typeof connector !== 'function') throw new Error('Odoo-yhteyden selainvälitystä ei ole käytettävissä.');
    return connector(path, options || {});
  };
  window.chromeHoursMatching = { matchText, monthRows, classify, calendarID, recoverMatchingText };
  window.scratchpadHours = {
    wrap(api) {
      const read = key => api('/local/cache/'+key);
      const put = (key,value) => api('/local/cache/'+key,{method:'POST',body:JSON.stringify(value)});
      const subject = (row,scope) => scope==='similar' ? normalize(row.title) :
        scope==='series' ? row.series : row.recordId || row.event || [row.key,row.index,row.title].join('/');
      return async (path,options={})=>{
        const url=new URL(path,location.href);
        const input=JSON.parse(options.body || '{}');
        const month=input.month || input.key?.slice(6,13) || url.searchParams.get('month');
        if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')) throw Error('Valitse kuukausi.');
        const key='odoo-source-'+month;
        if(url.pathname==='/api/local-import' || url.pathname==='/api/local-catalog'){
          const catalog=url.pathname==='/api/local-catalog';
          if(catalog && window.scratchpadWebConfig?.bridge!==false) await remote('/api/local-catalog',{method:'POST',body:'{}'});
          const result=await remote('/api/chromeos/hours?month='+month);
          if(!Array.isArray(result.rows)||!Array.isArray(result.projects))throw Error('Lähdetiedot puuttuvat.');
          if(catalog && window.scratchpadWebConfig?.bridge!==false){
            const old=await read(key);
            result.rows=old?.rows || [];
          }
          await put(key,result);
          return {owner:result.owner,days:result.rows.length,projects:result.projects.length,tasks:result.projects.reduce((sum,p)=>sum+(p.tasks?.length||0),0)};
        }
        const start=performance.now();
        const source=await read(key) || {rows:[],projects:[]};
        const projects=source.projects;
        const rows=monthRows(source,projects);
        const records=await api('/api/workspace');
        for(const record of records.filter(r=>r.kind==='hours' && r.date?.startsWith(month+'-'))){
          const ref=kind=>Number(record.refs?.find(r=>r.system==='odoo_test' && r.kind===kind)?.id)||0;
          const inferred=matchText(record.title+'\nOdoo-projekti ____   Tehtävä ____   Toteutuneet minuutit ____',projects).rows[0];
          const project=projects.find(p=>p.id===(ref('project')||inferred?.projectId));
          const task=project?.tasks?.find(t=>t.id===(ref('task')||inferred?.taskId));
          rows.push({...inferred,recordId:record.id,title:record.title,version:record.version,key:'hours:'+record.date,index:0,
            minutes:record.minutes,billing:'unknown',purpose:inferred?.purpose||'unknown',scope:'once',reason:inferred?.reason||'Paikallinen luonnos.',
            projectId:project?.id||0,project:project?.name||'',taskId:task?.id||0,task:task?.name||'',
            excluded:!!record.sourceId && records.some(parent=>parent.id===record.sourceId && parent.kind==='hours')});
        }
        const o=source.owner;
        const decisionKey=o?.userId ? ['odoo-decisions',o.companyId,o.userId,o.employeeId].join('-') : 'odoo-decisions';
        const decisions=await read(decisionKey) || {};
        function resolve(d){
          const project=projects.find(p=>p.id===d.projectId);
          const task=project?.tasks?.find(t=>t.id===d.taskId);
          if((d.projectId&&!project)||(d.taskId&&!task))return null;
          return {projectId:d.projectId,taskId:d.taskId,project:project?.name||'',task:task?.name||'',billing:d.billing,purpose:d.purpose,scope:d.scope,decided:true,reason:'Oma aiempi kohdistuspäätös.'};
        }
        if(url.pathname==='/api/local-decision'){
          const row=rows.find(r=>r.key===input.key && r.index===input.index && (r.recordId||'')===(input.recordId||''));
          if(!row||row.version!==input.version)throw Error('Tuntirivi on muuttunut. Avaa kuukausi uudelleen.');
          if(!['once','series','similar'].includes(input.scope)||!subject(row,input.scope)||!resolve(input))throw Error('Tarkista projekti ja tehtävä.');
          decisions[input.scope+':'+subject(row,input.scope)]=input;
          if(input.scope!=='once') delete decisions['once:'+subject(row,'once')];
          if(input.scope==='similar' && row.series) delete decisions['series:'+row.series];
          await put(decisionKey,decisions);
        }
        for(const row of rows){
          for(const scope of ['once','series','similar']){
            const id=subject(row,scope);
            const d=id && decisions[scope+':'+id];
            if(!d)continue;
            Object.assign(row,resolve(d)||{projectId:0,taskId:0,project:'',task:'',reason:'Aiempi kohde ei ole enää käytettävissä.'});
            break;
          }
        }
        if(options.method==='POST') await put('odoo-match-'+month,rows);
        return {rows,projects,elapsedMs:Math.round(performance.now()-start)};
      };
    },
  };
})();
