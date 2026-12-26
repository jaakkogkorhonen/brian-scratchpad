import { createDay } from "./day.js";
export const workspaceSchema = `CREATE TABLE IF NOT EXISTS drafts(key TEXT PRIMARY KEY,version INTEGER NOT NULL,data TEXT NOT NULL CHECK(json_valid(data)));
CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,next TEXT NOT NULL,done_when TEXT NOT NULL,source TEXT NOT NULL,kind TEXT NOT NULL,shared TEXT NOT NULL,target TEXT NOT NULL,previous TEXT NOT NULL,status TEXT NOT NULL,updated TEXT NOT NULL,version INTEGER NOT NULL,due TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS item_history(id TEXT NOT NULL,version INTEGER NOT NULL,saved_at TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(id,version));
CREATE TABLE IF NOT EXISTS workspace_records(id TEXT PRIMARY KEY,version INTEGER NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,next TEXT NOT NULL,done_when TEXT NOT NULL,date TEXT NOT NULL,customer TEXT NOT NULL,person TEXT NOT NULL,contact TEXT NOT NULL,project TEXT NOT NULL,task TEXT NOT NULL,minutes INTEGER NOT NULL,match TEXT NOT NULL,reason TEXT NOT NULL,target TEXT NOT NULL,source_id TEXT NOT NULL,source_title TEXT NOT NULL,source_version INTEGER NOT NULL,source_url TEXT NOT NULL,updated TEXT NOT NULL,refs TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS workspace_progress(record_id TEXT PRIMARY KEY,status TEXT NOT NULL,due TEXT NOT NULL,question TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS workspace_history(id TEXT NOT NULL,version INTEGER NOT NULL,saved_at TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(id,version));
CREATE TABLE IF NOT EXISTS workspace_entities(kind TEXT NOT NULL,name TEXT NOT NULL,normalized TEXT NOT NULL,PRIMARY KEY(kind,normalized));
CREATE TABLE IF NOT EXISTS workspace_links(record_id TEXT NOT NULL,field TEXT NOT NULL,entity_kind TEXT NOT NULL,entity_name TEXT NOT NULL,PRIMARY KEY(record_id,field));
CREATE TABLE IF NOT EXISTS daily_state(date TEXT PRIMARY KEY,version INTEGER NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS holidays(day TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS user_settings(profile TEXT PRIMARY KEY,gitea_repo TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS local_cache(key TEXT PRIMARY KEY,data TEXT NOT NULL CHECK(json_valid(data)));`;
const json = (value) => JSON.stringify(value);
const fail = (status, message, data = undefined) => ({
  status,
  body: data === undefined ? { message } : data,
});
const ok = (body) => ({ status: 200, body });
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID().replaceAll("-", "").slice(0, 24);

