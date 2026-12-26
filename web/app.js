(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const localPWA = !!window.scratchpadLocal?.api;
  if (localPWA) {
    $('#mac-recovery')?.remove();
    const profileHelp = $('#view-connections > p');
    if (profileHelp) profileHelp.textContent = 'Työtila kuuluu tähän selainprofiiliin ja sivuston osoitteeseen. Vaihda käyttäjää sulkemalla Scratchpad ja avaamalla se omassa selainprofiilissaan.';
  }
  const state = { items: [], token: '', current: null, baseline: null, view: 'home', brainTasks: [], brainEnabled: false, imported: false };
  const today = new Date();
  const dateISO = new Intl.DateTimeFormat('sv-SE').format(today);
  const dateText = new Intl.DateTimeFormat('fi-FI', { weekday: 'long', day: 'numeric', month: 'long' }).format(today);
  $('#today-label').textContent = new Intl.DateTimeFormat('fi-FI', { day: 'numeric', month: 'short' }).format(today);
  $('#meeting-date').value = dateISO;
  const escapeText = (value) => String(value || '');
  const notice = (message, error = false) => { const el = $('#notice'); el.textContent = message; el.classList.toggle('error', error); el.hidden = false; clearTimeout(notice.timer); if (!error) notice.timer = setTimeout(() => { el.hidden = true; }, 3600); };
  const api = async (path, options = {}) => {
    if (localPWA) return (window.scratchpadConnections || window.scratchpadLocal).api(path, options);
    const headers = { ...(options.headers || {}) };
    if (options.body) headers['Content-Type'] = 'application/json';
    if (state.token) headers['X-Scratchpad'] = state.token;
    const response = await fetch(path, { ...options, headers });
    let data = {};
    try { data = await response.json(); } catch (_) { /* empty response */ }
    if (!response.ok) { const error = new Error(data.message || data.error || `Pyyntö epäonnistui (${response.status})`); error.status = response.status; error.data = data; throw error; }
    return data;
  };
  const logins = $$('[data-connect]');
  const actions=logins.map(button=>{
    const provider=button.dataset.connect;
    const label=button.textContent;
    const info=document.createElement('p');
    info.setAttribute('role','status');
    const remove=document.createElement('button');
    remove.className='text-button';
    remove.textContent='Poista paikallinen valtuutus';
    remove.hidden=true;
    button.before(info);
    button.after(remove);
    remove.onclick=async()=>{
      const name=button.closest('section').querySelector('h2').textContent;
      if(!confirm(name+' · Poistetaanko valtuutus tästä työtilasta? Paikalliset tiedot säilyvät. Palvelun omat käyttöoikeudet säilyvät.'))return;
      remove.disabled=true;
      try{
        await api('/api/connections/'+provider+'/disconnect',{method:'POST'});
        $('#login-result').textContent='Paikallinen valtuutus poistettu.';
        await refreshConnections();
      }catch(error){info.textContent=error.message;}
      finally{remove.disabled=false;}
    };
    return {button,provider,label,info,remove};
  });
  async function refreshConnections(){
    if(localPWA||state.view!=='connections')return;
    try{
      const data=await api('/api/connections');
      for(const {button,provider,label,info,remove} of actions){
        const {saved,available,configured}=data[provider];
        info.textContent=(saved?'Valtuutus tallessa tällä laitteella. ':'Ei paikallista valtuutusta. ')+
          (!available?'Avaa asennettu Scratchpad-sovellus.':!configured?
          'Tuo Google-asiakastiedosto Scratchpadin asetuksissa ja tarkista valtuutukset uudelleen.':'');
        button.textContent=saved?'Kirjaudu uudelleen · '+button.closest('section').querySelector('h2').textContent:label;
        button.disabled=!available||!configured;
        remove.hidden=!saved;
        if(saved && $('#login-result a')?.dataset.provider===provider)
          $('#login-result').textContent='Valtuutus on tallessa. Tarkista toimivuus päivittämällä lähdetiedot.';
      }
    }catch(error){$('#login-result').textContent='Valtuutusten tarkistus epäonnistui. '+error.message;}
  }
  $('#refresh-connections').onclick=refreshConnections;
  window.addEventListener('focus',refreshConnections);
  logins.forEach(button => button.addEventListener('click', async () => {
    const status = $('#login-result');
    logins.forEach(b => b.disabled = true);
    status.textContent = 'Viimeistele kirjautuminen selaimessa ja palaa tähän näkymään.';
    try {
      const result = await api('/api/connections/' + button.dataset.connect, {method:'POST'});
      if (result.authorize) {
        const link = document.createElement('a');
        link.href = result.authorize;
        if(actions.find(action=>action.button===button).remove.hidden) link.dataset.provider=button.dataset.connect;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Jatka työtilillä tässä selainprofiilissa';
        status.replaceChildren(link);
        return;
      }
      status.textContent = button.dataset.connect === 'google'
        ? 'Kalenterin lukuvaltuutus tallennettu. Voit päivittää Aamudailyn.'
        : 'Odoo-kirjautuminen onnistui. Voit päivittää projektiluettelon.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      await refreshConnections();
    }
  }));
  const drafts=window.localDrafts(api,(text,info)=>{
    const globalStatus=$('#draft-status');
    const hosts=$$('[data-draft-key]').filter(el=>el.dataset.draftKey===info.key);
    for(const host of hosts) window.scratchStatus.draft(host,info.state);
    if(info.failed || (info.pending && !hosts.length)){
      window.scratchStatus.render(globalStatus,{state:info.failed?'error':'pending',message:text});
    } else globalStatus.textContent='';
  });
  window.workspaceDrafts = drafts;
  if(!localPWA)window.setupRecovery(drafts,()=>state.token);
  window.workspaceSources = async () => {

    const [events, current] = await Promise.all([api('/api/workspace/calendar'),api('/api/state')]);
    const pending = new Set();
    const items = (current.items || []).map(item => {
      const draft = drafts.get(editorKey(item));
      if (!draft || draft.version !== item.version) return item;
      pending.add(item.id);
      return draft;
    });
    const first = drafts.get('editor:scratchpad');
    if (first && !first.id && (first.title || first.body || first.next)) items.push(first);
    originals.clear();
    for (const item of items) originals.set('item:' + item.id, item);
    return [
      ...items.map(item => ({...workspaceSource.item(item), isDraft: !item.id || pending.has(item.id)})),
      ...drafts.hours().flatMap(([key,data]) => data?.text ? workspaceSource.hours(key,data,drafts.versionSnapshot([key])[key]) : []),
      ...events.map(workspaceSource.calendar),
    ];
  };
  const originals = new Map();
  const workspace = window.createWorkspace({openOriginal: id => openItem(originals.get(id)), root:$('#view-workspace'),api,notice,localOnly:localPWA});
  let opening=0;
  window.openWorkspace = async (record,kind) => {
    const request=++opening;
    showView('workspace');
    if (localPWA) await drafts.refreshEditors(() => workspace.activeDraft());
    await workspace.refresh();
    if(request===opening && state.view==='workspace') workspace.open(record,kind);
  };
  let workRows = [];
  async function recentWork(host,kind,rows) {
    try {
      const records=(rows ?? await api('/api/workspace')).filter(r=>!kind||r.kind===kind);
      if (!kind) { workRows=records; renderHome(); }
      host.replaceChildren();
      host.hidden=!records.length;
      if(!records.length)return;
      const title=document.createElement('h2');
      title.textContent=kind?'Rakenteiset tuntiluonnokset':'Viimeisimmät kirjaukset';
      host.append(title);
      for(const row of records.slice(0,kind?records.length:4)){
        const button=document.createElement('button');
        button.type='button';button.className='remote-task';
        button.textContent=[row.date&&new Date(row.date+'T12:00:00').toLocaleDateString('fi-FI'),window.workspaceLabel(row.kind),row.title,
          kind&&row.minutes?row.minutes+' min':row.next].filter(Boolean).join(' · ');
        button.onclick=()=>window.openWorkspace(row);
        host.append(button);
      }
    } catch {host.hidden=true;notice('Kirjauksia ei saatu ladattua.',true);}
  }
  window.workspaceHours = host=>recentWork(host,'hours');
  async function saveAndContinue(item,button,meeting=false,kind) {
    if(meeting && !['title','private','shared','next'].some(key=>$('#meeting-'+key).value.trim())){
      notice('Kirjoita ensin tapaamisen aihe tai havainto.',true);return;
    }
    if(!item.title && !item.body && !item.next && !item.shared){notice('Kirjoita ensin aihe tai havainto.',true);return;}
    button.disabled=true;
    try {
      const unchanged = !meeting && item.id && !drafts.get(editorKey(item)) &&
        JSON.stringify(item) === JSON.stringify(state.baseline);
      const saved=unchanged ? item : await saveItem(item,{keepEditor:true});
      if(!saved)return;
      if(!unchanged) drafts.put(meeting?'meeting':editorKey(item),null);
      if(meeting){restoreMeetingDraft();$('#meeting-preview-card').hidden=true;}
      await window.openWorkspace(workspaceSource.item(saved),kind);
    } finally { button.disabled=false; }
  }
  function bindNoteArea(selector, meeting, privateText) {
    const area = $(selector);
    return window.attachNoteEditor(area, {
      privateText,
      onPivot: (kind, selection) => window.openNotePivot({
        area, kind, selection, api, notice,
        prepare: async () => {
          const item = meeting ? meetingItem() : readForm();
          const key = meeting ? 'meeting' : editorKey(item);
          if (!item.title) item.title = item.body.trim().split(/\r?\n/)[0].slice(0,120) || 'Muistiinpano';
          const prior = state.items.find(row => row.id === item.id);
          const unchanged = prior && ['title','body','shared','next','doneWhen','due','target'].every(k => prior[k] === item[k]);
          await drafts.settle([key]);
          const saved = unchanged ? prior : await saveItem(item, {keepEditor:true});
          if (!saved) return null;
          if (meeting) {
            persistMeetingDraft(saved);
          } else {
            drafts.put(key,null);
            setEditor(saved,{fresh:true,stay:true});
          }
          return workspaceSource.item(saved);
        },
      }),
    });
  }
  const mainEditor = bindNoteArea('#field-body', false, () => state.current?.kind === 'meeting');
  bindNoteArea('#field-shared', false, false);
  bindNoteArea('#meeting-private', true, true);
  bindNoteArea('#meeting-shared', true, false);
  $('#editor-workspace').onclick=e=>saveAndContinue(readForm(),e.currentTarget);
  $('#meeting-workspace').onclick=e=>saveAndContinue(meetingItem(),e.currentTarget,true);
  const editorKey=i=>'editor:'+(i.id||i.source||'new');
  const corrFields=$$('#view-correction input, #view-correction select, #view-correction textarea');
  const asDate = (item) => item.updated ? new Date(item.updated) : new Date(0);
  const formatDate = (value) => value ? new Intl.DateTimeFormat('fi-FI', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : 'Paikallinen luonnos';
  const kindLabel = (kind) => ({ note:'MUISTIINPANO', topic:'PUHEEKSI', mine:'OMA LUPAUS', theirs:'KOLLEGAN LUPAUS', task: 'TYÖ', meeting: 'TAPAAMINEN', customer: 'ASIAKASTIETO', day: 'PÄIVÄN PÄÄTÖS' }[kind] || 'TYÖ');
  const navToggle = $('.nav-toggle');
  const sidebar = $('.sidebar');
  function toggleNav(open) {
    sidebar.classList.toggle('nav-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.textContent = open ? 'Sulje valikko' : 'Valikko';
  }
  navToggle.onclick = () => toggleNav(!sidebar.classList.contains('nav-open'));
  sidebar.addEventListener('keydown', event => {
    if (event.key === 'Escape' && sidebar.classList.contains('nav-open')) {
      toggleNav(false);
      navToggle.focus();
    }
  });
  $('.brand').onclick = event => {
    event.preventDefault();
    showView('home');
  };
  function showView(name, driveID) {
    if(state.view!==name) $('#notice').hidden=true;
    state.view = name;
    $$('.view').forEach((el) => { el.hidden = el.id !== `view-${name}`; });
    const mobileNav = sidebar.classList.contains('nav-open');
    toggleNav(false);
    for (const el of $$('.nav-item')) {
      const active = el.dataset.view === name ||
        (name === 'morning' && el.dataset.action === 'start-day') ||
        (name === 'day-end' && el.dataset.action === 'end-day') ||
        (name === 'editor' && el.dataset.view === 'workspace');
      el.classList.toggle('active', active);
      if (active) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    }
    if (mobileNav) navToggle.focus({preventScroll:true});
    $('#new-note-button').classList.toggle('primary', name === 'home');
    $('#new-note-button').classList.toggle('secondary', name !== 'home');
    if (name !== 'meeting') clearUndo();
    if(name==='catchup'){
      catchup.render();
      api('/api/workspace').then(records=>{
        workRows=records;
        if(state.view==='catchup')catchup.render();
      }).catch(()=>notice('Tehtäviä ei voitu ladata.',true));
    }
    if(name==='connections')void refreshConnections();
    if(name==='drive')window.renderDrive($('#view-drive'),api,driveID);
    if(name==='hours') localPWA ? renderLocalHours($('#view-hours')) : window.renderHours($('#view-hours'),api);
    if(name==='home')void recentWork($('#workspace-recent'));
    const labels = {drive:'Oma Drive', connections:'Yhteydet', workspace:'Kirjaukset', hours:'Tuntikirjaukset', catchup:'Kollegan kanssa', home: 'Päivän näkymä', editor: 'Kirjauksen muokkaus', meeting: 'Tapaamisen kirjaus', correction: 'Asiakastiedon tarkistus', morning: 'Aamudaily', 'day-end': 'Päivän päättäminen' };
    $('#crumb-current').textContent = labels[name] || labels.home;
    if (name !== 'workspace') window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function sortedOpen() { return workspaceSource.daily(state.items,workRows).filter((item) => item.status !== 'done').sort((a, b) => asDate(b) - asDate(a)); }
  function renderHome() {
    const open = planned();
    $('#work-total').textContent = `${open.length} ${open.length === 1 ? 'työ' : 'työtä'}`;
    const nowHour = new Date().getHours();
    $('#home-title').textContent = nowHour < 11 ? 'Hyvää huomenta' : nowHour < 17 ? 'Hyvää päivää' : 'Hyvää iltaa';
    const list = $('#work-list'); list.replaceChildren();
    if (!open.length) { list.append(empty('✓', 'Ei paikallisia keskeneräisiä töitä', 'Aloita valitsemalla yläreunasta Uusi kirjaus.')); }
    open.slice(0, 5).forEach((item, index) => {
      const row = document.createElement('article'); row.className = 'work-item';
      const num = document.createElement('span'); num.className = 'work-number'; num.textContent = '•';
      const content = document.createElement('div'); const h = document.createElement('h3'); h.textContent = item.title || 'Nimetön kirjaus'; content.append(h);
      const body = document.createElement('p'); body.className = 'work-result'; body.textContent = item.body || 'Ei vielä kirjattua tulosta'; content.append(body);
      if (item.next) { const next = document.createElement('p'); next.className = 'work-next'; const b = document.createElement('b'); b.textContent = 'Seuraavaksi: '; next.append(b, document.createTextNode(item.next)); content.append(next); }
      for(const q of workspaceSource.waiting(state.items,item.id)){
        const line=document.createElement('p');line.className='work-result';
        line.textContent='Odotan vastausta · '+q.target+' · '+q.body;content.append(line);
      }
      const btn = document.createElement('button'); btn.className = 'open-arrow'; btn.setAttribute('aria-label', `Avaa ${item.title || 'kirjaus'}`); btn.textContent = '›'; btn.addEventListener('click', () => openItem(item)); row.append(num, content, btn); list.append(row);
    });
    const priorities = $('#priority-list'); priorities.replaceChildren();
    if (!open.some(i=>selectedToday.includes(i.id))) { const p = document.createElement('p'); p.className = 'work-result'; p.textContent = 'Ei vielä valittuja painopisteitä.'; priorities.append(p); }
    open.filter(i=>selectedToday.includes(i.id)).forEach((item) => { const row = document.createElement('div'); row.className = 'priority-row'; const check = document.createElement('button'); check.className = 'priority-check'; check.title = 'Merkitse valmiiksi'; check.setAttribute('aria-label', `Merkitse valmiiksi: ${item.title}`); check.addEventListener('click', () => markDone(item)); const text = document.createElement('div'); const title = document.createElement('b'); title.textContent = item.next || item.title || 'Seuraava teko'; const sub = document.createElement('small'); sub.textContent = item.title || 'Oma työ'; text.append(title, sub); row.append(check, text); priorities.append(row); });
  }
  function empty(icon, title, description, buttonLabel, onClick) { const box = document.createElement('div'); box.className = 'empty-state'; const sym = document.createElement('span'); sym.textContent = icon; const h = document.createElement('b'); h.textContent = title; const p = document.createElement('p'); p.textContent = description; box.append(sym, h, p); if (buttonLabel) { const b = document.createElement('button'); b.className = 'button secondary'; b.textContent = buttonLabel; b.addEventListener('click', onClick); box.append(b); } return box; }
  async function renderLocalHours(root) {
    root.replaceChildren();
    const heading=document.createElement('h1'); heading.textContent='Tuntiluonnokset'; root.append(heading);
    const intro=document.createElement('p'); intro.className='lede'; intro.textContent='Paikalliset tuntikirjaukset säilyvät luonnoksina tällä laitteella.'; root.append(intro);
    const add=document.createElement('button'); add.type='button'; add.className='button primary'; add.textContent='＋ Uusi tuntiluonnos';
    add.onclick=()=>window.openWorkspace({kind:'hours',date:localDay(new Date())}); root.append(add);
    const picker=document.createElement('select');
    picker.setAttribute('aria-label','Täsmäytyskuukausi');
    picker.className='line-input';
    const now=new Date();
    for(let i=-12;i<=12;i++){
      const d=new Date(now.getFullYear(),now.getMonth()+i,1);
      const label=new Intl.DateTimeFormat('fi-FI',{month:'long',year:'numeric'}).format(d);
      picker.add(new Option(label,localDay(d).slice(0,7),false,i===0));
    }
    const panel=document.createElement('section');
    panel.className='panel local-match-panel';
    panel.append(picker);
    root.append(panel);
    window.localMatchPanel(panel,picker,api);
    try {
      const [records,draftRows]=await Promise.all([api('/api/workspace'),api('/api/drafts')]);
      const hours=records.filter(r=>r.kind==='hours').sort((a,b)=>(b.date||'').localeCompare(a.date||''));
      const pending=draftRows.filter(r=>r.key.startsWith('hours:')&&r.data?.text);
      if(!hours.length&&!pending.length)return;
      for(const row of hours){const button=document.createElement('button');button.type='button';button.className='remote-task';button.textContent=[row.date, row.title||'Tuntiluonnos',row.minutes?`${row.minutes} min`:''].filter(Boolean).join(' · ');button.onclick=()=>window.openWorkspace(row,'edit');root.append(button);}
      for(const row of pending){const card=document.createElement('article');card.className='panel';const title=document.createElement('h2');title.textContent=`${row.key.slice(6)} · alkuperäinen päiväkirjaus`;const body=document.createElement('p');body.textContent=row.data.text;card.append(title,body);root.append(card);}
    } catch(error) { const status=document.createElement('p');status.setAttribute('role','status');status.textContent=`Tuntiluonnoksia ei saatu ladattua: ${error.message}`;root.append(status); }
  }
  function baseItem(overrides = {}) { return { id: '', title: '', body: '', next: '', doneWhen: '', source: 'scratchpad', kind: 'task', shared: '', target: '', previous: '', status: 'open', updated: '', version: 0, due: '', ...overrides }; }
  function setEditor(item, options = {}) {
    const draft=options.fresh?null:drafts.get(editorKey(item));
    if(draft && draft.version===item.version)item=draft;
    else if(draft)notice('Uudempi kirjaus löytyi. Vanha luonnos säilyy erikseen.',true);
    state.current = structuredClone(item); state.baseline = structuredClone(item); state.imported = item.kind==='task' && item.source.startsWith('brain:');
    mainEditor.refresh();
    $('#first-use-guide').hidden = !(state.items.length === 0 && !item.id && item.source === 'scratchpad');
    $('#shared-block').hidden = item.kind !== 'meeting';
    $('#field-shared').value = item.shared || '';
    $('#field-due').value = item.due || ''; $('#field-title').value = item.title || ''; $('#field-body').value = item.body || ''; $('#field-next').value = item.next || ''; $('#field-done').value = item.doneWhen || '';
    $('#editor-kind-pill').textContent = kindLabel(item.kind); $('#editor-kind-pill').classList.toggle('done', item.status === 'done'); $('#editor-date').textContent = item.updated ? `Päivitetty ${formatDate(item.updated)}` : 'Uusi luonnos'; $('#edit-time').textContent = item.updated ? formatDate(item.updated) : 'Paikallinen luonnos';
    $('#complete-button').textContent = item.status === 'done' ? '↶ Avaa uudelleen' : '✓ Merkitse valmiiksi';
    const details = $('#detail-list'); details.replaceChildren(); [['Tila', item.status === 'done' ? 'Valmis' : 'Kesken'], ['Kohde', item.target || 'Ei kohdistettu'], ['Lähde', item.source || 'Oma kirjaus'], ['Tunniste', item.id || 'Luodaan tallennettaessa'], ['Versio', item.version || 'Uusi']].forEach(([key, value]) => { const d = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = key; const dd = document.createElement('dd'); dd.textContent = String(value); d.append(dt, dd); details.append(d); });
    $('#brain-panel').hidden = !state.brainEnabled; $('#checkpoint-panel').hidden = !state.imported || !state.brainEnabled; $('#checkpoint-message').textContent=''; $('#brain-info').replaceChildren();
    const label=$('#save-label');
    label.dataset.draftKey=editorKey(item);
    setDirty(!item.id||!!draft);
    if(draft) window.scratchStatus.draft(label,drafts.state(label.dataset.draftKey));
    if (!options.stay) showView('editor');
  }
  function readForm() { return { ...state.current, shared: $('#field-shared').value, due: $('#field-due').value, title: $('#field-title').value.trim(), body: $('#field-body').value, next: $('#field-next').value.trim(), doneWhen: $('#field-done').value.trim() }; }
  function setDirty(dirty) { $('#save-indicator').classList.toggle('dirty', dirty); delete $('#save-label').dataset.state; $('#save-label').textContent = dirty ? 'Kirjaus on luonnos' : 'Tallennettu tälle laitteelle.'; }
  function openItem(item) { if(item.record)return window.openWorkspace(item.record); if(item.source==='catchup')catchup.open(item);else setEditor(item); }
  function newNote() { setEditor(baseItem({kind:'note'})); }
  async function saveItem(item, options = {}) {
    try {
      const saved = await api('/api/save', { method: 'POST', body: JSON.stringify(item) });
      const index = state.items.findIndex((i) => i.id && i.id === saved.id); if (index >= 0) state.items[index] = saved; else state.items.unshift(saved);
      if (!options.keepEditor) setEditor(saved, { imported: state.imported }); else { state.current = structuredClone(saved); state.baseline = structuredClone(saved); }
      renderHome();
      if (state.view === 'editor') $('#notice').hidden = true;
      else notice('Tallennettu tälle laitteelle.');
      return saved;
    } catch (error) {
      if (error.status === 409) notice('Kirjausta muutettiin muualla. Päivitä näkymä ja vertaa muutoksia ennen tallennusta.', true);
      else notice('Kirjausta ei tallennettu. Tarkista tiedot ja yritä uudelleen.', true);
      return null;
    }
  }
  async function markDone(item) {
    if(item.kind==='waiting')return catchup.open(item);
    if(item.record){
      try {
        await api('/api/workspace',{method:'POST',body:JSON.stringify({...item.record,status:'done'})});
        await recentWork($('#workspace-recent'));
      } catch(e){notice('Tehtävää ei voitu sulkea. Avaa uusin versio.',true);}
      return;
    }
    const saved = await saveItem({ ...item, status: item.status === 'done' ? 'open' : 'done' }, { keepEditor: state.view === 'editor' }); if (saved && state.view === 'editor') setEditor(saved, { imported: state.imported }); }
  async function loadState() {
    try {
      if (localPWA) await drafts.refreshEditors(() =>
        state.view === 'editor' && state.current ? editorKey(state.current) : workspace.activeDraft());
      const data = await api('/api/state'); state.items = Array.isArray(data.items) ? data.items : []; state.token = data.token || ''; selectedToday=(await api('/api/daily?date='+localDay(new Date()))).data.morning?.selected||[]; $('#connection-dot').classList.add('online'); $('#connection-label').textContent = 'Paikallinen tallennus käytössä'; renderHome(); if(state.view==='catchup')catchup.render(); if(!localPWA)void loadBrain().then(remoteWork); }
    catch (error) { $('#connection-label').textContent = 'Työtilaa ei saatu avattua'; $('#connection-dot').classList.remove('online'); notice(`Työtilaa ei saatu avattua: ${error.message}`, true); }
  }
  async function loadBrain() {
    try { const data = await api('/api/brain'); state.brainEnabled = !!data.enabled; state.brainTasks = Array.isArray(data.tasks) ? data.tasks : []; const select = $('#brain-task'); select.replaceChildren(); state.brainTasks.forEach((task) => { const option = document.createElement('option'); option.value = task.id; option.textContent = task.title || task.id; select.append(option); }); $('#brain-panel').hidden = !state.brainEnabled; }
    catch (_) { state.brainEnabled = false; state.brainTasks=[]; $('#brain-panel').hidden = true; }
  }
  $('#brian-json-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      JSON.parse(raw);
      await api('/api/brian/cache', { method: 'POST', body: raw });
      notice('Brianin tiedot tallennettiin tälle laitteelle.');
    } catch (error) {
      notice(`Brian JSON -tuonti epäonnistui: ${error.message}`, true);
    }
  });
  let clearedMeeting;
  function clearUndo(){
    clearedMeeting = null;
    $('#meeting-cleared').hidden = true;
    $('#meeting-more').open = false;
  }
  function persistMeetingDraft(saved) { clearUndo(); const prior = saved || drafts.get('meeting'); const draft = { id:prior?.id || '', version:prior?.version || 0, title: $('#meeting-title').value, date: $('#meeting-date').value, target: $('#meeting-target').value, private: $('#meeting-private').value, shared: $('#meeting-shared').value, next: $('#meeting-next').value }; drafts.put('meeting',draft); }
  function restoreMeetingDraft() { try { const d = drafts.get('meeting') || {}; $('#meeting-title').value = d.title || ''; $('#meeting-date').value = d.date || dateISO; $('#meeting-target').value = d.target || ''; $('#meeting-private').value = d.private || ''; $('#meeting-shared').value = d.shared || ''; $('#meeting-next').value = d.next || ''; } catch (_) { /* ignore malformed local draft */ } }
  function meetingItem() { const prior = drafts.get('meeting'); return baseItem({ id:prior?.id || '', version:prior?.version || 0, title: $('#meeting-title').value.trim() || 'Tapaamisen jatkotoimi', body: $('#meeting-private').value, next: $('#meeting-next').value.trim(), shared: $('#meeting-shared').value, target: $('#meeting-target').value.trim(), kind: 'meeting', source: 'meeting-draft', due: $('#meeting-date').value, status: 'open' }); }
  function previewMeeting() { persistMeetingDraft(); if (!$('#meeting-shared').value.trim()) { notice('Kirjoita ensin tiimille tarkoitettu sovittu asia.', true); return; } $('#preview-meeting-title').textContent = $('#meeting-title').value.trim() || 'Tapaamisen yhteenveto'; $('#preview-meeting-target').textContent = [$('#meeting-target').value.trim() || 'Tapaamista ei ole valittu', $('#meeting-date').value].filter(Boolean).join(' · '); $('#preview-meeting-body').textContent = $('#meeting-shared').value.trim(); $('#meeting-preview-card').hidden = false; $('#meeting-preview-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  function meetingPivot() {
    return saveAndContinue(meetingItem(),$('#meeting-pivot'),true,'task');
  }
  async function saveMeetingDraft() { persistMeetingDraft(); const item = meetingItem(); item.title = item.title || 'Tapaamisen muistiinpanot'; const saved = await saveItem(item); if (saved) { drafts.put('meeting',null); restoreMeetingDraft(); $('#meeting-preview-card').hidden = true; window.openWorkspace(); } }
  function previewCorrection() {
    const company = $('#corr-company').value.trim(), country = $('#corr-country').value, source = $('#corr-source').value.trim(), field = $('#corr-field').value.trim(), oldValue = $('#corr-old').value.trim(), newValue = $('#corr-new').value.trim();
    const card = $('#comparison-card'); card.replaceChildren();
    if (![company, country, source, field, oldValue, newValue].every(Boolean)) { const error = document.createElement('div'); error.className = 'comparison-warning'; error.textContent = 'Täytä yritys, maa, lähdeviite, kenttä sekä nykyinen ja ehdotettu arvo.'; card.append(error); return; }
    const head = document.createElement('span'); head.className = 'comparison-head'; head.textContent = 'EHDOTETTU MUUTOS'; const name = document.createElement('h2'); name.className = 'comparison-company'; name.textContent = company; const meta = document.createElement('p'); meta.className = 'comparison-detail'; meta.textContent = `${country} · ${field}`; card.append(head, name, meta);
    if (oldValue === newValue) { const warning = document.createElement('p'); warning.className = 'comparison-warning'; warning.textContent = 'Arvot ovat samat. Tarkista lähde ennen kuin jatkat.'; card.append(warning); }
    const values = document.createElement('div'); values.className = 'compare-values'; [[`Nykyinen ${field}`, oldValue], ['', '→'], [`Ehdotettu ${field}`, newValue]].forEach(([label, value], i) => { if (i === 1) { const arrow = document.createElement('span'); arrow.className = 'compare-arrow'; arrow.textContent = value; values.append(arrow); } else { const box = document.createElement('div'); box.className = 'compare-value'; const small = document.createElement('small'); small.textContent = label; const strong = document.createElement('b'); strong.textContent = value; box.append(small, strong); values.append(box); } }); card.append(values);
    const ref = document.createElement('p'); ref.className = 'compare-source'; ref.textContent = `Lähdeviite: ${source}`; card.append(ref); const warning = document.createElement('div'); warning.className = 'comparison-warning'; warning.textContent = 'Tämä on paikallinen vertailu. Tarkista yritys suoraan lähdejärjestelmästä ja tee korjaus siellä omalla asiakkaallasi.'; card.append(warning);
    const save = document.createElement('button');
    save.className = 'button secondary';
    save.textContent = 'Tallenna vertailu tälle laitteelle';
    save.onclick = async () => {
      save.disabled = true;
      const result = await saveItem(baseItem({kind:'customer',title:company+' · '+field, target:company, previous:oldValue, body:country+' · '+field+' · '+oldValue+' → '+newValue+'\nLähde: '+source, next:'Tarkista muutos lähdejärjestelmässä.'}));
      if(result)drafts.put('correction',null); save.disabled = !!result;
    };
    card.append(save);
  }
  $$('.nav-item[data-view]').forEach((button) => button.addEventListener('click', () => button.dataset.view==='workspace'?window.openWorkspace():showView(button.dataset.view)));
  $$('[data-action="back"]').forEach((button) => button.addEventListener('click', () => window.openWorkspace()));
  $$('[data-action="new-task"]').forEach((button) => button.addEventListener('click', newNote));
  $('#new-note-button').addEventListener('click', newNote);
  if (localPWA) {
    $('#refresh-button').remove();
    // Coalesce bursts, but always drain a commit received during an earlier read.
    let queued = false, running = false, initialized = false, timer;
    function scheduleRefresh() {
      queued = true;
      if (!initialized || running || timer) return;
      timer = setTimeout(async () => {
        timer = null;
        running = true;
        try {
          while (queued) {
            queued = false;
            await loadState();
            await recentWork($('#workspace-recent'));
            await workspace.refreshList();
          }
        } catch {
          notice('Kirjausten päivitys ei onnistunut. Avaa Kirjaukset uudelleen.', true);
        } finally { running = false; }
      }, 80);
    }
    window.addEventListener('scratchpad-changed', scheduleRefresh);
    window.addEventListener('scratchpad-started', () => {
      initialized = true;
      if (queued) scheduleRefresh();
    }, {once:true});
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && initialized) scheduleRefresh();
    });
  } else $('#refresh-button').addEventListener('click', loadState);
  ['#field-title', '#field-body', '#field-next', '#field-done', '#field-due', '#field-shared'].forEach((selector) => $(selector).addEventListener('input', () => { setDirty(true); state.current = readForm(); drafts.put(editorKey(state.current),state.current); }));
  $('#save-button').addEventListener('click', async () => { const item=readForm(); const saved = await saveItem(item, { keepEditor: true }); if (saved) {drafts.put(editorKey(item),null);setEditor(saved, {fresh:true});} });
  $('#complete-button').addEventListener('click', async () => { const item = readForm(); item.status = item.status === 'done' ? 'open' : 'done'; const saved = await saveItem(item, { keepEditor: true }); if (saved) {drafts.put(editorKey(item),null);setEditor(saved, {fresh:true});} });
  ['#meeting-title', '#meeting-date', '#meeting-target', '#meeting-private', '#meeting-shared', '#meeting-next'].forEach((selector) => $(selector).addEventListener('input', () => { $('#meeting-preview-card').hidden=true; persistMeetingDraft(); }));
  $('#meeting-preview').addEventListener('click', previewMeeting); $('#close-meeting-preview').addEventListener('click', () => { $('#meeting-preview-card').hidden = true; }); $('#meeting-pivot').addEventListener('click', meetingPivot); $('#meeting-save-draft').addEventListener('click', saveMeetingDraft);
  $('#meeting-cancel').addEventListener('click', () => {
    if (clearedMeeting) return;
    persistMeetingDraft();
    clearedMeeting = drafts.get('meeting');
    drafts.put('meeting', null);
    restoreMeetingDraft();
    $('#meeting-preview-card').hidden = true;
    $('#meeting-cleared').hidden = false;
    $('#meeting-undo').focus();
  });
  $('#meeting-undo').addEventListener('click', () => {
    if (!clearedMeeting) return;
    drafts.put('meeting', clearedMeeting);
    restoreMeetingDraft();
    clearUndo();
    $('#meeting-title').focus();
  });
  $$('#view-correction input, #view-correction select').forEach(field=>field.addEventListener('input',()=>$('#comparison-card').replaceChildren()));
  $('#correction-preview').addEventListener('click', previewCorrection);
  $('#brain-resume').addEventListener('click', async () => { const beforeView=state.view,beforeItem=state.current; const task = $('#brain-task').value; if (!task) { notice('Valitse ensin työtilan tehtävä.', true); return; } try { const data = await api('/api/brain/resume', { method: 'POST', body: JSON.stringify({ task }) }); const imported = baseItem({ ...data.item, source: data.item.source || 'brain', status: data.item.status || 'open' }); if (state.view!==beforeView || state.current!==beforeItem) return; const action = data.action || data.item.next || 'Ei kirjattua seuraavaa tekoa'; setEditor(imported, { imported: true }); const info = $('#brain-info'); info.replaceChildren(); const verified = document.createElement('p'); verified.textContent = `Varmennettu: ${data.verified || 'aikaa ei ilmoitettu'} · Odottavia kirjauksia: ${Number(data.pending) || 0}`; const next = document.createElement('p'); next.textContent = `Jatkotoimi: ${action}`; info.append(verified, next); notice('Työn paikallinen kopio avattiin. Muutokset eivät synkronoidu automaattisesti.'); } catch (error) { notice(`Työtä ei voitu avata: ${error.message}`, true); } });
  $('#brain-checkpoint').addEventListener('click', async () => { const item = readForm(); const payload = { kind:item.kind, source:item.source, body: item.body, next: item.next }; try { const data = await api('/api/brain/checkpoint', { method: 'POST', body: JSON.stringify({ item: payload }) }); $('#checkpoint-message').textContent = data.message || 'Jatkotoimi tallennettu yksityiseen Giteaan.'; notice(data.message); } catch (error) { $('#checkpoint-message').textContent = error.message; notice(`Jatkotoimea ei voitu tallentaa: ${error.message}`, true); } });
  // Daily planning remains local. Only the explicit checkpoint action writes to Gitea.
  const remotePanel = document.createElement('section');
  remotePanel.className = 'panel remote-panel';
  remotePanel.hidden = true;
  $('.work-panel').after(remotePanel);
  function node(tag, text, cls) {
    const n = document.createElement(tag); n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function remoteWork() {
    remotePanel.replaceChildren(node('h2','Jatka Giteaan tallennettua työtä'),
      node('p','Yksityisen muistivaraston paikalliset kopiot. Avaa tehtävä tarkistaaksesi varmennusajan.', 'work-result'));
    remotePanel.hidden = !state.brainTasks.length;
    for (const task of state.brainTasks) {
      const btn = node('button',task.title,'remote-task');
      btn.addEventListener('click', () => {
        $('#brain-task').value = task.id;
        $('#brain-resume').click();
      });
      remotePanel.append(btn);
    }
  }
  let selectedToday=[];
  function planned() {
    const focus = selectedToday[0];
    return sortedOpen().sort((a,b) => Number(b.id===focus)-Number(a.id===focus) ||
      (a.due||'9999').localeCompare(b.due||'9999'));
  }
  const localDay = d => new Intl.DateTimeFormat('sv-SE').format(d);
  let dayRequest=0;
  async function dailyView(name,requested='') {
    const request=++dayRequest;
    showView(name);
    const root = $('#view-'+name);
    root.textContent='Haetaan päivän tiedot…';
    const todayKey=localDay(new Date());
    try {
      const plan=name==='morning' ? await api('/api/workday?date='+(requested||todayKey)+(requested?'&exact=1':'')) : {date:todayKey,previous:todayKey};
      const date=plan.date;
      if(request!==dayRequest||state.view!==name)return;
      const [current,previous,local,records]=await Promise.all([
        api('/api/daily?date='+date),api('/api/daily?date='+plan.previous),api('/api/state'),api('/api/workspace')
      ]);
      if(state.view!==name||request!==dayRequest)return;
      workRows=records; state.items=local.items; state.token=local.token;
      state.brainTasks=Array.isArray(local.brainTasks)?local.brainTasks:state.brainTasks;
      if(!localPWA && name!=='morning') await loadBrain();
      if(state.view!==name||request!==dayRequest)return;
      const key=name+':'+date, part=name==='morning'?'morning':'evening';
      const pending=drafts.get(key);
      if(pending) current.data[part]=pending;
      const stash=()=>drafts.put(key,current.data[part]);
      const prior=local.items.filter(i=>i.updated && localDay(new Date(i.updated))===plan.previous);
      const yesterday={...previous.data,
        body:prior.filter(i=>i.kind==='day'||i.status==='done').map(i=>[i.title,i.body].filter(Boolean).join(' · ')).join(' • '),
        next:prior.filter(i=>i.status!=='done'||i.kind==='day').map(i=>i.next).filter(Boolean).join(' • ')};
      const save=async()=>{
        if(name==='day-end' && localDay(new Date())!==date){notice('Päivä vaihtui. Avaa näkymä uudelleen.',true);return false;}
        try{
          const next=structuredClone(current);
          const snapshot=JSON.stringify(current.data[part]);
          if(name==='day-end')next.data.evening.savedAt=new Date().toISOString();
          const saved=await api('/api/daily',{method:'POST',body:JSON.stringify(next)});
          if(snapshot===JSON.stringify(current.data[part]))drafts.put(key,null);
          current.version=saved.version; if(date===localDay(new Date()))selectedToday=saved.data.morning?.selected||[]; renderHome();
          if(name==='day-end')current.data.evening.savedAt=saved.data.evening.savedAt;
          notice(name==='morning'?'Päivän suunnitelma tallennettu tälle laitteelle.':'Tarkistus tallennettu tälle laitteelle.');
          return true;
        }catch(e){notice(e.status===409?'Päivän tiedot muuttuivat muualla. Avaa näkymä uudelleen.':'Tallennus ei onnistunut.',true);return false;}
      };
      const render=name==='morning'?window.renderMorning:window.renderEvening;
      root.replaceChildren();root.dataset.dirty="no";
      render(root,{stash,items:workspaceSource.daily(state.items,records),date,data:current.data,yesterday,save,open:openItem,api,plan,manualDate:!!requested,canSwitch:()=>state.view==='morning'&&root.dataset.dirty!=='yes',changeDate:value=>dailyView('morning',value),catchup:email=>catchup.person(email),
        tasks:state.brainTasks.filter(t=>!local.items.some(i=>i.source===t.ref)),resume:id=>{$('#brain-task').value=id;$('#brain-resume').click();}});
    } catch(e){root.textContent='Päivän tietoja ei voitu avata. Yritä uudelleen.';console.error(e);}
  }
  for(const [action,view] of [['start-day','morning'],['end-day','day-end']]){
    $$('[data-action="'+action+'"]').forEach(button=>button.onclick=()=>dailyView(view));
  }
  const catchup=window.setupCatchup({drafts,works:()=>workspaceSource.daily(state.items,workRows),items:()=>state.items.concat(
      workRows.filter(r => ['promise','topic'].includes(r.kind) && r.person).map(record => ({
        ...record, record, target:record.person, kind:record.kind === 'promise' ? 'mine' : 'topic',
      }))),create:baseItem,show:showView,
    save:item=>saveItem(item,{keepEditor:true})});
  corrFields.forEach(field=>field.addEventListener('input',()=>drafts.put('correction',Object.fromEntries(corrFields.map(f=>[f.id,f.value])))));
  async function start(){
    if(localPWA){
      document.documentElement.classList.add('local-pwa');
      $$('[data-view="connections"]').forEach(el=>el.hidden=true);
      $('#brian-json-file').hidden=true; document.querySelector('label[for="brian-json-file"]')?.setAttribute('hidden','');
    }
    $('.app-shell').inert=true;
    await loadState();
    if (state.token && !localPWA) void window.setupSettings(api);
    try {
      await drafts.load();
      // An empty SQLite workspace opens directly into its first note. The same
      // stable draft key restores that note after a restart, without network access.
      const workspaceRows = state.items.length ? undefined : await api('/api/workspace');
      const firstUseKey = 'editor:scratchpad';
      if ((localPWA || state.token) && !location.hash && !state.items.length &&
          (drafts.get(firstUseKey) || (!workspaceRows.length && !drafts.hasContentExcept(firstUseKey)))) {
        newNote();
        if (drafts.get(firstUseKey)) $('#draft-status').textContent='Luonnos tallessa tällä laitteella';
      }
      void recentWork($('#workspace-recent'),undefined,workspaceRows);
      catchup.restore();
      restoreMeetingDraft();
      const corr=drafts.get('correction')||{};
      for(const field of corrFields)if(field.id in corr)field.value=corr[field.id];
      if(state.view==='hours') localPWA ? renderLocalHours($('#view-hours')) : window.renderHours($('#view-hours'),api);
    } catch {$('#draft-status').textContent='Luonnoksia ei saatu avattua. Lataa sivu uudelleen.';} finally {$('.app-shell').inert=false;}
  }
  window.openLocalDrive = id => {
    if(!localPWA || !/^[A-Za-z0-9_-]{1,256}$/.test(id))return false;
    showView('drive',id);
    return true;
  };
  function openDriveLink() {
    if (['#notes','#workspace'].includes(location.hash)) return window.openWorkspace();
    if (localPWA) {
      const note = /^#note\/([A-Za-z0-9_-]{1,256})$/.exec(location.hash);
      if (note) window.openLocalNote(note[1]);
      const drive = /^#drive\/([A-Za-z0-9_-]{1,256})$/.exec(location.hash);
      if (drive) showView('drive', drive[1]);
      return;
    }
    const match = /^#drive\/([A-Za-z0-9_-]{1,256})$/.exec(location.hash);
    if (match) showView('drive', match[1]);
  }
  window.openLocalNote = id => {
    const item = state.items.find(row => row.id === id);
    if (!item) return false;
    openItem(item);
    return true;
  };
  start().then(() => {
    openDriveLink();
    window.addEventListener('hashchange', openDriveLink);
    if(localPWA) {
      window.scratchpadLocal.started?.();
      window.dispatchEvent(new Event('scratchpad-started'));
    }
  });
})();
