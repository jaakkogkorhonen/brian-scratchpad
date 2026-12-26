const fail = (status, message) => ({ status, body: { message } });
const ok = (body) => ({ status: 200, body });

/** Local, read-only day routes. Online refresh and cache writes are owned by the connection adapter. */
export function createDay(db) {
  if (!db || typeof db.exec !== 'function' || typeof db.selectObjects !== 'function')
    throw new TypeError('SQLite WASM oo1 database required');
  db.exec('CREATE TABLE IF NOT EXISTS local_cache(key TEXT PRIMARY KEY,data TEXT NOT NULL CHECK(json_valid(data)))');
  const rows = (sql, bind = []) => db.selectObjects(sql, bind);
  const enrich = (day) => {
    const hasItems = rows("SELECT name FROM sqlite_master WHERE type='table' AND name='items'").length > 0;
    const items = hasItems ? rows("SELECT id,kind,target,body,due,status FROM items WHERE kind IN ('waiting','topic','mine','theirs') AND status<>'done'") : [];
    const hasWorkspace = rows("SELECT name FROM sqlite_master WHERE type='table' AND name='workspace_records'").length > 0;
    const hasProgress = rows("SELECT name FROM sqlite_master WHERE type='table' AND name='workspace_progress'").length > 0;
    const workspace = hasWorkspace
      ? rows(`SELECT r.id,r.kind,r.person,r.body,${hasProgress ? "coalesce(p.status,'open')" : "'open'"} status,${hasProgress ? "coalesce(p.due,'')" : "''"} due
          FROM workspace_records r ${hasProgress ? 'LEFT JOIN workspace_progress p ON p.record_id=r.id' : ''}
          WHERE r.kind IN ('topic','promise') AND ${hasProgress ? "coalesce(p.status,'open')" : "'open'"}<>'done'`)
      : [];
    const byEmail = new Map();
    for (const item of [...items, ...workspace.map(row => ({
      ...row,
      kind: row.kind === 'promise' ? 'mine' : row.kind,
      target: row.person,
    }))]) {
      const email = String(item.target || '').trim().toLocaleLowerCase('en-US');
      if (!email || !email.includes('@')) continue;
      const topics = byEmail.get(email) || [];
      topics.push({ kind: item.kind, body: item.body, due: item.due || '' });
      byEmail.set(email, topics);
    }
    return {
      ...day,
      events: (Array.isArray(day.events) ? day.events : []).map(event => ({
        ...event,
        attendees: (Array.isArray(event.attendees) ? event.attendees : []).map(attendee => ({
          ...attendee,
          topics: byEmail.get(String(attendee.email || '').trim().toLocaleLowerCase('en-US')) || [],
        })),
      })),
    };
  };
  return (path, options = {}) => {
    const method = (options.method || 'GET').toUpperCase();
    const url = new URL(path, 'https://scratchpad.invalid');
    if (method === 'GET' && url.pathname === '/api/calendar') {
      const date = url.searchParams.get('date') || '';
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date)
        return fail(400, 'invalid date');
      const row = rows('SELECT data FROM local_cache WHERE key=?', [`calendar:${date}`])[0];
      const result = enrich(row ? JSON.parse(row.data) : { date, verifiedAt: '', events: [] });
      const meta = rows("SELECT key,data FROM local_cache WHERE key IN ('holiday-source','holiday-warning')");
      for (const {key,data} of meta) {
        if (key === 'holiday-warning') result.holidayWarning = JSON.parse(data);
        else {
          const source = JSON.parse(data);
          if (date >= source.from && date < source.to) {
            const dates = rows("SELECT day FROM holidays WHERE substr(day,1,4)=? ORDER BY day", [date.slice(0,4)]);
            result.holidays = {verifiedAt:source.verifiedAt,days:dates.map(r=>r.day)};
          }
        }
      }
      return ok(result);
    }
    if (method === 'GET' && url.pathname === '/api/workspace/calendar') {
      const cached = rows("SELECT data FROM local_cache WHERE key LIKE 'calendar:%' ORDER BY key").map(row => JSON.parse(row.data));
      return ok(cached.flatMap(day => (Array.isArray(day.events) ? day.events : []).map(event => ({
        ...event, date: day.date || '', verifiedAt: day.verifiedAt || '',
      }))));
    }
    return undefined;
  };
}
