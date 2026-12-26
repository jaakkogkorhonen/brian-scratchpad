(() => {
  'use strict';

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  window.renderMorning = function renderMorning(container, ctx) {
    const data = ctx.data || (ctx.data = {});
    const morning = data.morning || (data.morning = {});
    const date = ctx.date || new Date().toISOString().slice(0, 10);

    const listFrom = (key) => Array.isArray(morning[key]) ? morning[key].map((x) => typeof x === 'string' ? x : (x && x.text) || '') : [];
    const appendLineEditor = (parent, labelText, key, placeholder) => {
      const section = el('section', 'panel morning-panel');
      const header = el('div', 'panel-heading');
      const heading = el('div');
      heading.append(el('h2', '', labelText));
      header.append(heading);
      section.append(header);
      const rows = el('div', 'morning-lines');
      const renderRows = () => {
        rows.replaceChildren();
        const values = listFrom(key);
        values.forEach((value, index) => {
          const row = el('div', 'morning-line');
          const input = el('input', 'line-input');
          input.value = value;
          input.placeholder = placeholder;
          input.setAttribute('aria-label', `${labelText}, rivi ${index + 1}`);
          input.addEventListener('input', () => {
            const next = listFrom(key);
            next[index] = input.value;
            morning[key] = next;
            markDirty();
          });
          const remove = el('button', 'icon-button morning-remove', '×');
          remove.type = 'button';
          remove.setAttribute('aria-label', `Poista ${labelText.toLocaleLowerCase('fi')} rivi`);
          remove.addEventListener('click', () => {
            morning[key] = listFrom(key).filter((_, i) => i !== index);
            renderRows();
            markDirty();
          });
          row.append(input, remove);
          rows.append(row);
        });
      };
      const add = el('button', 'text-button', '＋ Lisää rivi');
      add.type = 'button';
      add.addEventListener('click', () => {
        morning[key] = [...listFrom(key), ''];
        renderRows();
        const inputs = rows.querySelectorAll('input');
        inputs[inputs.length - 1]?.focus();
        markDirty();
      });
      renderRows();
      section.append(rows, add);
      return section;
    };

    const allItems = Array.isArray(ctx.items) ? ctx.items : [];
    const openItems = allItems.filter((item) => item.status !== 'done');
    const deadlines = allItems.filter((item) => item.status !== 'done' && !['meeting','theirs','topic'].includes(item.kind) && item.due).sort((a, b) => String(a.due).localeCompare(String(b.due)));

    if (!morning.allocations || typeof morning.allocations !== 'object') morning.allocations = {};
    if (!Array.isArray(morning.selected)) morning.selected = [];

    container.replaceChildren();
    const wrap = el('div', 'morning-view');
    const heading = el('div', 'page-heading morning-heading');
    const headingCopy = el('div');
    headingCopy.append(el('p', 'eyebrow', new Date(date+'T12:00:00').toLocaleDateString('fi-FI',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).toLocaleUpperCase('fi')), el('h1', '', 'Aamudaily'), el('p', 'lede', 'Katso mihin jäit, valitse päivän tärkeimmät työt ja varaa niille aikaa.'));
    heading.append(headingCopy);
    const status = el('span', 'morning-save-status', 'Suunnitelma on luonnos');
    status.hidden = true;
    heading.append(status);
    wrap.append(heading);
    const dates=el('div','morning-date-controls');
    const pickerRow=el('div','morning-date-picker-row');
    const actionRow=el('div','morning-date-actions');
    const picker=el('input','calendar-date-input');picker.type='date';picker.value=date;picker.setAttribute('aria-label','Suunnittelupäivä');
    function change(target){
      if(target===date)return;

      ctx.changeDate(target);
    }
    picker.onchange=()=>{if(picker.value)change(picker.value)};
    const previous=el('button','button secondary small','Edellinen työpäivä');previous.type='button';previous.onclick=()=>change(ctx.plan.previous);
    const next=el('button','button secondary small','Seuraava työpäivä');next.type='button';next.onclick=()=>change(ctx.plan.next);
    const home=el('button','button secondary small','Palaa oletuspäivään');home.type='button';home.onclick=()=>change('');
    pickerRow.append(picker);
    actionRow.append(previous,next,home);
    dates.append(pickerRow,actionRow);wrap.append(dates);
    home.hidden = !ctx.manualDate;
    if (ctx.manualDate && typeof ctx.api === 'function') {
      const today = new Intl.DateTimeFormat('sv-SE').format(new Date());
      ctx.api('/api/workday?date='+today).then(defaultPlan => {
        if (!defaultPlan?.date) return;
        home.hidden = defaultPlan.date === date;
        home.textContent = 'Palaa päivään ' + new Date(defaultPlan.date+'T12:00:00').toLocaleDateString('fi-FI');
      }).catch(() => { /* Keep the generic return action if the local calendar is unavailable. */ });
    }
    wrap.append(el('p','work-result','Suunnitelma ja tapaamiset koskevat valittua päivää. Oletus huomioi viikonloput, tallennetut pyhäpäivät ja tiedossa olevat poissaolot.'));


    const grid = el('div', 'morning-grid');
    const main = el('div', 'morning-main');
    const side = el('aside', 'morning-side');

    const calendar=document.createElement('div');
    main.append(calendar);
    let calendarData=null;
    const yesterdayPanel = el('section', 'panel morning-panel');
    yesterdayPanel.append(el('div', 'panel-heading', 'Edellinen työpäivä · '+new Date(ctx.plan.previous+'T12:00:00').toLocaleDateString('fi-FI')));
    const yesterday = ctx.yesterday || {};
    const yBody = String(yesterday.body || yesterday.completed || yesterday.result || '').trim();
    const yNext = String(yesterday.next || '').trim();
    if (!yBody && !yNext) {
      yesterdayPanel.append(el('p', 'morning-empty-copy', 'Edelliseltä työpäivältä ei ole kirjattua tulosta.'));
    } else {
      if (yBody) { yesterdayPanel.append(el('p', 'morning-yesterday-body', yBody)); }
      if (yNext) { const next = el('p', 'work-next'); const label = el('b', '', 'Seuraavaksi: '); next.append(label, document.createTextNode(yNext)); yesterdayPanel.append(next); }
    }
    for (const [label,lines] of [['Edellisen työpäivän lupaukset',yesterday.morning?.promises],['Edellisen työpäivän esteet',yesterday.morning?.blockers]]) {
      if(lines?.length)yesterdayPanel.append(el('p','',label+' · '+lines.filter(Boolean).join(' · ')));
    }
    main.append(yesterdayPanel);

    const openPanel = el('section', 'panel morning-panel');
    const openHead = el('div', 'panel-heading');
    const openTitle = el('div'); openTitle.append(el('h2', '', 'Avoimet työt'), el('p', '', 'Valitse työt, joille varaat aikaa.'));
    openHead.append(openTitle, el('span', 'subtle-count', `${openItems.length} työtä`)); openPanel.append(openHead);
    const taskRows = el('div', 'morning-task-list');

    if (!openItems.length) taskRows.append(el('p', 'morning-empty-copy', 'Avoimia töitä ei ole tallennettu.'));
    const history=ctx.api("/api/observations?before="+date).catch(()=>null);
    openItems.forEach((item) => {
      const id = String(item.id || '');
      const row = el('div', 'morning-task-row');
      const check = el('input', 'morning-task-check'); check.type = 'checkbox'; check.checked = morning.selected.includes(id); check.setAttribute('aria-label', `Varaa aikaa työlle ${item.title || 'Nimetön kirjaus'}`);
      const copy = el('div', 'morning-task-copy'); copy.append(el('b', '', item.title || 'Nimetön kirjaus'));
      const detail = [item.next ? `Seuraavaksi: ${item.next}` : '', item.due && !['meeting','theirs','topic'].includes(item.kind) ? `Määräpäivä ${item.due}` : ''].filter(Boolean).join(' · ');
      if (detail) copy.append(el('small', '', detail));
      const waiting=workspaceSource.waiting(allItems,id);
      for(const q of waiting){
        const see=el('button','text-button','Odotan vastausta · '+q.target+' · '+q.body);
        see.type='button';see.onclick=()=>ctx.open(q);copy.append(see);
      }
      if(waiting.length){check.disabled=true;}
      const minutes = el('input', 'morning-minutes'); minutes.type = 'number'; minutes.min = '0'; minutes.step = '1'; minutes.inputMode = 'numeric'; minutes.value = morning.allocations[id] ?? ''; minutes.placeholder = 'min'; minutes.setAttribute('aria-label', `Aikaa minuuteissa työlle ${item.title || 'Nimetön kirjaus'}`); minutes.disabled = check.disabled || !check.checked;
      check.addEventListener('change', () => {
        const selected = new Set(morning.selected);
        if (check.checked) selected.add(id); else selected.delete(id);
        morning.selected = [...selected];
        minutes.disabled = check.disabled || !check.checked;
        updateTotal(); markDirty();
      });
      minutes.addEventListener('input', () => { const val = Number(minutes.value); if (minutes.value === '') delete morning.allocations[id]; else if (Number.isFinite(val)) morning.allocations[id] = Math.max(0, val); updateTotal(); markDirty(); });
      const open = el('button', 'button secondary morning-open', 'Avaa'); open.type = 'button'; open.addEventListener('click', () => ctx.open?.(item));
      workLearning.suggest(copy,item,morning,history,minutes,()=>{markDirty();updateTotal();});
      row.append(check, copy, minutes, open); taskRows.append(row);
    });
    openPanel.append(taskRows); main.append(openPanel);

    const duePanel = el('section', 'panel morning-panel');
    const dueHead = el('div', 'panel-heading'); const dueTitle = el('div'); dueTitle.append(el('h2', '', 'Lähestyvät määräajat'), el('p', '', 'Tallennettujen töiden määräpäivät.')); dueHead.append(dueTitle); duePanel.append(dueHead);
    if (!deadlines.length) duePanel.append(el('p', 'morning-empty-copy', 'Avoimilla töillä ei ole tallennettua määräpäivää.'));
    deadlines.slice(0, 8).forEach((item) => { const row = el('button', 'morning-deadline'); row.type = 'button'; const dateSpan = el('span', 'morning-deadline-date', item.due); const text = el('span', 'morning-deadline-title', item.title || 'Nimetön kirjaus'); row.append(dateSpan, text); row.addEventListener('click', () => ctx.open?.(item)); duePanel.append(row); });
    main.append(duePanel);

    side.append(appendLineEditor(side, 'Lupaukset', 'promises', 'Mitä lupasit toimittaa tai selvittää?'));
    side.append(appendLineEditor(side, 'Esteet ja avoimet kysymykset', 'blockers', 'Mikä vaatii ratkaisun tai apua?'));
    side.append(appendLineEditor(side, 'Muut tapaamiset ja omat aikavaraukset', 'appointments', 'Aika, aihe ja osallistujat'));
    side.append(appendLineEditor(side, 'Päivän tavoitteet', 'goals', 'Mikä on päivän tärkein tulos?'));

    const timePanel = el('section', 'panel morning-panel time-panel');
    const timeHead = el('div', 'panel-heading'); const timeTitle = el('div'); timeTitle.append(el('h2', '', 'Ajan käyttö'), el('p', '', 'Varaa aikaa vain valituille töille.')); timeHead.append(timeTitle); timePanel.append(timeHead);
    const bounds=el('div','plan-bounds');
    for(const [key,label,fallback] of [['workStart','Työ alkaa','09:00'],['workEnd','Työ päättyy','17:00']]){
      const wrap=el('label','field-label',label);
      const input=el('input','line-input');
      input.type='time';input.value=morning[key]??fallback;
      input.oninput=()=>{morning[key]=input.value;updateTotal();markDirty();};
      wrap.append(input);bounds.append(wrap);
    }
    const availableLabel=el('label','field-label','Oma enimmäisaika, min (valinnainen)');
    const available=el('input','line-input');
    available.type='number';available.min='0';available.id='morning-available-minutes';
    availableLabel.htmlFor=available.id;available.value=morning.availableMinutes??'';
    available.placeholder='Käytä kalenterin vapaata aikaa';
    const summary=el('div','plan-summary');
    summary.setAttribute('aria-live','polite');
    timePanel.append(bounds,availableLabel,available,summary);
    side.prepend(timePanel);
    let observations;
    history.then(days=>{observations=days;updateTotal();});
    function updateTotal(){
      const plan=dayPlan(date,calendarData,morning,allItems);
      summary.replaceChildren();
      const line=(text,cls='work-result')=>summary.append(el('p',cls,text));
      const link=(item,detail)=>{
        const btn=el('button','text-button',item.title+' · '+detail);
        btn.type='button';btn.onclick=()=>ctx.open(item);summary.append(btn);
      };
      if(!plan.valid)line('Tarkista työpäivän alku ja loppu.');
      else if(plan.free===null)line('Kalenteritiedot puuttuvat tai ovat vajaat. Anna oma enimmäisaika.');
      else line('Kalenterissa vapaana '+plan.free+' min työajan sisällä.');
      if(plan.allDay)line('Tarkista koko päivän merkinnät. Niitä ei vähennetä automaattisesti.');
      const left=plan.capacity===null?null:plan.capacity-plan.allocated;
      line(plan.allocated+' min varattu'+(left===null?'':left<0?' · ylitys '+(-left)+' min':' · jäljellä '+left+' min'),
        'morning-time-total'+(left<0?' over':''));
      if(plan.unknown)line('Valittuja töitä ilman kestoa: '+plan.unknown+'. Arvio on vajaa.');
      if(plan.capacity!==null && plan.urgent>plan.capacity)line('Erääntyvien töiden arviot ylittävät käytettävissä olevan ajan '+(plan.urgent-plan.capacity)+' minuutilla.','morning-time-total over');
      if(plan.ready.some(row=>row.selected)){
        summary.append(el('h3','','Valittujen tehtävien ja lupausten työaika'));
        if(observations===null)line('Aiempia havaintoja ei saatu ladattua.');
        else if(observations){
          const result=workLearning.forecast(observations,plan.ready,morning.groups);
          if(result.missing){
            line('Ennuste odottaa kolmea havaintoa kustakin työtyypistä.');
            for(const {item,count} of result.missing){
              line(item.title+' · '+(morning.groups?.[item.id]?.trim()?
                count+' / 3 havaintoa':'anna työtyyppi'));
            }
          }else{
            line('Tyypillinen '+result.typical+' min · varovainen '+result.cautious+' min');
            line('Työjaksoja '+result.jobs+', havaintoja '+result.observations+'. Simulaatioista 50 % ja 85 % mahtui näihin aikoihin.');
            if(plan.valid && plan.capacity!==null && result.cautious>plan.capacity)
              line('Varovainen arvio ylittää käytettävissä olevan ajan '+(result.cautious-plan.capacity)+' minuutilla.','morning-time-total over');
          }
        }
      }
      if(plan.risks.length)summary.append(el('h3','','Tarkista määräajat'));
      for(const row of plan.risks)link(row.item,row.reason);
      if(plan.blocked.length)summary.append(el('h3','','Odottaa vastausta'));
      for(const row of plan.blocked)for(const q of row.questions)link(row.item,q.target+' · '+q.body);
      summary.append(el('h3','','Aloitettavissa'));
      if(plan.first){
        const time=t=>new Date(t).toLocaleTimeString('fi-FI',{hour:'2-digit',minute:'2-digit'});
        line('Ensimmäinen vapaa väli '+plan.first.map(time).join('–')+' · käytettävissä '+plan.slot+' min');
      }
      if(!plan.ready.length)line('Ei aloitettavia tehtäviä tai lupauksia.');
      for(const {item,estimate} of plan.ready){
        const fit=plan.free===null?'':estimate<=plan.slot?' · mahtuu vapaaseen väliin':' · tarvitsee pidemmän välin';
        link(item,estimate?estimate+' min'+fit:'Kesto avoin');
      }
    }
    available.oninput=()=>{
      if(available.value==='')delete morning.availableMinutes;
      else morning.availableMinutes=Math.max(0,Number(available.value));
      updateTotal();markDirty();
    };
    window.renderCalendar(calendar,{...ctx,onCalendar:data=>{calendarData=data;updateTotal();}});
    if (Array.isArray(ctx.tasks) && ctx.tasks.length) {
      const resumeLabel = el('label', 'field-label morning-resume-label', 'Yksityisen Gitean tehtävä');
      const resumeSelect = el('select', 'line-input');
      ctx.tasks.forEach((task) => { const option = el('option', '', task.title || task.id); option.value = task.id; resumeSelect.append(option); });
      resumeLabel.htmlFor = 'morning-resume-task'; resumeSelect.id = 'morning-resume-task';
      const resumeButton = el('button', 'button secondary morning-resume', 'Avaa paikallinen kopio'); resumeButton.type = 'button'; resumeButton.addEventListener('click', () => ctx.resume?.(resumeSelect.value));
      timePanel.append(resumeLabel, resumeSelect, resumeButton);
    }


    grid.append(main, side); wrap.append(grid);
    const footer = el('div', 'morning-footer');
    const saveButton = el('button', 'button primary', 'Tallenna aamun suunnitelma'); saveButton.type = 'button';
    saveButton.addEventListener('click', async () => {
      saveButton.disabled = true;
      try {
        const snapshot=JSON.stringify(morning);
        const ok = await ctx.save?.();
        if (ok && snapshot===JSON.stringify(morning)) { container.dataset.dirty='no'; status.textContent = 'Tallennettu'; status.hidden = false; setTimeout(() => { status.hidden = true; }, 2500); }
        else { status.textContent = ok ? 'Uudemmat muutokset ovat luonnoksessa' : 'Tallennus ei onnistunut'; status.hidden = false; }
      } finally { saveButton.disabled = false; }
    });
    footer.append(saveButton); wrap.append(footer); container.append(wrap);

    function markDirty() { ctx.stash(); container.dataset.dirty='yes'; status.textContent = 'Suunnitelma on luonnos'; status.hidden = false; }
    updateTotal();

  };
})();
