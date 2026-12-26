'use strict';
// Project local legacy data into the same read model without rewriting the source.
const workspaceSource = (() => {
  function item(i) {
    const kind =
      { mine: 'promise', theirs: 'promise', customer: 'correction', day: 'note' }[i.kind] || i.kind;
    return {
      id: 'item:' + i.id,
      kind,
      status: i.status,
      title: i.title,
      body: i.body,
      next: i.next,
      doneWhen: i.doneWhen,
      date: i.due || i.updated.slice(0, 10),
      version: i.version,
      updated: i.updated,
      person: ['mine', 'theirs', 'topic'].includes(i.kind) ? i.target : '',
      customer: i.kind === 'customer' ? i.target : '',
      shared: i.shared,
      target: i.target,
      refs: i.source.startsWith('brain:')
        ? [{ system: 'Gitea', kind: 'task', id: i.source.slice(6) }]
        : [],
    };
  }
  function calendar(e) {
    const people = (e.attendees || []).map((a) => a.name || a.email).filter(Boolean);
    const time = e.allDay
      ? 'Koko päivä'
      : new Date(e.start).toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' });
    return {
      id: 'calendar:' + e.date + ':' + e.id,
      kind: 'meeting',
      title: e.title || 'Kalenteritapaaminen',
      date: e.date,
      updated: e.verifiedAt,
      version: Math.floor(Date.parse(e.verifiedAt) / 1000) || 0,
      body: [time, people.join(', ')].filter(Boolean).join(' · '),
      participants: people,
      person: people.length === 1 ? people[0] : '',
      refs: [{ system: 'Google Calendar', kind: 'event', id: e.id }],
    };
  }
  function hours(key, data, version) {
    const lines = data.text.split(/\r?\n/),
      date = key.slice(6),
      result = [];
    const fields = /^Odoo-projekti\s+(.+?)\s+Tehtävä\s+(.+?)\s+Toteutuneet minuutit\s+(.+)$/i;
    const value = (s) => (/^_+$/.test(s.trim()) ? '' : s.trim());
    const links = lines.filter((l) => /^https:\/\/www\.google\.com\/calendar\/event\?/.test(l));
    for (let i = 1; i < lines.length; i++) {
      const row = lines[i].match(fields);
      if (!row) continue;
      const label = lines[i - 1].trim(),
        parts = label.split(' · ');
      const duration = value(row[3]);
      const tail = [];
      for (let j = i + 1; j < lines.length && lines[j].trim() && !fields.test(lines[j + 1] || ''); j++)
        tail.push(lines[j]);
      const refs = [];
      const proposal = tail[0]?.match(/^alustava odoo_test: projekti (.+) \[([1-9]\d*)\], tehtävä (.+) \[([1-9]\d*)\]$/);
      const useProposal = proposal && !value(row[1]) && !value(row[2]);
      if (useProposal) {
        refs.push({system:'odoo_test',kind:'project',id:proposal[2]}, {system:'odoo_test',kind:'task',id:proposal[4]});
      }
      const reason = tail
        .join('\n')
        .replace(/https?:\/\/[^\s]+/g, (url) => {
          try {
            refs.push({ system: new URL(url).hostname, kind: 'url', id: url });
          } catch {
            return url;
          }
          return '';
        })
        .replace(/^Kohdistusehdotus \(alustava odoo_test\) · /, '')
        .replace(/[ ·]+$/gm, '')
        .trim();
      const range = lines[i - 2]?.match(/^\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}/)?.[0] || '';
      result.push({
        id: key + ':' + result.length,
        version,
        kind: 'hours',
        date,
        title: label || data.title || 'Tuntiluonnos',
        customer: parts.length > 1 ? parts[0] : '',
        project: value(row[1]) || (useProposal ? proposal[1] : ''),
        task: value(row[2]) || (useProposal ? proposal[3] : ''),
        minutes: /^\d+$/.test(duration) ? Number(duration) : 0,
        body: range ? 'Kalenterivaraus ' + range : '',
        reason,
        refs,
        target: 'Odoo',
        match: tail.some((s) => s.includes('alustava odoo_test')) ? 'suggested' : '',
      });
    }
    if (links.length === result.length)
      result.forEach((r, i) => {
        r.sourceUrl = links[i];
      });
    if (!result.length && data.text.trim())
      result.push({
        id: key + ':0',
        version,
        kind: 'hours',
        date,
        title: data.title || 'Tuntiluonnos',
        body: data.text,
        minutes: 0,
        target: 'Odoo',
        refs: [],
      });
    return result;
  }
  function daily(items, records) {
    return items.concat(records.filter(r => ['task','promise'].includes(r.kind))
      .map(r => ({...r, id: 'workspace:' + r.id, record: r})));
  }
  function waiting(items,id) {
    return items.filter(q=>q.kind==='waiting' && q.status==='open' && q.depends?.includes(id));
  }
  return { item, calendar, hours, daily, waiting };
})();
if (typeof module !== 'undefined') module.exports = workspaceSource;
