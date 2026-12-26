'use strict';
window.localMatchPanel = function (root, picker, drafts, api) {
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
  actions.append(run);
  const refresh = el('button', 'button secondary', 'Päivitä projektit ja tehtävät');
  refresh.type = 'button';
  actions.append(refresh);
  const status = el('p', 'local-match-status');
  status.setAttribute('aria-live', 'polite');
  root.append(status);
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
  let splits = [];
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
    const rows = state.rows || [],
      projectCount = rows.filter((r) => r.projectId).length,
      taskCount = rows.filter((r) => r.taskId).length,
      open = rows.length - projectCount;
    for (const text of [
      `${rows.length} riviä`,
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
    const totalMinutes = rows.reduce((n, r) => n + mins(r), 0);
    pivotTable.append(el('p', 'local-match-total', `Toteutuneet minuutit yhteensä: ${totalMinutes}`));
    const metrics = billingMeasures(rows);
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
        const cellRows = rows.filter(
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
      const parts = splits.filter(
        (h) => h.sourceId === row.key + ':' + row.index && h.sourceTitle === row.title,
      );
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
              index: row.index,
              projectId: Number(ps.value) || 0,
              taskId: Number(ts.value) || 0,
              billing: bs.value,
              purpose: us.value,
              scope: ss.value,
              version: row.version,
            }),
          });
          render(result);
          status.textContent = 'Päätös tallennettu paikallisesti.';
        } catch (err) {
          status.textContent = `Päätöstä ei tallennettu: ${err.message}`;
          save.disabled = false;
        }
      };
      body.append(controls);
      const pivots = el('div', 'local-match-pivots');
      const source = () => {
        const draft = drafts.get(row.key);
        const line = workspaceSource.hours(row.key, draft, drafts.versionSnapshot([row.key])[row.key])[
          row.index
        ];
        if (
          !line ||
          line.title !== row.title ||
          row.version !== drafts.versionSnapshot([row.key])[row.key]
        ) {
          status.textContent = 'Täsmäytä muuttunut luonnos uudelleen.';
          return null;
        }
        line.project = row.project;
        line.task = row.task;
        line.minutes = Number(row.minutes) || 0;
        line.match = row.projectId ? 'suggested' : 'missing';
        line.reason = row.reason;
        line.refs = [
          ...(line.refs || []).filter((r) => r.system !== 'odoo_test'),
          ...(row.projectId
            ? [{ system: 'odoo_test', kind: 'project', id: String(row.projectId) }]
            : []),
          ...(row.taskId ? [{ system: 'odoo_test', kind: 'task', id: String(row.taskId) }] : []),
        ];
        return line;
      };
      const pivot = el('button', 'text-button', 'Avaa tuntirivi työnäkymässä');
      pivot.type = 'button';
      pivot.onclick = () => {
        const s = source();
        if (s) window.openWorkspace(s);
      };
      pivots.append(pivot);
      const split = el('button', 'text-button', 'Tee uusi tuntiluonnos tästä');
      split.type = 'button';
      split.onclick = () => {
        const s = source();
        if (s) {
          s.minutes = 0;
          window.openWorkspace(s, 'hours');
        }
      };
      pivots.append(split);
      if (row.projectId || row.project) {
        const pp = el('button', 'text-button', 'Avaa projekti työnäkymässä');
        pp.type = 'button';
        pp.onclick = () => {
          const s = source();
          if (s) {
            s.title = row.project || s.title;
            s.project = row.project;
            s.task = '';
            s.refs = s.refs.filter((r) => r.kind === 'project');
            window.openWorkspace(s);
          }
        };
        pivots.append(pp);
      }
      if (row.taskId || row.task) {
        const tp = el('button', 'text-button', 'Avaa tehtävä työnäkymässä');
        tp.type = 'button';
        tp.onclick = () => {
          const s = source();
          if (s) {
            s.title = row.task || s.title;

            window.openWorkspace(s);
          }
        };
        pivots.append(tp);
      }
      body.append(pivots);
      card.append(body);
      list.append(card);
    });
  }
  async function load() {
    if (!picker.value) return;
    try {
      status.textContent = 'Haetaan aiempaa paikallista täsmäytystä…';
      const result = await api('/api/local-match?month=' + encodeURIComponent(month()));
      splits = (await api('/api/workspace')).filter((r) => r.kind === 'hours' && r.sourceId);
      render(result);
      status.textContent = '';
    } catch (err) {
      status.textContent = `Aiemman täsmäytyksen luku epäonnistui: ${err.message}`;
    }
  }
  run.onclick = async () => {
    if (!picker.value) {
      status.textContent = 'Valitse kuukausi.';
      return;
    }
    const keys = drafts
      .hours()
      .map(([key]) => key)
      .filter((key) => key.slice(6, 13) === month());
    if (!keys.length) {
      status.textContent = 'Valitulle kuukaudelle ei ole luonnoksia.';
      return;
    }
    run.disabled = true;
    let resume;
    try {
      await drafts.settle(keys);
      const versions = drafts.versionSnapshot(keys);
      const started = performance.now();
      resume = drafts.pause(keys);
      status.textContent = 'Täsmäytetään kuukauden rivejä paikallisesti…';
      const result = await api('/api/local-match', {
        method: 'POST',
        body: JSON.stringify({ month: month(), versions }),
      });
      render(result);
      status.textContent = `Valmis · näkymä päivitetty ${Math.round(performance.now() - started)} ms`;
    } catch (err) {
      status.textContent = `Täsmäytys ei onnistunut: ${err.message}`;
    } finally {
      if (resume) resume();
      run.disabled = false;
    }
  };
  refresh.onclick = async () => {
    refresh.disabled = true;
    status.textContent = 'Päivitetään projektit ja tehtävät…';
    try {
      const result = await api('/api/local-catalog', { method: 'POST', body: '{}' });

      await load();
      status.textContent = 'Luettelo päivitetty. Täsmäytä kuukausi uudelleen.';
    } catch (err) {
      status.textContent = `Luettelon päivitys ei onnistunut: ${err.message}`;
    } finally {
      refresh.disabled = false;
    }
  };
  picker.addEventListener('change', load);
  void load();
};
