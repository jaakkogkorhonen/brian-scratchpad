'use strict';
window.localMatchPanel = function (root, picker, api) {
  const el = (tag, cls = '', text = '') => {
    const n = document.createElement(tag);
    n.className = cls;
    n.textContent = text;
    return n;
  };
  const heading = el('h2', '', 'Paikallinen tuntien täsmäytys');
  root.append(heading);
  const intro = el(
    'p',
    'local-match-intro',
    'Vertaa työn tarkoitusta laskutukseen ja tallenna kohdistuspäätökset paikallisesti.',
  );
  root.append(intro);
  const actions = el('div', 'local-match-actions');
  root.append(actions);
  const run = el('button', 'button secondary', 'Täsmäytä paikallisesti');
  run.type = 'button';
  if(window.scratchpadLocal && window.scratchpadWebConfig?.bridge!==false) {
    const loadDrafts=el('button','button secondary','Hae kuukauden luonnokset ja testiluettelo');
    loadDrafts.type='button';
    loadDrafts.onclick=async()=>{
      loadDrafts.disabled=true;
      try{
        status.textContent='Haetaan valitun kuukauden lähderivit…';
        const result=await api('/api/local-import',{method:'POST',body:JSON.stringify({month:month()})});
        await load();
        status.textContent='Paikalliseen työtilaan haettu '+result.days+' päivän luonnokset ja '+result.projects+' projektia Odoon testiluettelosta.';
      } catch(err){status.textContent=err.message;} finally{loadDrafts.disabled=false;}
    };
    actions.append(loadDrafts);
  }
  actions.append(run);
  const refresh = el('button', 'button secondary', 'Päivitä projektit ja tehtävät');
  refresh.type = 'button';
  actions.append(refresh);
  const status = el('p', 'local-match-status');
  status.setAttribute('aria-live', 'polite');
  root.append(status);
  let catalogUpdated = '';
  function showStatus(state, message, action = '', detail = '') {
    if (window.scratchStatus?.render) {
      window.scratchStatus.render(status, { state, message, action, detail });
      return;
    }
    status.textContent = message + (action ? ' ' + action : '');
    if (detail) {
      const disclosure = el('details', 'local-match-error-detail');
      disclosure.append(el('summary', '', 'Lisätiedot'), el('p', '', detail));
      status.append(disclosure);
    }
  }
  function catalogFailure(error) {
    const when = catalogUpdated ? ' Viimeisin onnistunut luettelohaku: ' + new Date(catalogUpdated).toLocaleString('fi-FI') + '.' : '';
    showStatus('error', 'Projektien ja tehtävien luettelon päivitys ei onnistunut.' + when,
      'Tarkista yhteys ja yritä päivitystä uudelleen.', error?.message || '');
  }
  const totals = el('div', 'local-match-totals');
  root.append(totals);
  const pivotTable = el('div', 'local-match-pivot-table');
  root.append(pivotTable);
  const list = el('div', 'local-match-list');
  root.append(list);
  const purposeNames = {
    internal: 'Sisäinen',
    learning: 'Oppiminen',
    presales: 'Ennakkomyynti',
    marketing: 'Markkinointi',
    managed: 'Hallittu palvelu',
    customer: 'Asiakastyö',
    unknown: 'Tuntematon',
  };
  const billingNames = {
    billable: 'Laskutettava',
    nonbillable: 'Ei laskutettava',
    unknown: 'Tuntematon',
  };
  let records = [];
  let state = null,
    projects = [];
  const select = (label, items, value) => {
    const wrap = el('label', 'local-match-field', label);
    const s = document.createElement('select');
    for (const [v, t] of items) {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = t;
      s.append(o);
    }
    s.value = value ?? '';
    wrap.append(s);
    return [wrap, s];
  };
  function month() {
    return picker.value.slice(0, 7);
  }
  function render(result) {
    state = result || { rows: [], projects: [] };
    projects = state.projects || [];
    list.replaceChildren();
    totals.replaceChildren();
    pivotTable.replaceChildren();
    const rows = state.rows || [], counted = rows.filter((r) => !r.excluded),
      projectCount = counted.filter((r) => r.projectId).length,
      taskCount = counted.filter((r) => r.taskId).length,
      open = counted.length - projectCount;
    for (const text of [
      `${counted.length} riviä`,
      `${projectCount} projektikohdistusta`,
      `${taskCount} tehtäväkohdistusta`,
      `${open} avointa`,
    ])
      totals.append(el('span', 'local-match-count', text));
    if (state.elapsedMs > 0)
      totals.append(el('span', 'local-match-time', `${Number(state.elapsedMs)} ms`));
    const categories = [
        'internal',
        'learning',
        'presales',
        'marketing',
        'managed',
        'customer',
        'unknown',
      ],
      billings = ['billable', 'nonbillable', 'unknown'];
    const mins = (r) => (Number.isFinite(Number(r.minutes)) ? Number(r.minutes) : 0);
    const totalMinutes = counted.reduce((n, r) => n + mins(r), 0);
    pivotTable.append(el('p', 'local-match-total', `Toteutuneet minuutit yhteensä: ${totalMinutes}`));
    const metrics = billingMeasures(counted);
    for (const [label, m] of [
      ['Sisäisen työn laskutettava osuus', metrics.internal],
      ['Asiakastyön laskuttamaton osuus', metrics.customer],
    ]) {
      const measured =
        m.percent == null
          ? 'Ei vielä mitattavissa'
          : m.percent.toLocaleString('fi-FI', { maximumFractionDigits: 1 }) +
            ' % (' +
            m.selected +
            ' / ' +
            m.known +
            ' min)';
      pivotTable.append(
        el(
          'p',
          'local-match-total',
          label +
            ' · ' +
            measured +
            ' · Laskutettavuus avoin ' +
            m.pending +
            ' / ' +
            m.count +
            ' rivillä · Toteuma puuttuu ' +
            m.missing +
            ' / ' +
            m.count +
            ' riviltä.',
        ),
      );
    }
    const table = document.createElement('table');
    table.className = 'local-match-grid';
    const head = document.createElement('tr');
    head.append(el('th', '', 'Tarkoitus'));
    for (const b of billings)
      head.append(
        el(
          'th',
          '',
          { billable: 'Laskutettava', nonbillable: 'Ei laskutettava', unknown: 'Tuntematon' }[b],
        ),
      );
    table.append(head);
    for (const c of categories) {
      const tr = document.createElement('tr');
      tr.append(el('th', '', purposeNames[c]));
      for (const b of billings) {
        const cellRows = counted.filter(
          (r) => (r.purpose || 'unknown') === c && (r.billing || 'unknown') === b,
        );
        const n = cellRows.reduce((a, r) => a + mins(r), 0);
        tr.append(el('td', '', `${cellRows.length} riviä · ${n} min`));
      }
      table.append(tr);
    }
    pivotTable.append(table);
    if (!rows.length) {
      totals.replaceChildren();
      pivotTable.replaceChildren();
      list.append(el('p', 'local-match-empty', 'Kuukauden täsmäytystä ei ole vielä tallennettu.'));
      return;
    }
    rows.forEach((row, pos) => {
      const card = el('details', 'local-match-row');
      card.open = !row.projectId;
      const summary = el('summary', 'local-match-summary');
      summary.append(
        el(
          'strong',
          '',
          [
            row.key.slice(6).split('-').reverse().join('.'),
            row.title,
            row.project || 'Kohde avoin',
            row.task,
          ]
            .filter(Boolean)
            .join(' · '),
        ),
      );
      summary.append(
        el(
          'span',
          'local-match-meta',
          `${row.minutes == null || Number(row.minutes) === 0 ? 'Toteuma puuttuu' : `${row.minutes} min`} · tarkoitus: ${purposeNames[row.purpose] || purposeNames.unknown} · laskutus: ${billingNames[row.billing] || billingNames.unknown}`,
        ),
      );
      card.append(summary);
      const body = el('div', 'local-match-body');
      const taskInfo =
        row.projectId && !row.taskId
          ? projects.find((p) => p.id === row.projectId)?.tasks?.length
            ? 'Tehtävä valitsematta'
            : 'Projektilla ei ole avoimia tehtäviä'
          : '';
      const context = [row.project, row.task || taskInfo, row.reason.split('http')[0]]
        .filter(Boolean)
        .join(' · ');
      const parts = records.filter((h) => row.recordId && h.sourceId === row.recordId && h.kind === 'hours');
      if (parts.length) {
        const assigned = parts.reduce((n, h) => n + Number(h.minutes || 0), 0);
        body.append(
          el(
            'p',
            'local-match-meta',
            'Jatkoluonnokset · ' +
              parts.length +
              ' kpl · ' +
              assigned +
              ' min' +
              (row.minutes && assigned > row.minutes ? ' · Jaettu aika ylittää toteuman' : '') +
              '. Näitä ei lasketa toistamiseen yhteenvetoon.',
          ),
        );
      }
      if (row.overlap)
        body.append(
          el('p', 'local-match-meta', 'Päällekkäinen kalenterivaraus. Tarkista toteutunut osuus.'),
        );
      const info = el('details', '');
      info.append(
        el('summary', '', 'Lisätiedot'),
        el(
          'p',
          '',
          'Odoo-testi · ' +
            (row.projectId ? 'Projekti ' + row.projectId : 'Projekti avoin') +
            (row.taskId ? ' · Tehtävä ' + row.taskId : '') +
            ' · ' +
            row.reason,
        ),
      );
      body.append(info);
      if (context) body.append(el('p', 'local-match-evidence', context));
      const controls = el('div', 'local-match-controls');
      const pitems = [['', 'Valitse projekti'], ...projects.map((p) => [String(p.id), p.name])];
      const [pw, ps] = select('Projekti', pitems, !row.projectId ? '' : String(row.projectId));
      controls.append(pw);
      const selectedProject = () => projects.find((p) => String(p.id) === ps.value);
      const [tw, ts] = select(
        'Tehtävä',
        [
          ['', 'Valitse tehtävä'],
          ...(selectedProject()?.tasks || []).map((t) => [String(t.id), t.name]),
        ],
        !row.taskId ? '' : String(row.taskId),
      );
      controls.append(tw);
      const syncTask = () => {
        ts.disabled = !selectedProject()?.tasks.length;
        ts.options[0].textContent = ts.disabled ? 'Ei avoimia tehtäviä' : 'Valitse tehtävä';
      };
      syncTask();
      ps.onchange = () => {
        ts.replaceChildren();
        for (const [v, t] of [
          ['', 'Valitse tehtävä'],
          ...(selectedProject()?.tasks || []).map((t) => [String(t.id), t.name]),
        ]) {
          const o = document.createElement('option');
          o.value = v;
          o.textContent = t;
          ts.append(o);
        }
        syncTask();
      };
      const [bw, bs] = select(
        'Laskutus',
        [
          ['unknown', 'Tuntematon'],
          ['billable', 'Laskutettava'],
          ['nonbillable', 'Ei laskutettava'],
        ],
        row.billing || 'unknown',
      );
      controls.append(bw);
      const [uw, us] = select('Tarkoitus', Object.entries(purposeNames), row.purpose || 'unknown');
      controls.append(uw);
      const scopes = [
        ['once', 'Vain tämä rivi'],
        ...(row.series ? [['series', 'Sarja']] : []),
        ['similar', 'Samankaltaiset'],
      ];
      const [sw, ss] = select('Kohdistus', scopes, row.scope || 'once');
      controls.append(sw);
      const save = el('button', 'button primary', 'Tallenna päätös');
      save.type = 'button';
      controls.append(save);
      save.onclick = async () => {
        save.disabled = true;
        status.textContent = 'Tallennetaan päätöstä…';
        try {
          const result = await api('/api/local-decision', {
            method: 'POST',
            body: JSON.stringify({
              key: row.key,
              recordId: row.recordId,
              index: row.index,
              projectId: Number(ps.value) || 0,
              taskId: Number(ts.value) || 0,
              billing: bs.value,
              purpose: us.value,
              scope: ss.value,
              version: row.version,
            }),
          });
          records = await api('/api/workspace');
          render(result);
          status.textContent = 'Päätös tallennettu paikallisesti.';
        } catch (err) {
          showStatus('error','Päätöstä ei tallennettu.','Tarkista valinta ja yritä uudelleen.',err.message);
          save.disabled = false;
        }
      };
      body.append(controls);
      const pivots = el('div', 'local-match-pivots');
      const source = () => {
        const original=records.find((r) => r.id === row.recordId);
        if(original && (!window.scratchpadLocal || !row.decided)) return original;
        if(!window.scratchpadLocal) return null;
        const base=original || {
        id:'',date:row.key.slice(6),kind:'hours',title:row.title,project:row.project,task:row.task,
        sourceId:row.key+':'+row.index,sourceTitle:row.title,sourceVersion:row.version,
        };
        return {...base,project:row.project,task:row.task,
        refs:[...(base.refs||[]).filter(r=>r.system!=='odoo_test' || !['project','task'].includes(r.kind)),...(row.projectId?[{system:'odoo_test',kind:'project',id:String(row.projectId)}]:[]),...(row.taskId?[{system:'odoo_test',kind:'task',id:String(row.taskId)}]:[])]
      };
      };
      const pivot = el('button', 'text-button', 'Avaa tuntirivi kirjauksissa');
      pivot.type = 'button';
      pivot.onclick = () => {
        const s = source();
        if (s) window.openWorkspace(s, s.id?'edit':undefined);
      };
      pivots.append(pivot);
      const split = el('button', 'text-button', 'Tee uusi tuntiluonnos tästä');
      split.type = 'button';
      split.hidden = !!row.excluded || !row.recordId;
      split.onclick = () => {
        const s = source();
        if (s) window.openWorkspace({kind:'hours',date:s.date,title:s.title,customer:s.customer,project:s.project,task:s.task,minutes:0,body:'',sourceId:s.id,sourceTitle:s.title,sourceVersion:s.version,refs:[...(s.refs||[]).filter(r=>r.system!=='odoo_test' || !['project','task'].includes(r.kind)),...(row.projectId?[{system:'odoo_test',kind:'project',id:String(row.projectId)}]:[]),...(row.taskId?[{system:'odoo_test',kind:'task',id:String(row.taskId)}]:[])]});
      };
      pivots.append(split);
      body.append(pivots);
      card.append(body);
      list.append(card);
    });
  }
  async function load() {
    if (!picker.value) return;
    try {
      status.textContent = 'Haetaan aiempaa paikallista täsmäytystä…';
      records = await api('/api/workspace');
      const result = await api('/api/local-match?month=' + encodeURIComponent(month()));
      render(result);
      status.textContent = '';
    } catch (err) {
      showStatus('error','Aiemman täsmäytyksen luku epäonnistui.','Avaa kuukausi uudelleen.',err.message);
    }
  }
  run.onclick = async () => {
    if (!picker.value) {
      status.textContent = 'Valitse kuukausi.';
      return;
    }
    run.disabled = true;
    try {
      const started = performance.now();
      status.textContent = 'Täsmäytetään kuukauden rivejä paikallisesti…';
      const result = await api('/api/local-match', {
        method: 'POST',
        body: JSON.stringify({ month: month(), versions: {} }),
      });
      records = await api('/api/workspace');
      render(result);
      status.textContent = `Valmis · näkymä päivitetty ${Math.round(performance.now() - started)} ms`;
    } catch (err) {
      showStatus('error','Täsmäytys ei onnistunut.','Tarkista kuukauden tiedot ja yritä uudelleen.',err.message);
    } finally {
      run.disabled = false;
    }
  };
  refresh.onclick = async () => {
    refresh.disabled = true;
    status.textContent = 'Päivitetään projektit ja tehtävät…';
    try {
      const result = await api('/api/local-catalog', { method: 'POST', body: JSON.stringify(window.scratchpadLocal ? { month: month() } : {}) });
      catalogUpdated = result?.catalogUpdated || new Date().toISOString();

      await load();
      const account = result.owner?.employee ? [result.owner.employee,result.owner.company,'Odoo-testi'].join(' · ') + '. ' : '';
      showStatus('saved', account + (Number.isInteger(result?.tasks) ? 'Odoo-testin projektit ja tehtävät päivitettiin. Täsmäytä kuukausi uudelleen.' : 'Luettelo päivitetty. Täsmäytä kuukausi uudelleen.'), '');
    } catch (err) {
      if (!catalogUpdated) {
        try {
          const cached = await api('/local/cache/odoo-source-' + encodeURIComponent(month()));
          catalogUpdated = cached?.catalogUpdated || '';
        } catch (_) { /* No cached catalog timestamp is available in this storage mode. */ }
      }
      catalogFailure(err);
    } finally {
      refresh.disabled = false;
    }
  };
  picker.addEventListener('change', load);
  void load();
};