// SQLite WASM oo1 exposes selectObjects(sql, bind) for reads and exec({sql,bind}) for writes.
export function createStore(db) {
  if (
    !db ||
    typeof db.exec !== "function" ||
    typeof db.selectObjects !== "function"
  )
    throw new TypeError("SQLite WASM oo1 database required");
  db.exec(workspaceSchema);
  const rows = (sql, bind = []) => db.selectObjects(sql, bind);
  const run = (sql, bind = []) => db.exec({ sql, bind });
  const transaction = (fn) => {
    run("BEGIN IMMEDIATE");
    try {
      const result = fn();
      run("COMMIT");
      return result;
    } catch (error) {
      try {
        run("ROLLBACK");
      } catch {}
      throw error;
    }
  };
  const itemFrom = (x) => ({
    id: x.id,
    title: x.title,
    body: x.body,
    next: x.next,
    doneWhen: x.done_when,
    source: x.source,
    kind: x.kind,
    shared: x.shared,
    target: x.target,
    previous: x.previous,
    status: x.status,
    updated: x.updated,
    version: x.version,
    due: x.due,
  });
  const readItems = () =>
    rows("SELECT * FROM items ORDER BY updated DESC,id").map((row) => {
      const item = itemFrom(row);
      const extra = rows("SELECT data FROM local_cache WHERE key=?", [`catchup:item:${item.id}`])[0];
      return extra ? { ...item, ...JSON.parse(extra.data) } : item;
    });
  const workspaceSelect = `SELECT r.*,coalesce(p.status,'open') status,coalesce(p.due,'') due,coalesce(p.question,'') question FROM workspace_records r LEFT JOIN workspace_progress p ON p.record_id=r.id ORDER BY r.updated DESC,r.id`;
  const readWorkspace = () =>
    rows(workspaceSelect).map((r) => ({
      id: r.id,
      version: r.version,
      kind: r.kind,
      title: r.title,
      body: r.body,
      next: r.next,
      doneWhen: r.done_when,
      date: r.date,
      customer: r.customer,
      person: r.person,
      contact: r.contact,
      project: r.project,
      task: r.task,
      minutes: r.minutes,
      match: r.match,
      reason: r.reason,
      target: r.target,
      sourceId: r.source_id,
      sourceTitle: r.source_title,
      sourceVersion: r.source_version,
      sourceUrl: r.source_url,
      updated: r.updated,
      refs: JSON.parse(r.refs || "[]"),
      status: r.status,
      due: r.due,
      question: r.question,
    }));
  const validDate = (s) =>
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) &&
    new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
  const isWorkday = (day) => {
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    return (
      weekday !== 0 &&
      weekday !== 6 &&
      !rows("SELECT day FROM holidays WHERE day=?", [day]).length &&
      !rows("SELECT 1 FROM local_cache, json_each(local_cache.data) d WHERE local_cache.key='nonworking' AND d.key=? AND d.value=1", [day]).length
    );
  };
  const seekWorkday = (start, step) => {
    let d = new Date(`${start}T12:00:00Z`);
    for (let n = 0; n < 730; n++) {
      const key = d.toISOString().slice(0, 10);
      if (isWorkday(key)) return key;
      d.setUTCDate(d.getUTCDate() + step);
    }
    throw new Error("workday unavailable");
  };
  function saveItem(raw) {
    let x;
    try {
      x = JSON.parse(raw);
    } catch {
      return fail(400, "invalid item");
    }
    const fields = [
      "title",
      "body",
      "next",
      "doneWhen",
      "source",
      "kind",
      "shared",
      "target",
      "previous",
      "status",
      "due",
    ];
    if (
      !x ||
      typeof x !== "object" ||
      fields.some((k) => typeof x[k] !== "string") ||
      !Number.isInteger(x.version) ||
      x.version < 0 ||
      (x.id !== "" && typeof x.id !== "string") ||
      (!validDate(x.due) && x.due !== "")
    )
      return fail(400, "invalid item");
    if (x.answer !== undefined && typeof x.answer !== "string") return fail(400, "invalid answer");
    if (x.asked !== undefined && typeof x.asked !== "string") return fail(400, "invalid asked time");
    if (x.depends !== undefined && (!Array.isArray(x.depends) || x.depends.some((value) => typeof value !== "string"))) return fail(400, "invalid dependencies");
    const old = x.id ? rows("SELECT * FROM items WHERE id=?", [x.id])[0] : null;
    if (x.id && (!old || old.version !== x.version))
      return fail(409, "version conflict");
    if (!x.id) {
      if (x.version !== 0) return fail(409, "version conflict");
      x.id = id();
      x.version = 1;
    } else x.version++;
    x.updated = now();
    const previousExtra = x.id ? rows("SELECT data FROM local_cache WHERE key=?", [`catchup:item:${x.id}`])[0] : null;
    const previous = previousExtra ? JSON.parse(previousExtra.data) : {};
    const catchupExtra = {
      answer: x.answer ?? previous.answer ?? "",
      asked: x.asked ?? previous.asked ?? "",
      depends: x.depends ?? previous.depends ?? [],
    };
    if (x.kind === "waiting" && !catchupExtra.asked)
      catchupExtra.asked = x.updated;
    Object.assign(x, catchupExtra);
    const vals = [
      x.id,
      x.title,
      x.body,
      x.next,
      x.doneWhen,
      x.source,
      x.kind,
      x.shared,
      x.target,
      x.previous,
      x.status,
      x.updated,
      x.version,
      x.due,
    ];
    transaction(() => {
      if (old)
        run(
          "UPDATE items SET title=?,body=?,next=?,done_when=?,source=?,kind=?,shared=?,target=?,previous=?,status=?,updated=?,version=?,due=? WHERE id=? AND version=?",
          [...vals.slice(1), x.id, x.version - 1],
        );
      else run("INSERT INTO items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", vals);
      run("INSERT INTO item_history VALUES(?,?,?,?)", [
        x.id,
        x.version,
        x.updated,
        json(x),
      ]);
      run("INSERT INTO local_cache VALUES(?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data", [
        `catchup:item:${x.id}`, json(catchupExtra),
      ]);
    });
    return ok(x);
  }
  function saveWorkspace(raw) {
    let x;
    try {
      x = JSON.parse(raw);
    } catch {
      return fail(400, "invalid record");
    }
    if (x && x.minutes === undefined) x.minutes = 0;
    if (x && x.sourceVersion === undefined) x.sourceVersion = 0;
    const kinds = [
      "note",
      "meeting",
      "task",
      "promise",
      "topic",
      "correction",
      "hubspot",
      "document",
      "gitea",
      "hours",
      "change",
    ];
    if (
      !x ||
      !kinds.includes(x.kind) ||
      typeof x.title !== "string" ||
      !x.title.trim() ||
      !Number.isInteger(x.minutes) ||
      x.minutes < 0 ||
      x.minutes > 1440 ||
      !Number.isInteger(x.version) ||
      x.version < 0 ||
      x.sourceVersion < 0 ||
      (x.date && !validDate(x.date)) ||
      (x.due && !validDate(x.due))
    )
      return fail(400, "invalid record");
    x.refs = Array.isArray(x.refs) ? x.refs : [];
    const old = x.id
      ? rows("SELECT * FROM workspace_records WHERE id=?", [x.id])[0]
      : null;
    if (x.id && (!old || old.version !== x.version))
      return fail(409, "version conflict");
    if (
      old &&
      ((old.kind === "hours" && x.kind !== "hours") ||
        old.source_id !== (x.sourceId || "") ||
        old.source_title !== (x.sourceTitle || "") ||
        old.source_version !== x.sourceVersion ||
        (old.source_id && old.source_url !== (x.sourceUrl || "")))
    )
      return fail(409, "source metadata is immutable");
    if (!x.id) {
      if (x.version !== 0) return fail(409, "version conflict");
      x.id = id();
      x.version = 1;
    } else x.version++;
    x.updated = now();
    const vals = [
      x.id,
      x.version,
      x.kind,
      x.title,
      x.body || "",
      x.next || "",
      x.doneWhen || "",
      x.date || "",
      x.customer || "",
      x.person || "",
      x.contact || "",
      x.project || "",
      x.task || "",
      x.minutes,
      x.match || "",
      x.reason || "",
      x.target || "",
      x.sourceId || "",
      x.sourceTitle || "",
      x.sourceVersion || 0,
      x.sourceUrl || "",
      x.updated,
      json(x.refs),
    ];
    transaction(() => {
      if (old)
        run(
          "UPDATE workspace_records SET version=?,kind=?,title=?,body=?,next=?,done_when=?,date=?,customer=?,person=?,contact=?,project=?,task=?,minutes=?,match=?,reason=?,target=?,source_id=?,source_title=?,source_version=?,source_url=?,updated=?,refs=? WHERE id=? AND version=?",
          [...vals.slice(1), x.id, x.version - 1],
        );
      else
        run(
          "INSERT INTO workspace_records VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          vals,
        );
      if (x.kind === "task" || x.kind === "promise" || x.kind === "topic")
        run("INSERT OR REPLACE INTO workspace_progress VALUES(?,?,?,?)", [
          x.id,
          x.status === "done" ? "done" : "open",
          x.due || "",
          x.question || "",
        ]);
      else run("DELETE FROM workspace_progress WHERE record_id=?", [x.id]);
      run("INSERT INTO workspace_history VALUES(?,?,?,?)", [
        x.id,
        x.version,
        x.updated,
        json(x),
      ]);
      for (const [field, kind] of [
        ["customer", "customer"],
        ["person", "person"],
        ["contact", "contact"],
        ["project", "project"],
        ["task", "task"],
      ]) {
        const value = x[field] || "";
        run("DELETE FROM workspace_links WHERE record_id=? AND field=?", [
          x.id,
          field,
        ]);
        if (value) {
          run(
            "INSERT INTO workspace_entities VALUES(?,?,?) ON CONFLICT(kind,normalized) DO UPDATE SET name=excluded.name",
            [kind, value, value.trim().toLocaleLowerCase()],
          );
          run("INSERT INTO workspace_links VALUES(?,?,?,?)", [
            x.id,
            field,
            kind,
            value,
          ]);
        }
      }
    });
    return ok({
      ...x,
      status:
        x.kind === "task" || x.kind === "promise" || x.kind === "topic"
          ? x.status === "done"
            ? "done"
            : "open"
          : "open",
    });
  }
  const day = createDay(db);
  const route = (path, options = {}) => {
    const method = (options.method || "GET").toUpperCase(),
      body = options.body;
    const key = path.match(/^\/local\/cache\/([a-zA-Z0-9_.:%@-]{1,512})$/)?.[1];
    if (key) {
      if (method === "GET") {
        const row = rows("SELECT data FROM local_cache WHERE key=?", [key])[0];
        return ok(row ? JSON.parse(row.data) : null);
      }
      if (method === "POST") {
        let value;
        try { value = JSON.parse(body); } catch { return fail(400,"Virheellinen sisältö."); }
        if (value === null) run("DELETE FROM local_cache WHERE key=?", [key]);
        else run("INSERT INTO local_cache VALUES(?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data", [key,body]);
        return ok(value);
      }
      return fail(405,"Tuntematon toiminto.");
    }
    if (path === "/local/holidays") {
      if (method === "GET") {
        const source = rows("SELECT data FROM local_cache WHERE key='holiday-source'")[0];
        return ok({
          days: rows("SELECT day FROM holidays ORDER BY day").map((row) => row.day),
          source: source ? JSON.parse(source.data) : null,
        });
      }
      if (method !== "POST") return fail(405, "Tuntematon toiminto.");
      let payload;
      try { payload = JSON.parse(body || "{}"); } catch { return fail(400, "invalid holidays"); }
      const timestamp = (value) => typeof value === "string" &&
        /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value) &&
        !Number.isNaN(Date.parse(value));
      if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
          !Array.isArray(payload.days) || typeof payload.calendarId !== "string" || !payload.calendarId.trim() ||
          !timestamp(payload.verifiedAt) || !validDate(payload.from) || !validDate(payload.to) || payload.from >= payload.to ||
          payload.days.some((date) => !validDate(date) || date < payload.from || date >= payload.to) ||
          new Set(payload.days).size !== payload.days.length) return fail(400, "invalid holidays");
      const source = { calendarId: payload.calendarId, verifiedAt: payload.verifiedAt, from: payload.from, to: payload.to };
      try {
        transaction(() => {
          run("DELETE FROM holidays WHERE day>=? AND day<?", [payload.from, payload.to]);
          for (const date of payload.days) run("INSERT INTO holidays(day) VALUES(?)", [date]);
          run("INSERT INTO local_cache(key,data) VALUES('holiday-source',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data", [json(source)]);
        });
      } catch {
        return fail(500, "holiday update failed");
      }
      return ok({ days: [...payload.days].sort(), source });
    }
    const dayResult = day(path, options);
    if (dayResult !== undefined) return dayResult;
    if (path === "/api/state" && method === "GET") {
      const taskTable =
        rows(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='task_snapshot'",
        ).length > 0;
      const taskRows = taskTable
        ? rows("SELECT tasks FROM task_snapshot WHERE id=1")
        : [];
      return ok({
        items: readItems(),
        brainTasks: taskRows[0]?.tasks ? JSON.parse(taskRows[0].tasks) : [],
      });
    }
    if (path === "/api/save" && method === "POST")
      return saveItem(body || "{}");
    if (path === "/api/workspace" && method === "GET")
      return ok(readWorkspace());
    if (path === "/api/workspace" && method === "POST")
      return saveWorkspace(body || "{}");
    if (path === "/api/drafts" && method === "GET")
      return ok(
        rows("SELECT key,version,data FROM drafts ORDER BY key").map((r) => ({
          key: r.key,
          version: r.version,
          data: JSON.parse(r.data),
        })),
      );
    if (path === "/api/drafts" && method === "POST") {
      let d;
      try {
        d = JSON.parse(body || "{}");
      } catch {
        return fail(400, "invalid draft");
      }
      if (
        !d ||
        typeof d.key !== "string" ||
        !/^(workspace|meeting|correction|catchup|editor|morning|day-end|filters)(:[^\x00-\x1f\x7f]{1,256})?$/.test(
          d.key,
        ) ||
        !Number.isInteger(d.version) ||
        d.version < 0 ||
        !(
          d.data === null ||
          (d.data && typeof d.data === "object" && !Array.isArray(d.data))
        )
      )
        return fail(400, "invalid draft");
      const old = rows("SELECT version FROM drafts WHERE key=?", [d.key])[0];
      if ((old?.version || 0) !== d.version) return fail(409, "conflict");
      const version = d.version + 1;
      transaction(() =>
        run(
          "INSERT INTO drafts VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET version=excluded.version,data=excluded.data",
          [d.key, version, json(d.data)],
        ),
      );
      return ok({ version });
    }
    if (method === "GET" && path.startsWith("/api/observations?")) {
      const before = new URL(path, "https://scratchpad.invalid").searchParams.get("before");
      if (!validDate(before || "")) return fail(400, "invalid date");
      const today = new Date().toLocaleDateString("sv-SE");
      return ok(rows(
        "SELECT json_extract(data,'$.evening.observations') AS obs FROM daily_state WHERE date < ? AND date <= ? AND json_type(data,'$.evening.observations')='object' ORDER BY date",
        [before, today],
      ).map(row => JSON.parse(row.obs)));
    }
    if (path.startsWith("/api/daily")) {
      const u = new URL(path, "https://scratchpad.invalid"),
        date = u.searchParams.get("date") || (method === "POST" ? JSON.parse(body || "{}").date : "");
      if (!validDate(date || "")) return fail(400, "invalid date");
      const stored = rows("SELECT version,data FROM daily_state WHERE date=?", [
        date,
      ])[0];
      if (method === "GET")
        return ok({
          date,
          version: stored?.version || 0,
          data: stored ? JSON.parse(stored.data) : {},
        });
      if (method === "POST") {
        let d;
        try {
          d = JSON.parse(body || "{}");
        } catch {
          return fail(400, "invalid daily state");
        }
        if (
          d.date !== date ||
          d.version !== (stored?.version || 0) ||
          !d.data ||
          typeof d.data !== "object" ||
          Array.isArray(d.data)
        )
          return fail(
            d.date === date ? 409 : 400,
            d.date === date ? "version conflict" : "invalid daily state",
          );
        const version = d.version + 1;
        transaction(() =>
          run(
            "INSERT INTO daily_state VALUES(?,?,?) ON CONFLICT(date) DO UPDATE SET version=excluded.version,data=excluded.data",
            [date, version, json(d.data)],
          ),
        );
        return ok({ date, version, data: d.data });
      }
    }
    if (path === "/api/settings" && method === "GET") {
      const profile = "default",
        s = rows("SELECT gitea_repo FROM user_settings WHERE profile=?", [
          profile,
        ])[0];
      return ok({
        profile,
        giteaRepo: s?.gitea_repo || "",
        version: "chromeos",
      });
    }
    if (path === "/api/brain" && method === "GET")
      return ok({ enabled: false, tasks: [] });
    if (path === "/api/workspace/calendar" && method === "GET") return ok([]);
    if (path.startsWith("/api/workday") && method === "GET") {
      const u = new URL(path, "https://scratchpad.invalid"),
        requested = u.searchParams.get("date");
      if (!validDate(requested || "")) return fail(400, "invalid date");
      try {
        const exact = u.searchParams.get("exact") === "1",
          date = exact ? requested : seekWorkday(requested, 1),
          base = new Date(`${date}T12:00:00Z`);
        base.setUTCDate(base.getUTCDate() - 1);
        const previous = seekWorkday(base.toISOString().slice(0, 10), -1);
        base.setUTCDate(base.getUTCDate() + 2);
        const next = seekWorkday(base.toISOString().slice(0, 10), 1);
        return ok({ date, previous, next });
      } catch {
        return fail(500, "workday unavailable");
      }
    }
    return fail(501, `Unsupported local operation: ${method} ${path}`);
  };
  return route;
}
