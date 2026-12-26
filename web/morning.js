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
    const baseMinutes = Number.isFinite(Number(morning.availableMinutes)) ? Number(morning.availableMinutes) : 0;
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
    const dates=el('div','calendar-date-controls');
    const picker=el('input','calendar-date-input');picker.type='date';picker.value=date;picker.setAttribute('aria-label','Suunnittelupäivä');
    function change(target){
      if(target===date)return;

      ctx.changeDate(target);
    }
    picker.onchange=()=>{if(picker.value)change(picker.value)};
    for(const [text,target] of [['Edellinen työpäivä',ctx.plan.previous],['Seuraava työpäivä',ctx.plan.next],['Palaa oletuspäivään','']]){
      const button=el('button','button secondary small',text);button.onclick=()=>change(target);dates.append(button);
    }
    dates.prepend(picker);wrap.append(dates);
    wrap.append(el('p','work-result','Suunnitelma ja tapaamiset koskevat valittua päivää. Oletus huomioi viikonloput, tallennetut pyhäpäivät ja tiedossa olevat poissaolot.'));


    const grid = el('div', 'morning-grid');
    const main = el('div', 'morning-main');
    const side = el('aside', 'morning-side');

    const calendar=document.createElement('div');
    main.append(calendar);
    window.renderCalendar(calendar,ctx);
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
    const taskById = new Map(openItems.map((item) => [String(item.id), item]));
    if (!openItems.length) taskRows.append(el('p', 'morning-empty-copy', 'Avoimia töitä ei ole tallennettu.'));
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
      if(waiting.length){check.disabled=true;taskById.delete(id);}
      const minutes = el('input', 'morning-minutes'); minutes.type = 'number'; minutes.min = '0'; minutes.step = '15'; minutes.inputMode = 'numeric'; minutes.value = morning.allocations[id] ?? ''; minutes.placeholder = 'min'; minutes.setAttribute('aria-label', `Aikaa minuuteissa työlle ${item.title || 'Nimetön kirjaus'}`); minutes.disabled = check.disabled || !check.checked;
      check.addEventListener('change', () => {
        const selected = new Set(morning.selected);
        if (check.checked) selected.add(id); else selected.delete(id);
        morning.selected = [...selected];
        minutes.disabled = check.disabled || !check.checked;
        updateTotal(); markDirty();
      });
      minutes.addEventListener('input', () => { const val = Number(minutes.value); if (minutes.value === '') delete morning.allocations[id]; else if (Number.isFinite(val)) morning.allocations[id] = Math.max(0, val); updateTotal(); markDirty(); });
      const open = el('button', 'button secondary morning-open', 'Avaa'); open.type = 'button'; open.addEventListener('click', () => ctx.open?.(item));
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
    const availableLabel = el('label', 'field-label', 'Käytettävissä, minuuttia');
    const available = el('input', 'line-input'); available.type = 'number'; available.id='morning-available';availableLabel.htmlFor=available.id; available.min = '0'; available.step = '15'; available.value = baseMinutes ? String(baseMinutes) : ''; available.placeholder = 'Esimerkiksi 360'; availableLabel.htmlFor = 'morning-available-minutes'; available.id = 'morning-available-minutes';
    const total = el('div', 'morning-time-total');
    const updateTotal = () => {
      const allocated = Object.entries(morning.allocations || {}).reduce((sum, [id, value]) => sum + (morning.selected.includes(id) && taskById.has(id) ? Number(value || 0) : 0), 0);
      const availableValue = Number(morning.availableMinutes || 0);
      total.textContent = `${allocated} min varattu · ${Math.max(0, availableValue - allocated)} min jäljellä`;
      if(allocated > availableValue) total.textContent = allocated + ' min varattu · ylitys ' + (allocated-availableValue) + ' min';
      total.classList.toggle('over', allocated > availableValue);
    };
    available.addEventListener('input', () => { morning.availableMinutes = Math.max(0, Number(available.value || 0)); updateTotal(); markDirty(); });
    timePanel.append(availableLabel, available, total);
    if (Array.isArray(ctx.tasks) && ctx.tasks.length) {
      const resumeLabel = el('label', 'field-label morning-resume-label', 'Yksityisen Gitean tehtävä');
      const resumeSelect = el('select', 'line-input');
      ctx.tasks.forEach((task) => { const option = el('option', '', task.title || task.id); option.value = task.id; resumeSelect.append(option); });
      resumeLabel.htmlFor = 'morning-resume-task'; resumeSelect.id = 'morning-resume-task';
      const resumeButton = el('button', 'button secondary morning-resume', 'Avaa paikallinen kopio'); resumeButton.type = 'button'; resumeButton.addEventListener('click', () => ctx.resume?.(resumeSelect.value));
      timePanel.append(resumeLabel, resumeSelect, resumeButton);
    }
    side.append(timePanel);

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
