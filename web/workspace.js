'use strict';
(function (global) {
  const kinds = [
    'note',
    'meeting',
    'task',
    'promise',
    'topic',
    'correction',
    'hubspot',
    'document',
    'gitea',
    'hours',
    'change',
  ];
  const labels = {
    note: 'Muistiinpano',
    meeting: 'Tapaaminen',
    task: 'Tehtävä',
    promise: 'Lupaus',
    topic: 'Puheeksi',
    correction: 'Korjaus',
    hubspot: 'HubSpot',
    document: 'Asiakirja',
    gitea: 'Gitea',
    hours: 'Tunnit',
    change: 'Muutos',
    waiting: 'Odotan vastausta',
  };
  const matchLabels = {
    confirmed: 'Vahvistettu',
    suggested: 'Ehdotettu',
    options: 'Vaihtoehtoja',
    missing: 'Puuttuu',
    conflict: 'Ristiriita',
  };
  const fields = [
    'title',
    'body',
    'next',
    'doneWhen',
    'date',
    'customer',
    'person',
    'contact',
    'project',
    'task',
    'minutes',
    'match',
    'reason',
    'target',
  ];
  const text = (value) => String(value == null ? '' : value);
  const key = (value) =>
    text(value).normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('fi');
  function filterRecords(rows, filters = {}) {
    const q = key(filters.q);
    return rows.filter(
      (row) =>
        (!q ||
          [
            row.title,
            row.body,
            row.shared,
            row.sourceTitle,
            row.reason,
            row.date,
            ...(row.participants || []),
            row.next,
            row.doneWhen,
            row.customer,
            row.person,
            row.contact,
            row.project,
            row.task,
            row.target,
          ].some((v) => key(v).includes(q))) &&
        (!filters.kind || row.kind === filters.kind) &&
        (!filters.status || (row.status === 'done' ? 'done' : 'open') === filters.status) &&
        (!filters.customer || key(row.customer) === key(filters.customer)) &&
        (!filters.person || [row.person, ...(row.participants || [])].some(v => key(v) === key(filters.person))) &&
        (!filters.project || key(row.project) === key(filters.project)) &&
        (!filters.day || text(row.date) === text(filters.day)),
    );
  }
  function isExternalSource(record) {
    return /^(item:|hours:|calendar:)/u.test(text(record?.id));
  }
  function derivativeFrom(record, kind) {
    const legacyHours =
      kind === 'hours' && (record.kind === 'hours' || text(record.id).startsWith('hours:'));
    return {
      kind,
      title: kind === 'task' && record.next ? record.next : record.title || '',
      next: record.next || '',
      doneWhen: record.doneWhen || '',
      body:
        kind === 'hours' && legacyHours
          ? record.body || record.text || ''
          : ['hubspot', 'document', 'gitea', 'hours'].includes(kind) &&
              record.kind === 'meeting'
            ? record.shared || ''
            : record.body || '',
      date: record.date || record.day || '',
      customer: record.customer || '',
      person: record.person || '',
      contact: record.contact || '',
      project: record.project || '',
      task: record.task || '',
      minutes: legacyHours ? Number(record.minutes) || 0 : 0,
      match: record.match || '',
      reason: record.reason || '',
      target:
        { hubspot: 'HubSpot', gitea: 'Gitea', document: 'Google Drive', hours: 'Odoo' }[kind] ||
        record.target ||
        '',
      sourceId: record.id || '',
      sourceTitle: record.title || '',
      sourceVersion: Number(record.version) || 0,
      sourceUrl: record.sourceUrl || '',
      refs: [...(record.refs || [])],
    };
  }
  function selectedDerivative(record, kind, fragment) {
    const body = text(fragment).trim();
    if (!body) throw Error('Kirjoita tai valitse ensin tekstiä.');
    if (!['task','promise','topic','hours','correction','document'].includes(kind))
      throw Error('Tuntematon jatkotoimi.');
    if (record.kind === 'meeting' && !['task','promise','topic'].includes(kind) &&
        !text(record.shared).includes(body))
      throw Error('Valitse teksti sovituista asioista.');
    const row = derivativeFrom(record, kind);
    return {...row, id:'', version:0, body, title:body.split(/\r?\n/)[0].slice(0,120),
      next:'', doneWhen:'', reason:'', match:'', minutes:0, status:'open',
      customer:record.customer || (record.kind === 'meeting' ? record.target : '') || ''};
  }
  function odooIdsFromRefs(refs = []) {
    const find = (kind) =>
      text(refs.find((ref) => ref?.system === 'odoo_test' && ref.kind === kind)?.id);
    return { projectId: find('project'), taskId: find('task') };
  }
  function odooRefsWithIds(refs = [], projectId = '', taskId = '') {
    const result = refs.filter(
      (ref) => !(ref?.system === 'odoo_test' && ['project', 'task'].includes(ref.kind)),
    );
    for (const [kind, id] of [
      ['project', projectId],
      ['task', taskId],
    ])
      if (text(id).trim()) result.push({ system: 'odoo_test', kind, id: text(id).trim() });
    return result;
  }
  function createWorkspace({ root, api, openOriginal, notice = () => {}, localOnly = false }) {
    const drafts = global.workspaceDrafts;
    let selection = null;
    let formKey = '',
      filters = {};
    const newKey = () => 'workspace:form:' + crypto.randomUUID();
    let rows = [],
      hourReceipts = [],
      external = [],
      mode = 'list',
      current = null,
      readOnly = false,
      source = null;
    const el = (tag, cls = '', value = '') => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (value !== undefined) n.textContent = value;
      return n;
    };
    const button = (label, cls, fn) => {
      const b = el('button', cls, label);
      b.type = 'button';
      b.addEventListener('click', fn);
      return b;
    };
    const esc = (s) => text(s);
    function stash() {
      if (!readOnly && current) {
        drafts?.put(formKey, { record: structuredClone(current), mode });
      }
    }
    function allRows() {
      const byId = new Map();
      for (const row of [...rows, ...external]) if (!byId.has(row.id)) byId.set(row.id, row);
      return [...byId.values()];
    }
    function setRecord(row, ro = false, origin = null, resumeKey = '') {
      formKey = resumeKey || (row.id ? 'workspace:form:' + row.id : newKey());
      current = {
        id: '',
        version: 0,
        kind: 'note',
        title: '',
        body: '',
        next: '',
        doneWhen: '',
        date: '',
        customer: '',
        person: '',
        contact: '',
        project: '',
        task: '',
        minutes: 0,
        match: '',
        reason: '',
        target: '',
        sourceId: '',
        sourceTitle: '',
        sourceVersion: 0,
        sourceUrl: '',
        updated: '',
        refs: [],
        ...row,
      };
      Object.assign(current, odooIdsFromRefs(current.refs));
      readOnly = ro;
      source = origin || allRows().find((r) => r.id === row.sourceId) || null;
      mode = ro ? 'detail' : row.id ? 'edit' : 'form';
      render();
    }
    function pill(value, cls = '') {
      const p = el('span', 'kind-pill ' + cls, value);
      return p;
    }
    function render() {
      root.replaceChildren();
      if (!root.hidden) window.scrollTo(0, 0);
      root.classList.add('workspace-view');
      const head = el('div', 'page-heading');
      const left = el('div');
      left.append(
        el('p', 'eyebrow', 'OMA TYÖTILA'),
        el('h1', '', 'Kirjaukset'),
        el(
          'p',
          'lede',
          'Hae omia kirjauksia ja kalenterivarauksia tältä laitteelta.',
        ),
      );
      head.append(left);
      if (mode === 'list') head.append(button('＋ Uusi tehtävä', 'button secondary', () => open(null, 'task')));
      root.append(head);
      if (mode === 'list') renderList();
      else if (mode === 'detail') renderDetail();
      else renderForm();
    }
    function values(field, records) {
      return [
        ...new Set(
          records
            .flatMap(r => field === 'person' ? [r.person, ...(r.participants || [])] : [r[field]])
            .map(v => text(v).trim())
            .filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b, 'fi'));
    }
    function listSnapshot() {
      const indexed = new Map(allRows().map(row => [row.id, row]));
      const resumes = new Map();
      for (const [draftKey, draft] of drafts?.forms?.() || []) {
        const row = draft.record;
        if (!row) continue;
        const id = row.id && indexed.get(row.id)?.version === row.version ? row.id : draftKey;
        indexed.set(id, {...row, id});
        resumes.set(id, () => setRecord(row, false, null, draftKey));
      }
      return {records:[...indexed.values()], resumes};
    }
    let redrawList;
    function renderList() {
      let {records,resumes} = listSnapshot();
      const bar = el('div', 'workspace-filters');
      const search = el('input', 'line-input');
      search.type = 'search';
      search.placeholder = 'Hae kirjauksista';
      search.setAttribute('aria-label', 'Hae kirjauksista');
      bar.append(search);
      const controls = {};
      const kind = el('select');
      kind.setAttribute('aria-label', 'Kirjauksen tyyppi');
      kind.append(new Option('Kaikki tyypit', ''));
      for (const [value,label] of Object.entries(labels)) {
        kind.append(new Option(({note:'Omat muistiinpanot',meeting:'Tapaamiset',task:'Tehtävät',promise:'Lupaukset'})[value] || label, value));
      }
      const status = el('select');
      status.setAttribute('aria-label', 'Kirjauksen tila');
      status.append(new Option('Kaikki tilat',''), new Option('Kesken','open'), new Option('Valmiit','done'));
      controls.kind = kind;
      controls.status = status;
      bar.append(kind, status);
      for (const [field, label] of [
        ['customer', 'Asiakas'],
        ['person', 'Henkilö'],
        ['project', 'Projekti'],
      ]) {
        const select = el('select', '');
        select.setAttribute('aria-label', label);
        select.append(new Option(label + ' · kaikki', ''));
        values(field, records).forEach((v) => select.append(new Option(v, v)));
        controls[field] = select;
        bar.append(select);
      }
      const day = el('input', 'line-input');
      day.type = 'date';
      day.setAttribute('aria-label', 'Päivä');
      controls.day = day;
      bar.append(day);
      root.append(bar);
      const list = el('div', 'workspace-list');
      search.value = filters.q || '';
      for (const [field, input] of Object.entries(controls)) input.value = filters[field] || '';
      const count = el('div', 'workspace-count');
      const summary = el('span');
      summary.setAttribute('role', 'status');
      root.append(count, list);
      const draw = () => {
        filters = {q:search.value, ...Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.value]))};
        const found = filterRecords(records, filters).sort((a, b) => text(b.updated || b.date).localeCompare(text(a.updated || a.date), 'fi'));
        list.replaceChildren();
        summary.textContent = found.length + ' / ' + records.length + ' kirjausta';
        count.replaceChildren(summary);
        if (Object.values(filters).some(Boolean))
          count.append(
            button('Tyhjennä suodattimet', 'text-button', () => {
              filters = {};
              render();
              root.querySelector('input[type=search]').focus();
            }),
          );
        if (!found.length) {
          const empty = el('section', 'panel workspace-empty');
          empty.append(
            el('h2', '', records.length ? 'Ei osumia' : 'Luo ensimmäinen kirjaus'),
            el(
              'p',
              '',
              records.length
                ? 'Kokeile toista hakua tai suodatinta.'
                : 'Tallenna ensimmäinen havainto, tehtävä tai lupaus.',
            ),
          );
          list.append(empty);
          return;
        }
        found.forEach((row) => {
          const card = el('article', 'workspace-row panel');
          const copy = el('div', 'workspace-row-copy');
          const calendar = row.id.startsWith('calendar:');
          copy.append(pill(calendar ? 'Kalenterivaraus' : labels[row.kind] || 'Kirjaus'));
          if (resumes.has(row.id) || row.isDraft) copy.append(pill('Luonnos'));
          if (row.id.startsWith('hours:')) copy.append(pill('Alkuperäinen päiväkirjaus'));
          if (row.status === 'done') copy.append(pill('Valmis'));
          const heading = el('h2');
          const show = button(row.title || row.body?.slice(0,80) || 'Nimetön kirjaus', 'workspace-title', () => {
            selection = {id:row.id, top:window.scrollY};
            if (resumes.has(row.id)) resumes.get(row.id)();
            else if (row.id.startsWith('item:') && openOriginal) openOriginal(row.id);
            else open(row);
          });
          heading.append(show);
          copy.append(heading);
          if (row.body) copy.append(el('p', 'workspace-body', row.body));
          if (row.next) {
            copy.append(el('p', 'work-next', 'Seuraavaksi: ' + row.next));
          }
          const meta = [row.customer, row.person, row.project, row.date].filter(Boolean).join(' · ');
          if (meta) copy.append(el('p', 'workspace-meta', meta));
          card.append(copy);
          if (selection?.id === row.id) {
            const {top} = selection;
            selection = null;
            requestAnimationFrame(() => {
              if (!show.isConnected || root.hidden) return;
              show.focus({preventScroll:true});
              window.scrollTo(0, top);
              if (show.getBoundingClientRect().bottom < 0 || show.getBoundingClientRect().top > innerHeight)
                show.scrollIntoView({block:'center'});
            });
          }
          list.append(card);
        });
      };
      redrawList = () => {
        if (!list.isConnected || root.hidden || mode !== 'list') return;
        ({records,resumes} = listSnapshot());
        for (const field of ['customer','person','project']) {
          const select = controls[field];
          const options = new Set(values(field,records));
          if (select.value) options.add(select.value);
          const selected = select.value;
          select.replaceChildren(select.options[0], ...Array.from(options, v => new Option(v,v)));
          select.value = selected;
        }
        draw();
      };
      [search, ...Object.values(controls)].forEach((input) => input.addEventListener('input', draw));
      draw();
    }
    function renderDetail() {
      const back = button('← Takaisin kirjauksiin', 'back-link', () => {
        mode = 'list';
        render();
      });
      root.append(back);
      const card = el('article', 'workspace-detail panel');
      card.append(
        pill(labels[current.kind] || current.kind),
        el('h2', 'workspace-detail-title', current.title || 'Nimetön kirjaus'),
      );
      if (current.sourceTitle) card.append(el('p', 'workspace-meta', 'Lähde · ' + current.sourceTitle));
      if (source && current.sourceVersion && current.sourceVersion !== source.version)
        card.append(el('p', 'workspace-meta', 'Lähde on muuttunut. Tarkista tiedot ennen jatkamista.'));
      if (current.body) card.append(el('p', 'workspace-body', current.body));
      const primary = [
        ['Seuraava teko', current.next],
        ['Valmistumisehto', current.doneWhen],
        ['Avoin kysymys', current.question],
        ['Määräpäivä', current.due],
        ['Tila', !readOnly && ['task','promise'].includes(current.kind) ? (current.status==='done'?'Valmis':'Kesken') : ''],
      ];
      primary.forEach(([label, value]) => {
        if (value) {
          card.append(el('h3', 'workspace-label', label), el('p', '', value));
        }
      });
      const metadata = [
        ['Päivä', current.date],
        ['Asiakas', current.customer],
        ['Henkilö', current.person],
        ['Yhteyshenkilö', current.contact],
        ['Projekti', current.project],
        ['Tehtävä', current.task],
        ['Minuutit', Number(current.minutes) ? String(current.minutes) : ''],
        ['Täsmäytys', matchLabels[current.match] || current.match],
        ['Peruste', current.reason],
        ['Kohde', current.target],
      ];
      const dl = el('dl', 'workspace-detail-list');
      metadata.forEach(([label, value]) => {
        if (value) {
          const line = el('div');
          line.append(el('dt', '', label), el('dd', '', value));
          dl.append(line);
        }
      });
      if (dl.childNodes.length) card.append(dl);
      const hasHourChildren = rows.some((r) => r.kind === 'hours' && r.sourceId === current.id);
      if ((!localOnly || global.scratchpadWeb?.hourCommit && !global.scratchpadWebConfig?.bridge) && current.kind === 'hours' && current.id && !current.excluded && !hasHourChildren && !readOnly) {
        const commit = el('section', 'workspace-hour-commit');
        commit.append(el('h3', 'workspace-label', 'Kirjaa tunnit Odoon testiympäristöön'));
        commit.append(
          el(
            'p',
            '',
            'Tarkista projekti, tehtävä, kuvaus ja toteutuneet minuutit. Esikatselu ei kirjaa tunteja.',
          ),
        );
        const receipt = hourReceipts.find(
          (r) =>
            r.id === current.id &&
            (r.version === current.version || ['pending', 'confirmed'].includes(r.status)),
        );
        const states = {
          ready: 'Esikatselu valmis. Tunteja ei ole vielä kirjattu Odoohon.',
          pending: 'Odoon kirjaus odottaa tilan tarkistusta.',
          confirmed: 'Odoo kuittasi tuntikirjauksen.',
          blocked: 'Tunteja ei kirjattu Odoohon.',
        };
        if (receipt && receipt.version !== current.version)
          commit.append(el('p', '', 'Kuitti koskee aiempaa versiota.'));
        if (receipt) {
          const receiptHost = el('div', 'workspace-hour-receipt');
          const statusKey = receipt.status === 'confirmed' ? 'confirmed' :
            receipt.status === 'pending' ? 'pending' : receipt.status === 'ready' ? 'saved' : 'error';
          const message = states[receipt.status] || 'Tuntikirjauksen tila vaatii tarkistusta.';
          if (window.scratchStatus?.render) {
            window.scratchStatus.render(receiptHost, {
              state: statusKey,
              message,
              action: receipt.status === 'pending' ? 'Tarkista tila ennen kuin jatkat.' : '',
              detail: [receipt.message, receipt.odooId ? 'Odoo-rivitunniste: ' + receipt.odooId : ''].filter(Boolean).join(' · '),
            });
          } else {
            receiptHost.append(el('p', '', message));
            if (receipt.message || receipt.odooId) {
              const details = el('details');
              details.append(el('summary', '', 'Tekniset lisätiedot'));
              details.append(el('p', '', [receipt.message, receipt.odooId ? 'Odoo-rivitunniste: ' + receipt.odooId : ''].filter(Boolean).join(' · ')));
              receiptHost.append(details);
            }
          }
          commit.append(receiptHost);
        }
        const status = el('p', 'workspace-save-status', '');
        const action = async (name) => {
          commit.inert = true;
          status.textContent = 'Käsitellään…';
          try {
            const result = await api('/api/hour-commit', {
              method: 'POST',
              body: JSON.stringify({
                id: current.id,
                version: name === 'verify' ? receipt.version : current.version,
                action: name,
              }),
            });
            const item = Array.isArray(result)
              ? result.find((r) => r.id === current.id && Number(r.version) === Number(current.version))
              : result;
            if (item)
              hourReceipts = [
                ...hourReceipts.filter(
                  (r) => !(r.id === item.id && Number(r.version) === Number(item.version)),
                ),
                item,
              ];
            if (item) {
              const messages = {
                ready: 'Esikatselu valmis. Tunteja ei ole vielä kirjattu Odoohon.',
                pending: 'Odoon kirjaus voi olla vastaanotettu. Tarkista tila ennen jatkamista.',
                confirmed: 'Odoo kuittasi tuntikirjauksen.',
                blocked: 'Tunteja ei kirjattu Odoohon. Tarkista kohdistus ja kaksoiskirjauksen mahdollisuus.',
              };
              if (window.scratchStatus?.render) window.scratchStatus.render(status, {
                state: item.status === 'pending' ? 'unknown' : item.status === 'confirmed' ? 'confirmed' : item.status === 'ready' ? 'saved' : 'error',
                message: messages[item.status] || 'Tuntikirjauksen tila vaatii tarkistusta.',
                action: item.status === 'pending' ? 'Tarkista kirjaus Odoosta; älä lähetä sitä uudelleen.' : '',
                detail: item.message || '',
              });
              else {
                status.textContent = messages[item.status] || 'Tuntikirjauksen tila vaatii tarkistusta.';
                if (item.message) {
                  const details = el('details');
                  details.append(el('summary', '', 'Tekniset lisätiedot'), el('p', '', item.message));
                  status.append(details);
                }
              }
            } else if (window.scratchStatus?.render) window.scratchStatus.render(status, {
              state: 'unknown', message: 'Kuittausta ei saatu.',
              action: 'Avaa kirjaus uudelleen ja tarkista tila ennen jatkamista.',
            });
            else status.textContent = 'Kuittausta ei saatu. Avaa kirjaus uudelleen ja tarkista tila ennen jatkamista.';
            if (commit.isConnected) render();
          } catch (error) {
            if (window.scratchStatus?.render) window.scratchStatus.render(status, {
              state: 'unknown',
              message: 'Tuntikirjauksen kuittausta ei voitu varmistaa.',
              action: 'Avaa kirjaus uudelleen ja tarkista Odoon tila ennen jatkamista.',
              detail: error.message || '',
            });
            else {
              status.textContent = 'Tuntikirjauksen kuittausta ei voitu varmistaa. Avaa kirjaus uudelleen ja tarkista Odoon tila ennen jatkamista.';
              if (error.message) {
                const details = el('details');
                details.append(el('summary', '', 'Tekniset lisätiedot'), el('p', '', error.message));
                status.append(details);
              }
            }
          } finally {
            commit.inert = false;
          }
        };
        if (!['pending', 'confirmed'].includes(receipt?.status))
          commit.append(button('Esikatsele', 'button secondary', () => action('preview')));
        if (receipt?.status === 'ready')
          commit.append(button('Kirjaa Odoohon', 'button primary', () => action('commit')));
        if (receipt?.status === 'pending')
          commit.append(
            button('Tarkista epäselvä kirjaus', 'button secondary', () => action('verify')),
          );
        commit.append(status);
        card.append(commit);
      }
      if (
        current.refs?.length ||
        current.id ||
        current.sourceId ||
        current.version ||
        current.sourceUrl
      ) {
        const details = el('details', 'workspace-codes');
        details.append(el('summary', '', 'Tunnisteet ja lähdeviitteet'));
        const pre = el(
          'pre',
          '',
          JSON.stringify(
            {
              id: current.id,
              version: current.version,
              sourceId: current.sourceId,
              sourceTitle: current.sourceTitle,
              sourceVersion: current.sourceVersion,
              sourceUrl: current.sourceUrl,
              refs: current.refs,
            },
            null,
            2,
          ),
        );
        details.append(pre);
        card.append(details);
      }
      const pivots = el('div', 'workspace-pivots');
      for (const [field, label] of [
        ['customer', 'Asiakkaan kirjaukset'],
        ['person', 'Henkilön kirjaukset'],
        ['project', 'Projektin kirjaukset'],
        ['date', 'Saman päivän kirjaukset'],
      ]) {
        if (current[field]) {
          pivots.append(
            button(label, 'button secondary small', () => {
              filters = {};
              mode = 'list';
              render();
              const control = root.querySelector(
                `[aria-label="${
                  field === 'date'
                    ? 'Päivä'
                    : field === 'customer'
                      ? 'Asiakas'
                      : field === 'person'
                        ? 'Henkilö'
                        : 'Projekti'
                }"]`,
              );
              if (control) {
                control.value = current[field];
                control.dispatchEvent(new Event('input', { bubbles: true }));
              }
            }),
          );
        }
      }
      const linked = allRows().filter(
        (r) =>
          r.id !== current.id &&
          (r.sourceId === current.id || (r.refs || []).some((ref) => ref.id === current.id)),
      );
      if (linked.length) {
        const links = el('div', 'workspace-linked');
        links.append(el('h3', 'workspace-label', 'Liittyvät kirjaukset'));
        linked.forEach((row) =>
          links.append(
            button(labels[row.kind] + ' · ' + (row.title || 'Nimetön kirjaus'), 'text-button', () =>
              open(row),
            ),
          ),
        );
        card.append(links);
      }
      if (source && current.sourceId) {
        pivots.append(button('Avaa alkuperäinen lähde', 'button secondary small', () => {
          if (source.id.startsWith('item:') && openOriginal) openOriginal(source.id);
          else open(source);
        }));
      }
      if (pivots.childElementCount) card.append(el('h3', 'workspace-label', 'Näytä liittyvät'), pivots);
      if (!readOnly) {
        const edit = button('Muokkaa', 'button secondary small', () => {
          const key = 'workspace:form:' + current.id;
          setRecord(drafts?.get(key)?.record || current, false, source, key);
        });
        card.prepend(edit);
        edit.classList.add('workspace-edit');
      }
      const actions = el('div', 'workspace-detail-actions');
      card.append(el('h3', 'workspace-label', 'Jatka tästä'), actions);
      for (const kind of [
        'task',
        'hours',
        'promise',
        'topic',
        'correction',
        'meeting',
        'note',
        'document',
        'hubspot',
        'gitea',
        'change',
      ]) {
        actions.append(
          button('+ ' + labels[kind], kind === 'task' ? 'button primary' : 'button secondary', () =>
            open(current, kind),
          ),
        );
      }
      root.append(card);
    }
    function renderForm() {
      root.append(
        button('← Takaisin kirjauksiin', 'back-link', () => {
          // Input/change already persisted edits. Going back must not recreate a saved draft.
          mode = 'list';
          render();
        }),
      );
      const form = el('form', 'workspace-form panel');
      if (current.sourceTitle)
        form.append(el('p', 'workspace-origin', 'Lähde · ' + current.sourceTitle));
      form.append(
        el(
          'p',
          'workspace-origin',
          'Vain tällä laitteella. Tallennus ei lähetä tietoja muihin järjestelmiin.',
        ),
      );
      const grid = el('div', 'workspace-form-grid');
      form.append(grid);
      function input(field, label, type = 'text', extra = '') {
        const wrap = el('label', 'workspace-field');
        wrap.append(el('span', 'field-label', label));
        const i = el(type === 'textarea' ? 'textarea' : 'input', 'line-input');
        if (type !== 'textarea') i.type = type;
        i.dataset.field = field;
        i.value = text(current[field]);
        if (extra) i.placeholder = extra;
        wrap.append(i);
        grid.append(wrap);
        return i;
      }
      const kind = el('label', 'workspace-field');
      kind.append(el('span', 'field-label', 'Tyyppi'));
      const select = el('select', 'line-input');
      select.dataset.field = 'kind';
      kinds.forEach((k) => select.append(new Option(labels[k], k)));
      select.value = current.kind;
      if (current.kind === 'hours' && current.id) select.disabled = true;
      kind.append(select);
      grid.append(kind);
      input('title', 'Aihe');
      input('date', 'Päivä', 'date');
      const progress = el('label','workspace-field');
      progress.append(el('span','field-label','Tila'));
      const statusField = el('select','line-input');
      statusField.dataset.field='status';
      statusField.append(new Option('Kesken','open'),new Option('Valmis','done'));
      statusField.value=current.status || 'open';
      progress.append(statusField);
      grid.append(progress);
      const due = input('due','Määräpäivä','date');
      const question = input('question','Avoin kysymys');
      function showProgress() {
        for(const field of [progress,due.parentElement,question.parentElement])
          field.hidden=!['task','promise','topic'].includes(select.value);
      }
      select.addEventListener('change',showProgress);
      showProgress();
      input('customer', 'Asiakas');
      input('person', 'Henkilö');
      input('contact', 'Yhteyshenkilö');
      input('project', 'Projekti');
      input('task', 'Tehtävä');
      const area = input('body', current.kind === 'hours' ? 'Työkuvaus Odoohon' : 'Tulos tai havainto', 'textarea');
      input('next', 'Seuraava teko');
      input('doneWhen', 'Valmistumisehto');
      const more = el('details', 'workspace-more');
      more.append(el('summary', '', 'Lisätiedot'));
      const moreGrid = el('div', 'workspace-form-grid');
      more.append(moreGrid);
      more.open = current.kind === 'hours' || !!current.match;
      for (const field of ['minutes', 'projectId', 'taskId', 'match', 'reason', 'target']) {
        const wrap = el('label', 'workspace-field');
        wrap.append(
          el(
            'span',
            'field-label',
            {
              minutes: 'Toteutuneet minuutit',
              projectId: 'Odoo-projektin tunniste',
              taskId: 'Odoo-tehtävän tunniste (valinnainen)',
              match: 'Täsmäytys',
              reason: 'Peruste',
              target: 'Kohde',
            }[field],
          ),
        );
        let i;
        if (field === 'match') {
          i = el('select', 'line-input');
          i.append(new Option('Ei täsmäytystä', ''));
          Object.entries(matchLabels).forEach(([v, l]) => i.append(new Option(l, v)));
        } else {
          i = el(field === 'reason' ? 'textarea' : 'input', 'line-input');
          if (field !== 'reason') i.type = 'text';
          if (field === 'projectId' || field === 'taskId') i.placeholder = 'Odoon numero';
          if (field === 'minutes') {
            i.type = 'number';
            i.min = '0';
            i.max = '1440';
            i.step = '1';
            i.placeholder = 'Toteutunut työaika';
          }
        }
        i.dataset.field = field;
        i.value = text(current[field]);
        wrap.append(i);
        if (field === 'minutes' && !current.minutes) i.value = '';
        moreGrid.append(wrap);
      }
      grid.append(more);
      select.onchange = () => {
        if (select.value === 'hours') more.open = true;
      };
      if (!current.sourceId) input('sourceUrl', 'Lähdelinkki', 'url', 'https://…');

      const footer = el('div', 'workspace-form-footer');
      const status = el('p', 'workspace-save-status', 'Muutokset tallentuvat paikalliseksi luonnokseksi.');
      status.dataset.draftKey = formKey;
      window.scratchStatus?.draft(status,drafts.state(formKey));
      const save = button('Tallenna työtilaan', 'button primary', () => {});
      save.type = 'submit';
      footer.append(status, save);
      form.append(footer);
      root.append(form);
      form.addEventListener('input', () => {
        readForm();
        stash();
      });
      form.addEventListener('change', () => {
        readForm();
        stash();
      });
      function readForm() {
        for (const i of form.querySelectorAll('[data-field]')) {
          current[i.dataset.field] =
            i.dataset.field === 'minutes' ? Math.max(0, Number.parseInt(i.value, 10) || 0) : i.value;
        }
        current.refs = odooRefsWithIds(current.refs || [], current.projectId, current.taskId);
        delete current.projectId;
        delete current.taskId;
      }
      if (global.attachNoteEditor) {
        const toolbar = global.attachNoteEditor(area, {
          privateText: () => select.value === 'meeting',
          onPivot: (kind, selection) => global.openNotePivot({
            area, kind, selection, api, notice,
            prepare: async () => {
              if (current.id && !drafts?.get(formKey)) return current;
              return saveRecord(true);
            },
            onSaved: saved => rows.unshift(saved),
          }),
        });
        select.addEventListener('change', toolbar.refresh);
      }
      form.addEventListener('submit', e => {
        e.preventDefault();
        void saveRecord(false);
      });
      async function saveRecord(keepEditor) {
        readForm();
        if (keepEditor && !current.title.trim()) {
          current.title = current.body.trim().split(/\r?\n/)[0].slice(0,120);
          form.querySelector('[data-field="title"]').value = current.title;
        }
        if (!current.title.trim()) {
          status.textContent = 'Anna kirjaukselle aihe.';
          form.querySelector('[data-field="title"]').focus();
          return;
        }
        if (save.disabled) return;
        const key = formKey;
        const snapshot = structuredClone(current);
        form.inert = true;
        save.disabled = true;
        status.textContent = 'Tallennetaan…';
        try {
          await drafts?.settle([key]);
          const result = await api('/api/workspace', {
            method: 'POST',
            body: JSON.stringify(snapshot),
          });
          const saved = result;
          const i = rows.findIndex((r) => r.id === saved.id);
          if (selection?.id === key) selection.id = saved.id;
          if (i < 0) rows.unshift(saved);
          else rows[i] = saved;
          drafts?.put(key, null);
          if (!form.isConnected || key !== formKey) return;
          current = saved;
          if (keepEditor) {
            formKey = 'workspace:form:' + saved.id;
            status.dataset.draftKey = formKey;
            window.scratchStatus.render(status,{state:'saved',message:'Tallennettu tälle laitteelle.'});
            return saved;
          }
          notice('Tallennettu työtilaan.');
          mode = 'detail';
          readOnly = false;
          render();
        } catch (err) {
          window.scratchStatus.render(status,{state:'error',message:'Kirjausta ei tallennettu.',action:'Tarkista tiedot ja yritä uudelleen.'});
          notice(`Tallennus ei onnistunut: ${err.message}`, true);
        } finally {
          form.inert = false;
          save.disabled = false;
        }
      }
    }
    async function refresh() {
      try {
        const result = await api('/api/workspace');
        rows = Array.isArray(result) ? result : [];
      } catch (error) {
        notice(`Työtilaa ei voitu ladata: ${error.message}`, true);
      }
      external = [];
      hourReceipts = [];
      try {
        external =
          typeof global.workspaceSources === 'function' ? (await global.workspaceSources()) || [] : [];
      } catch (error) {
        notice(`Lähteitä ei voitu ladata: ${error.message}`, true);
      }
      if (!localOnly || global.scratchpadWeb?.hourCommit && !global.scratchpadWebConfig?.bridge) {
        try {
          const result = await api('/api/hour-commit');
          hourReceipts = Array.isArray(result) ? result : [];
        } catch (error) {
          notice(`Odoo-kuitteja ei voitu ladata: ${error.message}`, true);
        }
      }

      return allRows();
    }
    function open(record, kind) {
      if (record == null) {
        setRecord({ kind: kind || 'note', date: new Intl.DateTimeFormat('sv-SE').format(new Date()) });
        return;
      }
      if (record.kind === 'hours' && !record.id) {
        setRecord({ ...record, date: record.date || new Intl.DateTimeFormat('sv-SE').format(new Date()) });
        return;
      }
      const fromSource = isExternalSource(record);
      if (kind === 'edit' && record.id) {
        setRecord(record, false);
        return;
      }
      if (kind) {
        setRecord(derivativeFrom(record, kind), false, record);
        stash();
        return;
      }
      setRecord(record, fromSource, null);
      if (!fromSource) {
        mode = 'detail';
        render();
      }
    }
    function openApi(source, kind) {
      if (arguments.length === 0 || source === undefined) {
        mode = 'list';
        render();
        return;
      }
      open(source, kind);
    }
    async function refreshList() {
      if (root.hidden) return;
      // Refresh the backing rows even while a detail or form is open. Only
      // the list is repainted, so going back shows up-to-date rows.
      await refresh();
      if (mode === 'list') redrawList?.();
    }
    return {open:openApi, refresh, refreshList,
      activeDraft: () => !root.hidden && (mode === 'form' || mode === 'edit') ? formKey : null};

  }
  global.selectedDerivative = selectedDerivative;
  global.workspaceLabel = (kind) => labels[kind];
  global.createWorkspace = createWorkspace;
  if (typeof module !== 'undefined') {
    module.exports = {
      filterRecords,
      key,
      kinds,
      labels,
      isExternalSource,
      derivativeFrom,
      selectedDerivative,
      odooIdsFromRefs,
      odooRefsWithIds,
      createWorkspace,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
